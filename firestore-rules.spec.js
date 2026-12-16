import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
    collection,
    deleteDoc,
    disableNetwork,
    doc,
    enableNetwork,
    getDoc,
    getDocs,
    query,
    setDoc,
    updateDoc,
    where
} from "firebase/firestore";
import {
    createFirebaseMindspaceRepository,
    createFirebasePrivateMindspaceRepository,
    createFirebasePrivateVaultRecoveryRepository,
    createFirebaseVersionedMindspaceRepository
} from "./mindspace-firestore-repository.js";
import { createLocalMindspaceRepository } from "./mindspace-repository.js";
import { createMindspaceSync } from "./mindspace-sync.js";
import { createWebsiteSync } from "./website-sync.js";
import {
    createPrivateVaultFromRecoveryRecord,
    createPrfSalt,
    createRecoveryKey,
    createVaultKey,
    decryptVaultContent,
    encryptPrivateMindspaceEnvelope,
    encryptVaultContent,
    unwrapVaultKeyWithRecoveryKey,
    wrapVaultKeyWithRecoveryKey
} from "./private-vault.js";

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

test("resolves a conflict with the selected account, local, or manually merged version", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await repository.initialize();

    for (const choice of ["account", "local", "merged"]) {
        const account = { id: choice, ...publicMindspace("Account"), content: "<p>Account text</p>" };
        const local = { ...account, name: "Local", content: "<p>Local text</p>" };
        const merged = { ...local, content: "<p>Account text</p><p>Local text</p>" };
        await repository.create(account);
        assert.deepEqual(await repository.get(choice), account);

        const chosen = choice === "account" ? account : choice === "local" ? local : merged;
        const result = await repository.resolvePublicMindspaceConflict(account, chosen);
        assert.deepEqual(result, { status: "resolved", mindspace: chosen });
        assert.deepEqual(await repository.get(choice), chosen);
        assert.deepEqual(repository.getSnapshot().find((item) => item.id === choice), chosen);
        assert.deepEqual(local, { ...account, name: "Local", content: "<p>Local text</p>" });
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
    const newer = { ...account, content: "Newer account text" };
    await otherDevice.update(account.id, newer);

    assert.deepEqual(
        await repository.resolvePublicMindspaceConflict(account, local),
        { status: "account-changed", account: newer }
    );
    assert.deepEqual(await repository.get(account.id), newer);
    assert.equal(local.content, "Local text");

    await otherDevice.delete(account.id);
    assert.deepEqual(
        await repository.resolvePublicMindspaceConflict(newer, local),
        { status: "account-missing" }
    );
    assert.equal(await repository.get(account.id), null);
    assert.equal(local.content, "Local text");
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

test("conditionally creates, updates, and deletes a public MindSpace", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await repository.initialize();
    const original = { id: "sync", ...publicMindspace("Original") };
    const updated = { ...original, content: "Updated" };

    assert.deepEqual(await repository.compareAndSetPublicMindspace("sync", null, original),
        { status: "saved", account: original });
    assert.deepEqual(await repository.compareAndSetPublicMindspace("sync", original, updated),
        { status: "saved", account: updated });
    assert.deepEqual(await repository.compareAndSetPublicMindspace("sync", updated, null),
        { status: "saved", account: null });
    assert.equal(await repository.get("sync"), null);
});

test("conditional writes preserve edits made before a stale deletion", async () => {
    const database = authenticatedDatabase("alice");
    const first = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    const second = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await Promise.all([first.initialize(), second.initialize()]);
    const original = { id: "sync", ...publicMindspace("Original") };
    const edit = { ...original, content: "Offline edit" };
    const otherEdit = { ...original, content: "Other edit" };
    await first.create(original);

    const saved = await first.compareAndSetPublicMindspace("sync", original, edit);
    const changed = await second.compareAndSetPublicMindspace("sync", original, null);
    assert.equal(saved.status, "saved");
    assert.deepEqual(changed, { status: "account-changed", account: edit });
    assert.deepEqual(await first.get("sync"), edit);
    assert.deepEqual(await second.compareAndSetPublicMindspace("sync", original, otherEdit),
        { status: "account-changed", account: saved.account });
});

test("conditional creation detects existing records and rejects invalid versions", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseMindspaceRepository({ firestore: database, uid: "alice" });
    await repository.initialize();
    const original = { id: "sync", ...publicMindspace("Original") };
    await repository.create(original);

    assert.deepEqual(await repository.compareAndSetPublicMindspace("sync", null, original),
        { status: "account-changed", account: original });
    await assert.rejects(repository.compareAndSetPublicMindspace("sync", original,
        { ...original, private: true }), TypeError);
    await assert.rejects(repository.compareAndSetPublicMindspace("other", original, null), TypeError);
    assert.deepEqual(await repository.get("sync"), original);
});

test("versioned writes detect changes reverted to the original content", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "versioned", ...publicMindspace("Original") };
    const created = await repository.compareAndSet(original.id, null, original);
    const changed = await repository.compareAndSet(original.id, created.account.revision,
        { ...original, name: "Changed" });
    const reverted = await repository.compareAndSet(original.id, changed.account.revision, original);

    assert.equal(created.status, "saved");
    assert.notEqual(created.account.revision, changed.account.revision);
    assert.notEqual(changed.account.revision, reverted.account.revision);
    assert.deepEqual(reverted.account.mindspace, original);
    assert.deepEqual(await repository.compareAndSet(original.id, created.account.revision,
        { ...original, content: "Offline edit" }), { status: "account-changed", account: reverted.account });
    assert.deepEqual(await repository.list(), [reverted.account]);
});

test("versioned deletions preserve tombstones and detect recreation with the same content", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "versioned", ...publicMindspace("Original"), content: "Text" };
    assert.equal(await repository.get(original.id), null);
    const created = await repository.compareAndSet(original.id, null, original);
    const deleted = await repository.compareAndSet(original.id, created.account.revision, null);
    assert.deepEqual(deleted.account.mindspace, null);
    assert.deepEqual(await repository.get(original.id), deleted.account);
    assert.deepEqual(await repository.list(), [deleted.account]);
    const stored = await getDoc(doc(database, "users/alice/mindspaceSync/versioned"));
    assert.deepEqual(stored.data(), {
        private: false, revision: deleted.account.revision, mindspace: null
    });

    assert.deepEqual(await repository.compareAndSet(original.id, created.account.revision, original),
        { status: "account-changed", account: deleted.account });
    const restored = await repository.compareAndSet(original.id, deleted.account.revision, original);
    assert.notEqual(restored.account.revision, created.account.revision);
    assert.deepEqual(await repository.compareAndSet(original.id, created.account.revision, null),
        { status: "account-changed", account: restored.account });
    assert.deepEqual(await repository.get(original.id), restored.account);
});

test("concurrent versioned changes accept only one expected revision", async () => {
    const database = authenticatedDatabase("alice");
    const first = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const second = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "race", ...publicMindspace("Original") };
    const created = await first.compareAndSet(original.id, null, original);

    const results = await Promise.all([
        first.compareAndSet(original.id, created.account.revision, { ...original, content: "Edited" }),
        second.compareAndSet(original.id, created.account.revision, null)
    ]);
    const saved = results.find((result) => result.status === "saved");
    const changed = results.find((result) => result.status === "account-changed");
    assert.ok(saved);
    assert.deepEqual(changed.account, saved.account);
    assert.deepEqual(await first.get(original.id), saved.account);
});

test("concurrent versioned creations cannot overwrite each other", async () => {
    const database = authenticatedDatabase("alice");
    const first = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const second = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "create-race", ...publicMindspace("Original") };
    const results = await Promise.all([
        first.compareAndSet(original.id, null, original),
        second.compareAndSet(original.id, null, { ...original, name: "Other" })
    ]);
    const saved = results.find((result) => result.status === "saved");
    const changed = results.find((result) => result.status === "account-changed");
    assert.ok(saved);
    assert.deepEqual(changed.account, saved.account);
    assert.deepEqual(await first.get(original.id), saved.account);
});

test("versioned sync rules require verified ownership, valid revisions and tombstones", async () => {
    const owner = authenticatedDatabase("alice");
    const other = authenticatedDatabase("bob");
    const unverified = authenticatedDatabase("alice", false);
    const path = "users/alice/mindspaceSync/rules";
    const ref = doc(owner, path);
    const revision = "00000000-0000-4000-8000-000000000001";
    const record = { private: false, revision, mindspace: publicMindspace() };

    await assertFails(setDoc(doc(other, path), record));
    await assertFails(getDoc(doc(unverified, path)));
    await assertFails(setDoc(ref, { ...record, revision: "invalid" }));
    await assertFails(setDoc(ref, { ...record, mindspace: null }));
    await assertFails(setDoc(ref, { ...record, mindspace: { ...publicMindspace(), private: true } }));
    await assertFails(setDoc(ref, { ...record, mindspace: { ...publicMindspace(), privateContent: "secret" } }));
    await assertSucceeds(setDoc(ref, record));
    await assertFails(getDoc(doc(other, path)));
    await assertFails(updateDoc(ref, { mindspace: publicMindspace("Changed") }));
    await assertFails(deleteDoc(ref));
    await assertFails(getDocs(collection(owner, "users/alice/mindspaceSync")));
    await assertSucceeds(getDocs(query(collection(owner, "users/alice/mindspaceSync"),
        where("private", "==", false))));
    await assertSucceeds(setDoc(ref, {
        private: false, revision: "00000000-0000-4000-8000-000000000002", mindspace: null
    }));
    await assertFails(updateDoc(ref, { name: "Name must not remain in a tombstone" }));
});

test("versioned writes reject private, mismatched and malformed input", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "safe", ...publicMindspace() };
    await assert.rejects(repository.compareAndSet("safe", "invalid", original), TypeError);
    await assert.rejects(repository.compareAndSet("safe", null, { ...original, private: true }), TypeError);
    await assert.rejects(repository.compareAndSet("other", null, original), TypeError);
    assert.deepEqual(await repository.compareAndSet("safe", null, null), { status: "saved", account: null });
    assert.equal(await repository.get("safe"), null);
});

test("private sync rules permit only owner-scoped encrypted version records", async () => {
    const owner = authenticatedDatabase("alice");
    const other = authenticatedDatabase("bob");
    const unverified = authenticatedDatabase("alice", false);
    const path = "users/alice/privateMindspaceSync/private";
    const reference = doc(owner, path);
    const record = {
        revision: "00000000-0000-4000-8000-000000000001",
        payload: {
            version: 1,
            iv: "AAAAAAAAAAAAAAAA",
            ciphertext: "A".repeat(24)
        }
    };

    await assertSucceeds(setDoc(reference, record));
    await assertSucceeds(getDoc(reference));
    await assertFails(getDoc(doc(other, path)));
    await assertFails(getDocs(collection(other, "users/alice/privateMindspaceSync")));
    await assertFails(setDoc(doc(other, path), record));
    await assertFails(getDoc(doc(unverified, path)));
    await assertFails(setDoc(doc(owner, "users/alice/privateMindspaceSync/plaintext"), {
        ...record,
        name: "Must not be stored in plaintext"
    }));
    await assertFails(setDoc(doc(owner, "users/alice/privateMindspaceSync/invalid-payload"), {
        ...record,
        payload: { ...record.payload, name: "Plaintext is forbidden" }
    }));
    await assertFails(setDoc(doc(owner, "users/alice/privateMindspaceSync/tombstone-create"), {
        ...record,
        payload: null
    }));
    await assertSucceeds(setDoc(reference, {
        ...record,
        revision: "00000000-0000-4000-8000-000000000002",
        payload: null
    }));
    await assertFails(deleteDoc(reference));
});

test("private sync repository performs revision-checked encrypted writes", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebasePrivateMindspaceRepository({ firestore: database, uid: "alice" });
    const payload = {
        version: 1,
        iv: "AAAAAAAAAAAAAAAA",
        ciphertext: "A".repeat(24)
    };
    const created = await repository.compareAndSet("private", null, payload);
    const changed = await repository.compareAndSet("private", created.account.revision, {
        ...payload,
        iv: "BBBBBBBBBBBBBBBB"
    });

    assert.equal(created.status, "saved");
    assert.notEqual(created.account.revision, changed.account.revision);
    assert.deepEqual(await repository.get("private"), changed.account);
    assert.deepEqual(await repository.list(), [changed.account]);
    assert.deepEqual(await repository.compareAndSet("private", created.account.revision, payload), {
        status: "account-changed",
        account: changed.account
    });
    const stored = await getDoc(doc(database, "users/alice/privateMindspaceSync/private"));
    assert.deepEqual(Object.keys(stored.data()).sort(), ["payload", "revision"]);
});

test("private vault recovery is owner-only and stores only the wrapped vault key", async () => {
    const owner = authenticatedDatabase("alice");
    const other = authenticatedDatabase("bob");
    const unverified = authenticatedDatabase("alice", false);
    const path = "users/alice/privateVaults/main";
    const reference = doc(owner, path);
    const record = {
        version: 1,
        revision: "00000000-0000-4000-8000-000000000001",
        prfSalt: "A".repeat(43),
        recoveryWrapper: {
            version: 1,
            salt: "B".repeat(43),
            iv: "C".repeat(16),
            ciphertext: "D".repeat(64)
        }
    };

    await assertSucceeds(setDoc(reference, record));
    await assertSucceeds(getDoc(reference));
    await assertFails(getDoc(doc(other, path)));
    await assertFails(getDoc(doc(unverified, path)));
    await assertFails(getDocs(collection(owner, "users/alice/privateVaults")));
    await assertFails(setDoc(doc(owner, "users/alice/privateVaults/extra"), record));
    await assertFails(setDoc(doc(owner, "users/alice/privateVaults/plaintext"), {
        ...record,
        recoveryKey: "must-not-be-stored"
    }));
    await assertFails(updateDoc(reference, { revision: record.revision }));
    await assertFails(deleteDoc(reference));
});

test("a second device restores the same vault key from its recovery wrapper", async () => {
    const database = authenticatedDatabase("alice");
    const firstDevice = createFirebasePrivateVaultRecoveryRepository({ firestore: database, uid: "alice" });
    const secondDevice = createFirebasePrivateVaultRecoveryRepository({ firestore: database, uid: "alice" });
    const key = await createVaultKey();
    const recoveryKey = createRecoveryKey();
    const vault = {
        version: 1,
        accountUid: "alice",
        prfSalt: createPrfSalt(),
        passkeyWrappers: [],
        recoveryWrapper: await wrapVaultKeyWithRecoveryKey(key, recoveryKey)
    };
    const saved = await firstDevice.compareAndSet(null, vault);
    const fetched = await secondDevice.get();
    const restoredVault = createPrivateVaultFromRecoveryRecord(fetched, "alice");
    const restoredKey = await unwrapVaultKeyWithRecoveryKey(restoredVault.recoveryWrapper, recoveryKey);
    const encryptedContent = await encryptVaultContent("cross-device recovery", key, "private-space");
    const newRecoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, createRecoveryKey());
    const rotated = await firstDevice.compareAndSet(
        saved.account.revision,
        { ...vault, recoveryWrapper: newRecoveryWrapper }
    );
    const stored = await getDoc(doc(database, "users/alice/privateVaults/main"));

    assert.equal(saved.status, "saved");
    assert.equal(
        await decryptVaultContent(encryptedContent, restoredKey, "private-space"),
        "cross-device recovery"
    );
    assert.deepEqual(Object.keys(stored.data()).sort(), [
        "prfSalt", "recoveryWrapper", "revision", "version"
    ]);
    assert.equal(rotated.status, "saved");
    assert.equal(stored.data().recoveryWrapper.ciphertext, newRecoveryWrapper.ciphertext);
    assert.equal(JSON.stringify(stored.data()).includes(recoveryKey), false);
    assert.deepEqual(await firstDevice.compareAndSet(null, vault), {
        status: "account-changed",
        account: await secondDevice.get()
    });
    await assert.rejects(firstDevice.compareAndSet(rotated.account.revision, null), TypeError);
});

test("reconciles isolated local devices through Firestore and preserves offline conflicts", async () => {
    const firstDatabase = authenticatedDatabase("alice");
    const secondDatabase = authenticatedDatabase("alice");
    const locks = { request: async (_name, _options, callback) => callback() };
    async function device(database) {
        const values = new Map();
        const storage = {
            getItem: (key) => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value)
        };
        const local = createLocalMindspaceRepository(storage, { locks });
        await local.initialize();
        const account = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
        return { local, sync: createMindspaceSync({ localRepository: local, accountRepository: account }) };
    }

    const first = await device(firstDatabase);
    const second = await device(secondDatabase);
    const original = { id: "two-devices", ...publicMindspace("Original") };
    await first.local.create(original);
    await first.sync.synchronize();
    await second.sync.synchronize();
    assert.deepEqual(second.local.getSnapshot(), [original]);

    await disableNetwork(firstDatabase);
    try {
        await first.local.update(original.id, { ...original, name: "Offline edit" });
        await assert.rejects(first.sync.synchronize());
        await second.local.update(original.id, { ...original, name: "Other device" });
        await second.sync.synchronize();
    } finally {
        await enableNetwork(firstDatabase);
    }
    const result = await first.sync.synchronize();
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0].local.name, "Offline edit");
    assert.equal(result.conflicts[0].account.mindspace.name, "Other device");
    assert.equal(first.local.getSnapshot()[0].name, "Offline edit");
    const merged = { ...original, name: "Merged" };
    const resolution = await first.sync.resolveConflict(result.conflicts[0], merged);
    assert.equal(resolution.status, "resolved");
    assert.deepEqual(first.local.getSnapshot(), [merged]);
    assert.deepEqual(await second.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.deepEqual(second.local.getSnapshot(), [merged]);
});

test("website sync controller connects isolated local data to versioned Firestore", async () => {
    const database = authenticatedDatabase("alice");
    const values = new Map();
    const storage = {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
    const locks = { request: async (_name, _options, callback) => callback({}) };
    const local = createLocalMindspaceRepository(storage, { locks });
    await local.initialize();
    const account = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const original = { id: "website-controller", ...publicMindspace("Local") };
    await local.create(original);
    const results = [];
    const controller = createWebsiteSync({
        enabled: true,
        localRepository: local,
        createAccountRepository: async () => account,
        isSessionCurrent: () => true,
        shouldDeferPull: () => false,
        onResult: (result) => results.push(result),
        onError: (error) => { throw error; }
    });

    await controller.request();
    assert.deepEqual((await account.get(original.id)).mindspace, original);
    const changed = { ...original, name: "Cloud" };
    const revision = (await account.get(original.id)).revision;
    await account.compareAndSet(original.id, revision, changed);
    await controller.request();
    assert.deepEqual(local.getSnapshot(), [changed]);
    assert.ok(results.length >= 2);
    results.forEach((result) => assert.deepEqual(result, { conflicts: [], retryIds: [] }));
    controller.stop();
});

test("website sync controller transfers private records only as encrypted envelopes", async () => {
    const firstDatabase = authenticatedDatabase("alice");
    const secondDatabase = authenticatedDatabase("alice");
    const locks = { request: async (_name, _options, callback) => callback({}) };
    async function device(database) {
        const values = new Map();
        const storage = {
            getItem: (key) => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value)
        };
        const local = createLocalMindspaceRepository(storage, { locks });
        await local.initialize();
        const controller = createWebsiteSync({
            enabled: true,
            localRepository: local,
            createAccountRepository: async () =>
                createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" }),
            createPrivateAccountRepository: async () =>
                createFirebasePrivateMindspaceRepository({ firestore: database, uid: "alice" }),
            isSessionCurrent: () => true,
            shouldDeferPull: () => false,
            onResult: () => {},
            onError: (error) => { throw error; }
        });
        return { local, controller };
    }

    const first = await device(firstDatabase);
    const second = await device(secondDatabase);
    const id = "private-two-devices";
    const payload = await encryptPrivateMindspaceEnvelope({
        id,
        name: "Secret name",
        favorite: true,
        favoriteIcon: "heart",
        private: true,
        content: "Secret body"
    }, await createVaultKey());
    const localPlaceholder = {
        id,
        name: "Private MindSpace",
        favorite: false,
        private: true,
        privateSyncPayload: payload
    };

    try {
        await first.local.create(localPlaceholder);
        await first.controller.request();
        const stored = await getDoc(doc(firstDatabase, "users/alice/privateMindspaceSync", id));
        assert.deepEqual(Object.keys(stored.data()).sort(), ["payload", "revision"]);
        assert.equal(JSON.stringify(stored.data()).includes("Secret name"), false);
        assert.equal(JSON.stringify(stored.data()).includes("Secret body"), false);

        await second.controller.request();
        assert.deepEqual(second.local.getSnapshot(), [localPlaceholder]);
    } finally {
        first.controller.stop();
        second.controller.stop();
    }
});

test("versioned account repository reports server changes and unregisters its watcher", async () => {
    const database = authenticatedDatabase("alice");
    const repository = createFirebaseVersionedMindspaceRepository({ firestore: database, uid: "alice" });
    const first = { id: "watched", ...publicMindspace("First") };
    const initialRevision = (await repository.compareAndSet(first.id, null, first)).account.revision;
    let changes = 0;
    let resolveInitial;
    let resolveUpdated;
    const listenerErrors = [];
    const initial = new Promise((resolve) => { resolveInitial = resolve; });
    const updated = new Promise((resolve) => { resolveUpdated = resolve; });
    async function waitForSnapshot(event, message) {
        const controller = new AbortController();
        try {
            await Promise.race([
                event,
                delay(5000, undefined, { signal: controller.signal })
                    .then(() => { throw new Error(message); })
            ]);
        } finally {
            controller.abort();
        }
    }
    const unsubscribe = repository.watchChanges(() => {
        changes += 1;
        if (changes === 1) resolveInitial();
        if (changes === 2) resolveUpdated();
    }, (error) => {
        listenerErrors.push(error);
        resolveInitial();
        resolveUpdated();
    });
    try {
        await waitForSnapshot(initial, "Initial Firestore snapshot timed out.");
        const second = { ...first, name: "Updated" };
        await repository.compareAndSet(first.id, initialRevision, second);
        await waitForSnapshot(updated, "Firestore change snapshot timed out.");
        assert.equal(changes, 2);
        assert.deepEqual(listenerErrors, []);
    } finally {
        unsubscribe();
    }
});
