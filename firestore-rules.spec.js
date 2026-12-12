import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    setDoc,
    updateDoc,
    where
} from "firebase/firestore";

const projectId = "demo-mindspace";
const rules = await readFile(new URL("./firestore.rules", import.meta.url), "utf8");
let testEnvironment;

function publicMindspace(name = "Test MindSpace") {
    return {
        name,
        favorite: false,
        private: false
    };
}

function mindspacePath(userId, mindspaceId) {
    return `users/${userId}/mindspaces/${mindspaceId}`;
}

function authenticatedDatabase(userId, emailVerified = true) {
    return testEnvironment.authenticatedContext(userId, {
        email_verified: emailVerified
    }).firestore();
}

before(async () => {
    testEnvironment = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: "127.0.0.1",
            port: 8080,
            rules
        }
    });
});

after(async () => {
    if (testEnvironment) await testEnvironment.cleanup();
});

beforeEach(async () => {
    await testEnvironment.clearFirestore();
});

test("allows owners to create, read, query, update, and delete public MindSpaces", async () => {
    const database = authenticatedDatabase("alice");
    const path = mindspacePath("alice", "public");
    const reference = doc(database, path);

    await assertSucceeds(setDoc(reference, publicMindspace()));
    const snapshot = await assertSucceeds(getDoc(reference));
    assert.equal(snapshot.data().name, "Test MindSpace");

    const publicQuery = query(
        collection(database, `users/alice/mindspaces`),
        where("private", "==", false)
    );
    const results = await assertSucceeds(getDocs(publicQuery));
    assert.equal(results.size, 1);
    await assertFails(getDocs(collection(database, "users/alice/mindspaces")));

    await assertSucceeds(updateDoc(reference, { name: "Updated MindSpace" }));
    await assertSucceeds(deleteDoc(reference));
});

test("allows owners to read an absent document as missing", async () => {
    const database = authenticatedDatabase("alice");
    const snapshot = await assertSucceeds(getDoc(
        doc(database, mindspacePath("alice", "not-created"))
    ));

    assert.equal(snapshot.exists(), false);
});

test("denies another user access to the owner's MindSpaces", async () => {
    const ownerDatabase = authenticatedDatabase("alice");
    const otherDatabase = authenticatedDatabase("bob");
    const reference = doc(ownerDatabase, mindspacePath("alice", "owned"));

    await assertSucceeds(setDoc(reference, publicMindspace()));
    await assertFails(getDoc(doc(otherDatabase, mindspacePath("alice", "owned"))));
    await assertFails(updateDoc(doc(otherDatabase, mindspacePath("alice", "owned")), {
        name: "Changed by another user"
    }));
    await assertFails(deleteDoc(doc(otherDatabase, mindspacePath("alice", "owned"))));
    await assertFails(setDoc(
        doc(otherDatabase, mindspacePath("alice", "forged")),
        publicMindspace("Forged")
    ));
});

test("denies unauthenticated reads and writes", async () => {
    const ownerDatabase = authenticatedDatabase("alice");
    const unauthenticatedDatabase = testEnvironment.unauthenticatedContext().firestore();
    const path = mindspacePath("alice", "owned");

    await assertSucceeds(setDoc(doc(ownerDatabase, path), publicMindspace()));
    await assertFails(getDoc(doc(unauthenticatedDatabase, path)));
    await assertFails(getDocs(query(
        collection(unauthenticatedDatabase, "users/alice/mindspaces"),
        where("private", "==", false)
    )));
    await assertFails(setDoc(
        doc(unauthenticatedDatabase, mindspacePath("alice", "unauthenticated")),
        publicMindspace()
    ));
});

test("denies account access until the email is verified", async () => {
    const database = authenticatedDatabase("alice", false);
    const reference = doc(database, mindspacePath("alice", "unverified"));

    await assertFails(getDoc(reference));
    await assertFails(setDoc(reference, publicMindspace()));
});

test("denies private documents even if they were written outside client rules", async () => {
    const path = mindspacePath("alice", "private");

    await testEnvironment.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), path), {
            ...publicMindspace("Private MindSpace"),
            private: true,
            privateContent: {
                version: 2,
                ciphertext: "encrypted"
            }
        });
    });

    const database = authenticatedDatabase("alice");
    const reference = doc(database, path);
    await assertFails(getDoc(reference));
    await assertFails(updateDoc(reference, { name: "Attempted update" }));
    await assertFails(deleteDoc(reference));

    const publicQuery = query(
        collection(database, "users/alice/mindspaces"),
        where("private", "==", false)
    );
    const results = await assertSucceeds(getDocs(publicQuery));
    assert.equal(results.size, 0);
});

test("rejects private fields and malformed public MindSpaces", async () => {
    const database = authenticatedDatabase("alice");
    const invalidMindspaces = [
        { id: "private-flag", data: { ...publicMindspace(), private: true } },
        {
            id: "encrypted-content",
            data: { ...publicMindspace(), privateContent: { ciphertext: "encrypted" } }
        },
        { id: "legacy-pin", data: { ...publicMindspace(), privatePassword: "1234" } },
        { id: "invalid-icon", data: { ...publicMindspace(), favoriteIcon: "unknown" } },
        { id: "invalid-favorite", data: { ...publicMindspace(), favorite: "false" } },
        { id: "invalid-content", data: { ...publicMindspace(), content: 42 } },
        { id: "embedded-id", data: { ...publicMindspace(), id: "embedded-id" } },
        { id: "missing-private", data: { name: "Missing flag", favorite: false } }
    ];

    for (const { id, data } of invalidMindspaces) {
        await assertFails(setDoc(doc(database, mindspacePath("alice", id)), data));
    }
});

test("denies account preferences until their rules are explicitly added", async () => {
    const database = authenticatedDatabase("alice");
    const reference = doc(database, "users/alice/settings/preferences");

    await assertFails(getDoc(reference));
    await assertFails(setDoc(reference, {
        theme: "dark",
        recentMindspaceIds: []
    }));
});
