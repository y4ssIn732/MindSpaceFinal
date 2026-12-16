import assert from "node:assert/strict";
import test from "node:test";
import { createLocalMindspaceRepository } from "./mindspace-repository.js";
import { createPrivateMindspaceSync } from "./mindspace-private-sync.js";

const clone = (value) => JSON.parse(JSON.stringify(value));

function createLocks() {
    return {
        request: async (_name, _options, callback) => callback({})
    };
}

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
}

function payload(iv) {
    return {
        version: 1,
        iv: iv.repeat(16),
        ciphertext: "A".repeat(48)
    };
}

function privateSpace(id, encryptedPayload) {
    return {
        id,
        name: "Private MindSpace",
        favorite: false,
        private: true,
        privateSyncPayload: encryptedPayload
    };
}

function createAccount() {
    const records = new Map();
    let revision = 0;
    return {
        async list() { return clone([...records.values()]); },
        async get(id) { return clone(records.get(id) || null); },
        async compareAndSet(id, expected, nextPayload) {
            const current = records.get(id) || null;
            if ((current ? current.revision : null) !== expected) {
                return { status: "account-changed", account: clone(current) };
            }
            if (!current && nextPayload === null) return { status: "saved", account: null };
            const account = { id, revision: `revision-${++revision}`, payload: clone(nextPayload) };
            records.set(id, account);
            return { status: "saved", account: clone(account) };
        }
    };
}

async function createDevice(account, locks = createLocks(), storage = createStorage()) {
    const localRepository = createLocalMindspaceRepository(storage, { locks });
    await localRepository.initialize();
    return {
        localRepository,
        sync: createPrivateMindspaceSync({ localRepository, accountRepository: account })
    };
}

test("syncs private ciphertext between devices without copying plaintext fields", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    const original = privateSpace("private-one", payload("B"));

    await first.localRepository.create(original);
    assert.deepEqual(await first.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.deepEqual(await second.sync.synchronize(), { conflicts: [], retryIds: [] });

    const pulled = await second.localRepository.get(original.id);
    assert.deepEqual(pulled.privateSyncPayload, original.privateSyncPayload);
    assert.equal(pulled.name, "Private MindSpace");
    const cloud = await account.get(original.id);
    assert.deepEqual(cloud.payload, original.privateSyncPayload);
    assert.equal(Object.keys(cloud).includes("mindspace"), false);
    assert.equal(JSON.stringify(cloud).includes("Private MindSpace"), false);
});

test("preserves both encrypted versions when two devices edit offline", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    const original = privateSpace("private-conflict", payload("B"));

    await first.localRepository.create(original);
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.localRepository.update(original.id, privateSpace(original.id, payload("C")));
    await second.localRepository.update(original.id, privateSpace(original.id, payload("D")));
    await first.sync.synchronize();

    const result = await second.sync.synchronize();
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0].scope, "private");
    assert.equal(result.conflicts[0].type, "edit");
    assert.deepEqual(result.conflicts[0].local, payload("D"));
    assert.deepEqual(result.conflicts[0].account.payload, payload("C"));

    const state = await second.localRepository.withExclusiveAccess(({ readSyncState }) => readSyncState());
    assert.deepEqual(state.privateSyncConflicts[0].local, payload("D"));
    assert.deepEqual((await account.get(original.id)).payload, payload("C"));
});

test("a private deletion conflicts with a concurrent remote edit", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    const original = privateSpace("private-deletion", payload("B"));

    await first.localRepository.create(original);
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.localRepository.delete(original.id);
    await second.localRepository.update(original.id, privateSpace(original.id, payload("C")));
    await second.sync.synchronize();

    const result = await first.sync.synchronize();
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0].type, "deletion");
    assert.equal(result.conflicts[0].local, null);
    assert.deepEqual(result.conflicts[0].account.payload, payload("C"));
    assert.equal(await first.localRepository.get(original.id), null);
});

test("resolves a private conflict only against the reviewed encrypted revision", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    const original = privateSpace("private-resolution", payload("B"));

    await first.localRepository.create(original);
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.localRepository.update(original.id, privateSpace(original.id, payload("C")));
    await second.localRepository.update(original.id, privateSpace(original.id, payload("D")));
    await first.sync.synchronize();
    const conflict = (await second.sync.synchronize()).conflicts[0];
    const versions = await second.sync.inspectConflict(conflict);
    const resolution = privateSpace(original.id, payload("E"));

    assert.equal(versions.status, "available");
    assert.equal((await second.sync.resolveConflict(conflict, resolution, versions)).status, "resolved");
    assert.deepEqual((await account.get(original.id)).payload, payload("E"));
    assert.deepEqual((await second.localRepository.get(original.id)).privateSyncPayload, payload("E"));
    assert.deepEqual(
        await second.localRepository.withExclusiveAccess(({ readSyncState }) => readSyncState()).then((state) =>
            state.privateSyncConflicts || []),
        []
    );
});
