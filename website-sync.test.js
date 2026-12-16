import assert from "node:assert/strict";
import test from "node:test";
import { createLocalMindspaceRepository } from "./mindspace-repository.js";
import { createWebsiteSync } from "./website-sync.js";

const space = (id, name = id) => ({ id, name, favorite: false, private: false });

async function localRepository() {
    const values = new Map();
    const storage = {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
    const locks = { request: async (_name, _options, callback) => callback({}) };
    const repository = createLocalMindspaceRepository(storage, { locks });
    await repository.initialize();
    return repository;
}

function accountRepository(initial = []) {
    const records = new Map(initial.map((record) => [record.id, record]));
    const writes = [];
    return {
        writes,
        async list() { return [...records.values()]; },
        async get(id) { return records.get(id) || null; },
        async compareAndSet(id, expected, mindspace) {
            const current = records.get(id) || null;
            assert.equal(current?.revision || null, expected);
            const record = { id, revision: `revision-${writes.length + 1}`, mindspace };
            records.set(id, record);
            writes.push(record);
            return { status: "saved", account: record };
        }
    };
}

function createController(options = {}) {
    return createWebsiteSync({
        enabled: true,
        localRepository: options.localRepository,
        createAccountRepository: options.createAccountRepository,
        createPrivateAccountRepository: options.createPrivateAccountRepository,
        isSessionCurrent: options.isSessionCurrent || (() => true),
        shouldDeferPull: () => false,
        onResult: options.onResult || (() => {}),
        onError: options.onError || ((error) => { throw error; })
    });
}

test("disabled website synchronization never initializes or accesses the account repository", async () => {
    let created = false;
    const controller = createWebsiteSync({
        enabled: false,
        createAccountRepository: () => { created = true; },
        isSessionCurrent: () => true
    });
    await controller.request();
    controller.stop();
    await controller.request();
    assert.equal(created, false);
});

test("connects the local repository to the versioned account repository", async () => {
    const local = await localRepository();
    await local.create(space("local"));
    await local.create({ ...space("private"), private: true });
    const account = accountRepository([{ id: "remote", revision: "remote-1", mindspace: space("remote") }]);
    const results = [];
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account,
        onResult: (result) => results.push(result)
    });
    await controller.request();
    assert.deepEqual(account.writes.map((record) => record.id), ["local"]);
    assert.deepEqual(local.getSnapshot().map((item) => item.id), ["local", "private", "remote"]);
    assert.deepEqual(results, [{ conflicts: [], retryIds: [] }]);
});

test("exposes saved conflicts for review and confirmed resolution", async () => {
    const account = accountRepository();
    const first = await localRepository();
    const second = await localRepository();
    const conflicts = [];
    const firstController = createController({ localRepository: first, createAccountRepository: async () => account });
    const secondController = createController({
        localRepository: second,
        createAccountRepository: async () => account,
        onResult: (result) => conflicts.push(...result.conflicts)
    });
    await first.create(space("one"));
    await firstController.request();
    await secondController.request();
    await first.update("one", space("one", "Account edit"));
    await second.update("one", space("one", "Local edit"));
    await firstController.request();
    await secondController.request();
    assert.equal(conflicts.length, 1);
    const reviewed = await secondController.inspectConflict(conflicts[0]);
    assert.equal(reviewed.local.name, "Local edit");
    assert.equal(reviewed.account.mindspace.name, "Account edit");
    const merged = space("one", "Merged");
    assert.equal((await secondController.resolveConflict(conflicts[0], merged, reviewed)).status, "resolved");
    assert.deepEqual((await account.get("one")).mindspace, merged);
    assert.deepEqual(second.getSnapshot(), [merged]);
    secondController.stop();
    await assert.rejects(secondController.inspectConflict(conflicts[0]), /session changed/);
});

test("coalesces requests arriving during an in-flight sync into a follow-up run", async () => {
    const local = await localRepository();
    let unblock;
    let started;
    const ready = new Promise((resolve) => { started = resolve; });
    const gate = new Promise((resolve) => { unblock = resolve; });
    const account = accountRepository();
    let reads = 0;
    account.list = async () => {
        reads += 1;
        if (reads === 1) {
            started();
            await gate;
        }
        return [];
    };
    const controller = createController({ localRepository: local, createAccountRepository: async () => account });
    const first = controller.request();
    await ready;
    const second = controller.request();
    const third = controller.request();
    unblock();
    await Promise.all([first, second, third]);
    assert.equal(reads, 2);
});

test("stopping an old session prevents an in-flight read from changing local data", async () => {
    const local = await localRepository();
    let unblock;
    let started;
    const ready = new Promise((resolve) => { started = resolve; });
    const gate = new Promise((resolve) => { unblock = resolve; });
    let reported = false;
    const account = accountRepository();
    account.list = async () => {
        started();
        await gate;
        return [{ id: "remote", revision: "remote-1", mindspace: space("remote") }];
    };
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account,
        onResult: () => { reported = true; },
        onError: () => { reported = true; }
    });
    const running = controller.request();
    await ready;
    controller.stop();
    unblock();
    await running;
    assert.deepEqual(local.getSnapshot(), []);
    assert.equal(reported, false);
});

test("stopping during a cloud write retains its pending marker without reporting success", async () => {
    const local = await localRepository();
    await local.create(space("local"));
    let unblock;
    let started;
    const ready = new Promise((resolve) => { started = resolve; });
    const gate = new Promise((resolve) => { unblock = resolve; });
    const account = accountRepository();
    const save = account.compareAndSet;
    account.compareAndSet = async (...args) => {
        started();
        await gate;
        return save(...args);
    };
    let reported = false;
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account,
        onResult: () => { reported = true; },
        onError: () => { reported = true; }
    });
    const running = controller.request();
    await ready;
    controller.stop();
    unblock();
    await running;
    const state = await local.withExclusiveAccess(({ readSyncState }) => readSyncState());
    assert.deepEqual(state.syncPending, ["local"]);
    assert.equal(account.writes.length, 1);
    assert.equal(reported, false);
});

test("reports missing Web Locks without changing or uploading local records", async () => {
    const values = new Map();
    const local = createLocalMindspaceRepository({
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    });
    await local.initialize();
    await local.create(space("local"));
    const account = accountRepository();
    const errors = [];
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account,
        onError: (error) => errors.push(error.message)
    });
    await controller.request();
    assert.match(errors[0], /Web Locks/);
    assert.deepEqual(local.getSnapshot(), [space("local")]);
    assert.deepEqual(account.writes, []);
});

test("reports initialization errors and retries on a later request", async () => {
    const local = await localRepository();
    const account = accountRepository();
    const errors = [];
    let attempts = 0;
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => {
            attempts += 1;
            if (attempts === 1) throw new Error("Offline");
            return account;
        },
        onError: (error) => errors.push(error.message)
    });
    await controller.request();
    await controller.request();
    assert.deepEqual(errors, ["Offline"]);
    assert.equal(attempts, 2);
});

test("initializes the private repository and registers each account listener only once", async () => {
    const local = await localRepository();
    const publicAccount = accountRepository();
    let publicWatches = 0;
    let privateWatches = 0;
    let privateReads = 0;
    let publicStops = 0;
    let privateStops = 0;
    publicAccount.watchChanges = () => {
        publicWatches += 1;
        return () => { publicStops += 1; };
    };
    const privateAccount = {
        async list() {
            privateReads += 1;
            return [];
        },
        async compareAndSet() {
            throw new Error("No private records should be written.");
        },
        watchChanges() {
            privateWatches += 1;
            return () => { privateStops += 1; };
        }
    };
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => publicAccount,
        createPrivateAccountRepository: async () => privateAccount
    });

    await controller.request();
    await controller.request();
    assert.equal(privateReads, 2);
    assert.equal(publicWatches, 1);
    assert.equal(privateWatches, 1);
    controller.stop();
    assert.equal(publicStops, 1);
    assert.equal(privateStops, 1);
});

test("restarts synchronization on account changes and unregisters the listener on stop", async () => {
    const local = await localRepository();
    const account = accountRepository();
    let change;
    let unsubscribed = 0;
    let reads = 0;
    account.list = async () => {
        reads += 1;
        return [];
    };
    account.watchChanges = (onChange) => {
        change = onChange;
        return () => { unsubscribed += 1; };
    };
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account
    });
    await controller.request();
    assert.equal(reads, 1);
    change();
    await controller.request();
    assert.equal(reads, 2);
    controller.stop();
    assert.equal(unsubscribed, 1);
});

test("surfaces and retries after a terminal account-listener error", async () => {
    const local = await localRepository();
    const account = accountRepository();
    let listenerError;
    let watches = 0;
    let unsubscribed = 0;
    account.watchChanges = (_onChange, onError) => {
        watches += 1;
        listenerError = onError;
        return () => { unsubscribed += 1; };
    };
    const errors = [];
    const controller = createController({
        localRepository: local,
        createAccountRepository: async () => account,
        onError: (error) => errors.push(error.message)
    });
    await controller.request();
    listenerError(new Error("Listener failed"));
    assert.deepEqual(errors, ["Listener failed"]);
    assert.equal(unsubscribed, 1);
    await controller.request();
    assert.equal(watches, 2);
    controller.stop();
    assert.equal(unsubscribed, 2);
});
