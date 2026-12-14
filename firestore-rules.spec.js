import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import process from "node:process";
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
import { createFirebaseMindspaceRepository } from "./mindspace-firestore-repository.js";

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
    const emulatorAddress = new URL(`http://${process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080"}`);
    testEnvironment = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: emulatorAddress.hostname,
            port: Number(emulatorAddress.port),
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

test("imports new public MindSpaces without overwriting conflicting or unrelated account data", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const same = { id: "same", ...publicMindspace("Same") };
    const accountConflict = { id: "conflict", ...publicMindspace("Account version"), content: "Account text" };
    const localConflict = { ...accountConflict, content: "Local text" };
    const accountOnly = { id: "account-only", ...publicMindspace("Account only") };
    const localOnly = { id: "local-only", ...publicMindspace("Local only") };

    await repository.initialize();
    await repository.create(same);
    await repository.create(accountConflict);
    await repository.create(accountOnly);

    const result = await repository.importPublicMindspaces([same, localConflict, localOnly]);
    assert.deepEqual(result, {
        imported: [localOnly],
        unchanged: [same],
        conflicts: [{ local: localConflict, account: accountConflict }]
    });
    assert.deepEqual(await repository.get("conflict"), accountConflict);
    assert.deepEqual(await repository.get("account-only"), accountOnly);
    assert.deepEqual(await repository.get("local-only"), localOnly);

    const retry = await repository.importPublicMindspaces([localOnly]);
    assert.deepEqual(retry, { imported: [], unchanged: [localOnly], conflicts: [] });
});

test("rejects an import containing a private MindSpace without writing public entries", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await repository.initialize();

    await assert.rejects(repository.importPublicMindspaces([
        { id: "public", ...publicMindspace() },
        { id: "private", ...publicMindspace(), private: true }
    ]), TypeError);
    assert.equal(await repository.get("public"), null);
});

test("concurrent imports of different versions keep one version and report the other as a conflict", async () => {
    const database = authenticatedDatabase("alice");
    const first = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const second = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await Promise.all([first.initialize(), second.initialize()]);
    const firstVersion = { id: "shared-id", ...publicMindspace("First version") };
    const secondVersion = { id: "shared-id", ...publicMindspace("Second version") };

    const results = await Promise.all([
        first.importPublicMindspaces([firstVersion]),
        second.importPublicMindspaces([secondVersion])
    ]);
    const successful = results.find((result) => result.imported.length === 1);
    const conflicted = results.find((result) => result.conflicts.length === 1);
    assert.ok(successful);
    assert.ok(conflicted);
    assert.deepEqual(conflicted.conflicts[0].account, successful.imported[0]);
    assert.notEqual(conflicted.conflicts[0].local.name, successful.imported[0].name);
    assert.deepEqual(await first.get("shared-id"), successful.imported[0]);
});

test("resolves an import conflict with the selected account, local, or manually merged version", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await repository.initialize();

    for (const choice of ["account", "local", "merged"]) {
        const account = { id: choice, ...publicMindspace("Account"), content: "<p>Account text</p>" };
        const local = { ...account, name: "Local", content: "<p>Local text</p>" };
        const merged = { ...local, content: "<p>Account text</p><p>Local text</p>" };
        await repository.create(account);
        const imported = await repository.importPublicMindspaces([local]);
        assert.deepEqual(imported.conflicts, [{ local, account }]);
        assert.deepEqual(await repository.get(choice), account);

        const chosen = choice === "account" ? account : choice === "local" ? local : merged;
        const result = await repository.resolvePublicMindspaceConflict(account, chosen);
        assert.deepEqual(result, { status: "resolved", mindspace: chosen });
        assert.deepEqual(await repository.get(choice), chosen);
        assert.deepEqual(repository.getSnapshot().find((item) => item.id === choice), chosen);
        assert.deepEqual(imported.conflicts[0], { local, account });
    }
});

test("does not resolve a conflict if the account version changed or was deleted", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const otherDevice = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await Promise.all([repository.initialize(), otherDevice.initialize()]);
    const account = { id: "conflict", ...publicMindspace("Account"), content: "Account text" };
    const local = { ...account, content: "Local text" };
    await repository.create(account);
    const { conflicts } = await repository.importPublicMindspaces([local]);
    const newer = { ...account, content: "Newer account text" };
    await otherDevice.update(account.id, newer);

    assert.deepEqual(
        await repository.resolvePublicMindspaceConflict(conflicts[0].account, conflicts[0].local),
        { status: "account-changed", account: newer }
    );
    assert.deepEqual(await repository.get(account.id), newer);
    assert.deepEqual(conflicts[0].local, local);

    await otherDevice.delete(account.id);
    assert.deepEqual(
        await repository.resolvePublicMindspaceConflict(newer, local),
        { status: "account-missing" }
    );
    assert.equal(await repository.get(account.id), null);
    assert.deepEqual(conflicts[0].local, local);
});

test("concurrent conflicting resolutions cannot overwrite the first confirmed result", async () => {
    const database = authenticatedDatabase("alice");
    const first = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const second = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await Promise.all([first.initialize(), second.initialize()]);
    const account = { id: "conflict", ...publicMindspace("Account"), content: "Original" };
    const resolutionA = { ...account, content: "First resolution" };
    const resolutionB = { ...account, content: "Second resolution" };
    await first.create(account);

    const results = await Promise.all([
        first.resolvePublicMindspaceConflict(account, resolutionA),
        second.resolvePublicMindspaceConflict(account, resolutionB)
    ]);
    const resolved = results.find((result) => result.status === "resolved");
    const changed = results.find((result) => result.status === "account-changed");
    assert.ok(resolved);
    assert.ok(changed);
    assert.deepEqual(changed.account, resolved.mindspace);
    assert.deepEqual(await first.get(account.id), resolved.mindspace);
});

test("rejects private or mismatched conflict resolutions before writing", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const account = { id: "conflict", ...publicMindspace("Account") };
    await repository.initialize();
    await repository.create(account);

    await assert.rejects(
        repository.resolvePublicMindspaceConflict(account, { ...account, private: true }),
        TypeError
    );
    await assert.rejects(
        repository.resolvePublicMindspaceConflict(account, { ...account, id: "other" }),
        TypeError
    );
    assert.deepEqual(await repository.get(account.id), account);
    assert.equal(await repository.get("other"), null);
});
