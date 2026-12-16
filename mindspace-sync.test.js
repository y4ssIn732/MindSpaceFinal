import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createLocalMindspaceRepository, SyncedMindspacePrivacyError } from "./mindspace-repository.js";
import { acquireMindspaceEditorAccess } from "./mindspace-editor-access.js";
import { createMindspaceSync } from "./mindspace-sync.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
const space = (id, name = "Original") => ({ id, name, favorite: false, private: false });

function createLocks() {
    const queues = new Map();
    return {
        request(name, _options, callback) {
            const previous = queues.get(name) || Promise.resolve();
            const result = previous.then(callback);
            queues.set(name, result.catch(() => {}));
            return result;
        }
    };
}

function createStorage() {
    const values = new Map();
    let fail = false;
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem(key, value) {
            if (fail) throw new Error("Storage unavailable.");
            values.set(key, value);
        },
        failWrites(value) { fail = value; }
    };
}

function createAccount() {
    const records = new Map();
    let revision = 0;
    return {
        afterWrite: null,
        async list() { return clone([...records.values()]); },
        async get(id) { return clone(records.get(id) || null); },
        async compareAndSet(id, expected, mindspace) {
            const current = records.get(id) || null;
            if ((current ? current.revision : null) !== expected) {
                return { status: "account-changed", account: clone(current) };
            }
            if (!current && !mindspace) return { status: "saved", account: null };
            const next = { id, revision: `revision-${++revision}`, mindspace: clone(mindspace) };
            records.set(id, next);
            if (this.afterWrite) await this.afterWrite();
            return { status: "saved", account: clone(next) };
        },
        forget(id) { records.delete(id); }
    };
}

async function createDevice(account, locks = createLocks(), storage = createStorage()) {
    const local = createLocalMindspaceRepository(storage, { locks });
    await local.initialize();
    return { local, storage, sync: createMindspaceSync({ localRepository: local, accountRepository: account }) };
}

async function readState(local) {
    return local.withExclusiveAccess(({ readSyncState }) => readSyncState());
}

test("synchronizes creates, edits and deletions between two devices", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    const original = space("one");
    await first.local.create(original);
    assert.deepEqual(await first.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.deepEqual(await second.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.deepEqual(second.local.getSnapshot(), [original]);

    await second.local.update("one", space("one", "Updated"));
    await second.sync.synchronize();
    await first.sync.synchronize();
    assert.deepEqual(first.local.getSnapshot(), [space("one", "Updated")]);

    await first.local.delete("one");
    await first.sync.synchronize();
    await second.sync.synchronize();
    assert.deepEqual(second.local.getSnapshot(), []);
    assert.equal((await readState(second.local)).syncBase[0].mindspace, null);
});

test("preserves both conflict snapshots across restart and later changes", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    await first.local.create(space("one"));
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.local.update("one", space("one", "Device A"));
    await second.local.update("one", space("one", "Device B"));
    await first.sync.synchronize();

    const result = await second.sync.synchronize();
    assert.equal(result.conflicts[0].type, "edit");
    assert.equal(result.conflicts[0].local.name, "Device B");
    assert.equal(result.conflicts[0].account.mindspace.name, "Device A");
    const restarted = await createDevice(account, createLocks(), second.storage);
    assert.equal((await restarted.sync.synchronize()).conflicts[0].type, "edit");
    assert.equal(restarted.local.getSnapshot()[0].name, "Device B");

    await first.local.delete("one");
    await first.sync.synchronize();
    await restarted.local.update("one", space("one", "Later local edit"));
    const savedConflict = (await restarted.sync.synchronize()).conflicts[0];
    assert.equal(savedConflict.type, "edit");
    assert.equal(savedConflict.local.name, "Device B");
    assert.equal(savedConflict.account.mindspace.name, "Device A");
    assert.equal(restarted.local.getSnapshot()[0].name, "Later local edit");
    assert.equal((await account.list())[0].mindspace, null);
});

test("preserves an offline edit when the account deleted the MindSpace", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    await first.local.create(space("one"));
    await first.sync.synchronize();
    await second.sync.synchronize();
    await second.local.update("one", space("one", "Offline edit"));
    await first.local.delete("one");
    await first.sync.synchronize();
    const conflict = (await second.sync.synchronize()).conflicts[0];
    assert.equal(conflict.type, "deletion");
    assert.equal(conflict.local.name, "Offline edit");
    assert.equal(conflict.account.mindspace, null);
    assert.equal(second.local.getSnapshot()[0].name, "Offline edit");
});

test("preserves a local deletion when the account was edited", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    await first.local.create(space("one"));
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.local.update("one", space("one", "Account edit"));
    await second.local.delete("one");
    await first.sync.synchronize();
    const result = await second.sync.synchronize();
    assert.equal(result.conflicts[0].type, "deletion");
    assert.equal(result.conflicts[0].local, null);
    assert.equal(result.conflicts[0].account.mindspace.name, "Account edit");
    assert.equal((await readState(second.local)).syncBase[0].mindspace.name, "Original");
});

test("recovers a confirmed cloud write after local persistence fails", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    account.afterWrite = () => device.storage.failWrites(true);
    await assert.rejects(device.sync.synchronize(), /Storage unavailable/);
    assert.deepEqual((await readState(device.local)).syncPending, ["one"]);
    device.storage.failWrites(false);
    account.afterWrite = null;
    assert.deepEqual(await device.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.deepEqual((await readState(device.local)).syncBase, await account.list());
});

test("keeps a local deletion as a conflict after an unacknowledged cloud create", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    account.afterWrite = () => { throw new Error("Connection lost after write."); };
    await assert.rejects(device.sync.synchronize(), /Connection lost/);
    account.afterWrite = null;
    await device.local.delete("one");
    const result = await device.sync.synchronize();
    assert.equal(result.conflicts[0].type, "deletion");
    assert.equal(result.conflicts[0].local, null);
    assert.deepEqual(device.local.getSnapshot(), []);
    assert.equal((await account.list())[0].mindspace.name, "Original");
});

test("retains a newer local edit made while a cloud write is in flight", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    account.afterWrite = async () => {
        account.afterWrite = null;
        await device.local.update("one", space("one", "Newer"));
    };
    await device.sync.synchronize();
    assert.equal(device.local.getSnapshot()[0].name, "Newer");
    assert.equal((await readState(device.local)).syncBase[0].mindspace.name, "Original");
    await device.sync.synchronize();
    assert.equal((await account.list())[0].mindspace.name, "Newer");
});

test("preserves both edits if the account changes before a conditional write", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    await device.sync.synchronize();
    await device.local.update("one", space("one", "Local edit"));
    const compareAndSet = account.compareAndSet.bind(account);
    let raced = false;
    account.compareAndSet = async (id, expected, mindspace) => {
        if (!raced) {
            raced = true;
            await compareAndSet(id, expected, space(id, "Account edit"));
        }
        return compareAndSet(id, expected, mindspace);
    };
    const result = await device.sync.synchronize();
    assert.equal(result.conflicts[0].local.name, "Local edit");
    assert.equal(result.conflicts[0].account.mindspace.name, "Account edit");
    assert.deepEqual((await readState(device.local)).syncPending, ["one"]);
});

test("does not upload private spaces or silently remove an existing cloud copy", async () => {
    const account = createAccount();
    await account.compareAndSet("shared-id", null, space("shared-id"));
    const device = await createDevice(account);
    const privateSpace = { ...space("shared-id", "Private"), private: true, privateContent: { ciphertext: "secret" } };
    await device.local.create(privateSpace);
    await device.local.create({ ...privateSpace, id: "local-only" });
    const result = await device.sync.synchronize();
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0].type, "private");
    assert.deepEqual((await account.list()).map((record) => record.mindspace), [space("shared-id")]);
    assert.deepEqual(device.local.getSnapshot(), [privateSpace, { ...privateSpace, id: "local-only" }]);
});

test("blocks making a pending or synced public MindSpace private", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    const privateSpace = { ...space("one"), private: true, privateContent: { ciphertext: "secret" } };
    account.afterWrite = async () => {
        await assert.rejects(device.local.update("one", privateSpace), SyncedMindspacePrivacyError);
    };
    await device.sync.synchronize();
    await assert.rejects(device.local.update("one", privateSpace), SyncedMindspacePrivacyError);
    assert.deepEqual(device.local.getSnapshot(), [space("one")]);
});

test("reports unexpectedly missing account records instead of propagating deletion", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    await device.sync.synchronize();
    account.forget("one");
    const result = await device.sync.synchronize();
    assert.equal(result.conflicts[0].type, "account-missing");
    assert.deepEqual(device.local.getSnapshot(), [space("one")]);
});

test("serializes concurrent sync runs without blocking local edits", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    await device.local.create(space("one"));
    let release;
    let notifyStarted;
    const started = new Promise((resolve) => { notifyStarted = resolve; });
    const gate = new Promise((resolve) => { release = resolve; });
    let listCalls = 0;
    const originalList = account.list;
    account.list = async () => {
        listCalls += 1;
        if (listCalls === 1) {
            notifyStarted();
            await gate;
        }
        return originalList();
    };
    const first = device.sync.synchronize();
    await started;
    const second = device.sync.synchronize();
    await device.local.update("one", space("one", "Edited"));
    assert.equal(listCalls, 1);
    release();
    assert.deepEqual(await first, { conflicts: [], retryIds: [] });
    assert.deepEqual(await second, { conflicts: [], retryIds: [] });
    assert.equal((await account.list())[0].mindspace.name, "Edited");
});

async function createEditConflict(locks = createLocks()) {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account, locks);
    await first.local.create(space("one"));
    await first.sync.synchronize();
    await second.sync.synchronize();
    await first.local.update("one", space("one", "Account edit"));
    await second.local.update("one", space("one", "Local edit"));
    await first.sync.synchronize();
    const { conflicts } = await second.sync.synchronize();
    return { account, first, second, conflict: conflicts[0] };
}

test("conflict resolution waits until every editor has closed", async () => {
    const originalLocks = createLocks();
    const held = new Set();
    const locks = {
        request(name, options, callback) {
            if (!name.startsWith("mindspace-editor:")) return originalLocks.request(name, options, callback);
            if (options.ifAvailable && held.has(name)) return Promise.resolve(callback(null));
            if (held.has(name)) throw new Error("Unexpected lock contention in test.");
            held.add(name);
            return Promise.resolve().then(() => callback({ name })).finally(() => held.delete(name));
        }
    };
    const { account, second, conflict } = await createEditConflict(locks);
    const editor = await acquireMindspaceEditorAccess(second.local, "one");
    const before = await account.get("one");
    assert.deepEqual(await second.sync.resolveConflict(conflict, conflict.local), { status: "editor-open" });
    assert.deepEqual(await account.get("one"), before);
    assert.equal((await readState(second.local)).syncConflicts.length, 1);
    await editor.release();
    assert.equal((await second.sync.resolveConflict(conflict, conflict.local)).status, "resolved");
});

test("conflict resolution defers while the current tab still displays the editor", async () => {
    const { account, second, conflict } = await createEditConflict();
    const sync = createMindspaceSync({
        localRepository: second.local,
        accountRepository: account,
        shouldDeferPull: (id) => id === "one"
    });
    const before = await account.get("one");
    assert.deepEqual(await sync.resolveConflict(conflict, conflict.local), { status: "editor-open" });
    assert.deepEqual(await account.get("one"), before);
    assert.equal((await readState(second.local)).syncConflicts.length, 1);
});

test("an editor cannot open between the conflict check and its confirmed local save", async () => {
    const originalLocks = createLocks();
    let exclusive = false;
    let waitingEditor = null;
    const locks = {
        request(name, options, callback) {
            if (!name.startsWith("mindspace-editor:")) return originalLocks.request(name, options, callback);
            if (options.mode === "shared" && exclusive) {
                return new Promise((resolve, reject) => {
                    waitingEditor = () => Promise.resolve().then(() => callback({ name })).then(resolve, reject);
                });
            }
            if (options.ifAvailable && exclusive) return Promise.resolve(callback(null));
            exclusive = options.mode === "exclusive";
            return Promise.resolve().then(() => callback({ name })).finally(() => {
                exclusive = false;
                if (waitingEditor) waitingEditor();
            });
        }
    };
    const { account, second, conflict } = await createEditConflict(locks);
    let releaseWrite;
    let notifyWrite;
    const writeStarted = new Promise((resolve) => { notifyWrite = resolve; });
    const gate = new Promise((resolve) => { releaseWrite = resolve; });
    account.afterWrite = async () => {
        notifyWrite();
        await gate;
    };
    const resolving = second.sync.resolveConflict(conflict, conflict.local);
    await writeStarted;
    let editorOpened = false;
    const editor = second.local.withEditorAccess("one", () => { editorOpened = true; });
    await setImmediate();
    assert.equal(editorOpened, false);
    releaseWrite();
    assert.equal((await resolving).status, "resolved");
    await editor;
    assert.equal(editorOpened, true);
});

test("conflict resolution saves a merged version and clears the conflict", async () => {
    const { account, second, conflict } = await createEditConflict();
    const merged = space("one", "Merged");
    const result = await second.sync.resolveConflict(conflict, merged);
    assert.equal(result.status, "resolved");
    assert.deepEqual(second.local.getSnapshot(), [merged]);
    assert.deepEqual((await account.list())[0].mindspace, merged);
    const state = await readState(second.local);
    assert.equal(state.syncConflicts, undefined);
    assert.deepEqual(state.syncBase, await account.list());
});

test("a deletion conflict can be resolved by accepting deletion or retaining the edit", async () => {
    for (const keep of [false, true]) {
        const account = createAccount();
        const first = await createDevice(account);
        const second = await createDevice(account);
        await first.local.create(space("one"));
        await first.sync.synchronize();
        await second.sync.synchronize();
        await second.local.update("one", space("one", "Offline edit"));
        await first.local.delete("one");
        await first.sync.synchronize();
        const conflict = (await second.sync.synchronize()).conflicts[0];
        const choice = keep ? conflict.local : null;
        assert.equal((await second.sync.resolveConflict(conflict, choice)).status, "resolved");
        assert.deepEqual(second.local.getSnapshot(), choice ? [choice] : []);
        assert.deepEqual((await account.list())[0].mindspace, choice);
    }
});

test("conflict resolution rejects changes made after the dialog was opened", async () => {
    const { account, first, second, conflict } = await createEditConflict();
    await second.local.update("one", space("one", "New local edit"));
    assert.deepEqual(await second.sync.resolveConflict(conflict, conflict.account.mindspace),
        { status: "local-changed" });
    assert.equal((await account.list())[0].mindspace.name, "Account edit");
    await second.local.update("one", conflict.local);
    await first.local.update("one", space("one", "New account edit"));
    await first.sync.synchronize();
    const result = await second.sync.resolveConflict(conflict, conflict.local);
    assert.equal(result.status, "account-changed");
    assert.equal(result.account.mindspace.name, "New account edit");
    assert.equal(second.local.getSnapshot()[0].name, "Local edit");
    assert.equal((await readState(second.local)).syncConflicts[0].local.name, "Local edit");
});

test("retains a newer local edit and the conflict if it changes during resolution", async () => {
    const { account, second, conflict } = await createEditConflict();
    account.afterWrite = async () => {
        account.afterWrite = null;
        await second.local.update("one", space("one", "Edited during request"));
    };
    const result = await second.sync.resolveConflict(conflict, conflict.account.mindspace);
    assert.equal(result.status, "local-changed");
    assert.equal(second.local.getSnapshot()[0].name, "Edited during request");
    assert.equal((await readState(second.local)).syncConflicts[0].local.name, "Local edit");
    assert.equal((await account.list())[0].mindspace.name, "Account edit");
});

test("keeps the conflict after a confirmed resolution cannot be saved locally", async () => {
    const { account, second, conflict } = await createEditConflict();
    account.afterWrite = () => second.storage.failWrites(true);
    await assert.rejects(second.sync.resolveConflict(conflict, conflict.local), /Storage unavailable/);
    second.storage.failWrites(false);
    account.afterWrite = null;
    assert.equal((await readState(second.local)).syncConflicts[0].local.name, "Local edit");
    assert.equal((await second.sync.resolveConflict(conflict, conflict.local)).status, "account-changed");
});

test("revisits changed versions while retaining the original conflict until confirmation", async () => {
    const { account, first, second, conflict } = await createEditConflict();
    await second.local.update("one", space("one", "New local edit"));
    await first.local.update("one", space("one", "New account edit"));
    await first.sync.synchronize();
    const versions = await second.sync.inspectConflict(conflict);
    assert.equal(versions.status, "available");
    assert.equal(versions.saved.local.name, "Local edit");
    assert.equal(versions.saved.account.mindspace.name, "Account edit");
    assert.equal(versions.local.name, "New local edit");
    assert.equal(versions.account.mindspace.name, "New account edit");
    assert.equal((await readState(second.local)).syncConflicts[0].local.name, "Local edit");

    const merged = space("one", "Reviewed and merged");
    assert.equal((await second.sync.resolveConflict(conflict, merged, versions)).status, "resolved");
    assert.equal((await account.list())[0].mindspace.name, "Reviewed and merged");
    assert.equal(second.local.getSnapshot()[0].name, "Reviewed and merged");
    assert.equal((await readState(second.local)).syncConflicts, undefined);
});

test("reviewed versions are checked again before saving a resolution", async () => {
    const { account, first, second, conflict } = await createEditConflict();
    const versions = await second.sync.inspectConflict(conflict);
    await first.local.update("one", space("one", "Changed again"));
    await first.sync.synchronize();
    const result = await second.sync.resolveConflict(conflict, space("one", "Merged"), versions);
    assert.equal(result.status, "account-changed");
    assert.equal(result.account.mindspace.name, "Changed again");
    assert.equal((await readState(second.local)).syncConflicts[0].local.name, "Local edit");
    assert.equal((await account.list())[0].mindspace.name, "Changed again");
});

test("defers remote updates to an open editor without blocking local uploads", async () => {
    const account = createAccount();
    const first = await createDevice(account);
    const second = await createDevice(account);
    await first.local.create(space("one"));
    await first.sync.synchronize();
    await second.sync.synchronize();
    const sync = createMindspaceSync({
        localRepository: second.local,
        accountRepository: account,
        shouldDeferPull: (id) => id === "one"
    });
    await first.local.update("one", space("one", "Remote"));
    await first.sync.synchronize();
    assert.deepEqual(await sync.synchronize(), { conflicts: [], retryIds: [], deferredIds: ["one"] });
    assert.equal(second.local.getSnapshot()[0].name, "Original");
    await second.local.update("one", space("one", "Unsaved editor text"));
    const result = await sync.synchronize();
    assert.equal(result.conflicts[0].local.name, "Unsaved editor text");
    assert.equal(result.conflicts[0].account.mindspace.name, "Remote");
});

test("defers a pull while another tab holds the editor lock and resumes after it closes", async () => {
    const account = createAccount();
    const originalLocks = createLocks();
    const held = new Set();
    const locks = {
        request(name, options, callback) {
            if (!name.startsWith("mindspace-editor:")) {
                return originalLocks.request(name, options, callback);
            }
            if (options.ifAvailable && held.has(name)) return Promise.resolve(callback(null));
            if (held.has(name)) throw new Error("Unexpected lock contention in test.");
            held.add(name);
            return Promise.resolve().then(() => callback({ name })).finally(() => held.delete(name));
        }
    };
    const storage = createStorage();
    const remote = await createDevice(account);
    const firstTab = await createDevice(account, locks, storage);
    await remote.local.create(space("one"));
    await remote.sync.synchronize();
    await firstTab.sync.synchronize();
    const secondTab = await createDevice(account, locks, storage);

    const editor = await acquireMindspaceEditorAccess(secondTab.local, "one");
    assert.equal(editor.mindspace.name, "Original");
    await remote.local.update("one", space("one", "Remote update"));
    await remote.sync.synchronize();
    assert.deepEqual(await firstTab.sync.synchronize(), { conflicts: [], retryIds: [], deferredIds: ["one"] });
    assert.equal((await readState(firstTab.local)).mindspaces[0].name, "Original");
    editor.release();
    await setImmediate();
    assert.deepEqual(await firstTab.sync.synchronize(), { conflicts: [], retryIds: [] });
    assert.equal((await readState(firstTab.local)).mindspaces[0].name, "Remote update");
});

test("stops local sync writes when the account session changes during a cloud request", async () => {
    const account = createAccount();
    const device = await createDevice(account);
    let active = true;
    const sync = createMindspaceSync({
        localRepository: device.local,
        accountRepository: account,
        assertActive: () => { if (!active) throw new Error("Session changed."); }
    });
    await device.local.create(space("one"));
    account.afterWrite = () => { active = false; };
    await assert.rejects(sync.synchronize(), /Session changed/);
    assert.deepEqual((await readState(device.local)).syncPending, ["one"]);
    assert.equal(device.local.getSnapshot()[0].name, "Original");
});
