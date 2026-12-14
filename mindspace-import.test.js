import assert from "node:assert/strict";
import test from "node:test";
import { AccountSessionChangedError, importLocalMindspaces } from "./mindspace-import.js";
import { createLocalMindspaceRepository, LocalMindspacesChangedError } from "./mindspace-repository.js";

function createStorage(initial) {
    let value = JSON.stringify(initial);
    let failWrites = false;
    return {
        getItem: () => value,
        setItem: (key, next) => {
            if (failWrites) throw new Error("Storage is unavailable.");
            value = next;
        },
        failWrites: () => { failWrites = true; }
    };
}

function createLocks() {
    let pending = Promise.resolve();
    return {
        request(name, options, callback) {
            const result = pending.then(callback);
            pending = result.catch(() => {});
            return result;
        }
    };
}

function createAccount(initial = []) {
    const records = new Map(initial.map((record) => [record.id, structuredClone(record)]));
    let calls = 0;
    return {
        records,
        get calls() { return calls; },
        async initialize() {},
        async importPublicMindspaces(candidates) {
            calls += 1;
            const result = { imported: [], unchanged: [], conflicts: [] };
            for (const local of candidates) {
                const account = records.get(local.id);
                if (!account) {
                    records.set(local.id, structuredClone(local));
                    result.imported.push(local);
                } else if (JSON.stringify(account) === JSON.stringify(local)) {
                    result.unchanged.push(account);
                } else {
                    result.conflicts.push({ local, account: structuredClone(account) });
                }
            }
            return result;
        },
        async resolvePublicMindspaceConflict(expected, resolution) {
            const current = records.get(expected.id);
            if (!current) return { status: "account-missing" };
            if (JSON.stringify(current) !== JSON.stringify(expected)) {
                return { status: "account-changed", account: structuredClone(current) };
            }
            records.set(expected.id, structuredClone(resolution));
            return { status: "resolved", mindspace: structuredClone(resolution) };
        }
    };
}

function record(id, content) {
    return { id, name: id, favorite: false, private: false, content };
}

async function setup(local, account = []) {
    const storage = createStorage(local);
    const locks = createLocks();
    const localRepository = createLocalMindspaceRepository(storage, { locks });
    const otherTab = createLocalMindspaceRepository(storage, { locks });
    await Promise.all([localRepository.initialize(), otherTab.initialize()]);
    return { storage, localRepository, otherTab, accountRepository: createAccount(account) };
}

function runImport(options, overrides = {}) {
    return importLocalMindspaces({
        ...options,
        isCurrentAccount: () => true,
        confirmImport: async () => true,
        resolveConflict: async ({ local }) => local,
        ...overrides
    });
}

test("requires confirmation and never sends private records", async () => {
    const privateRecord = { id: "private", name: "Private", favorite: false, private: true, privateContent: { ciphertext: "secret" } };
    const local = record("new", "local");
    const state = await setup([privateRecord, local]);
    assert.deepEqual(await runImport(state, { confirmImport: async () => false }), {
        status: "cancelled", imported: 0, unchanged: 0, resolved: 0
    });
    assert.equal(state.accountRepository.calls, 0);

    assert.deepEqual(await runImport(state), { status: "completed", imported: 1, unchanged: 0, resolved: 0 });
    assert.deepEqual([...state.accountRepository.records.values()], [local]);
    assert.deepEqual(await state.localRepository.list(), [privateRecord, local]);
});

test("copies new entries and commits a confirmed merge to both repositories", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const localOnly = record("new", "new");
    const privateRecord = { id: "private", name: "Private", favorite: false, private: true };
    const state = await setup([local, localOnly, privateRecord], [account]);
    const merged = { ...local, name: "Merged", content: "local and account" };
    const result = await runImport(state, { resolveConflict: async () => merged });
    assert.deepEqual(result, { status: "completed", imported: 1, unchanged: 0, resolved: 1 });
    assert.deepEqual(await state.localRepository.list(), [merged, localOnly, privateRecord]);
    assert.deepEqual(state.accountRepository.records.get("conflict"), merged);
    assert.deepEqual(state.accountRepository.records.get("new"), localOnly);
});

test("does not import if local data changes while confirmation is open", async () => {
    const original = record("one", "original");
    const newer = record("one", "newer");
    const state = await setup([original]);
    await assert.rejects(runImport(state, {
        confirmImport: async () => { await state.otherTab.update("one", newer); return true; }
    }), LocalMindspacesChangedError);
    assert.equal(state.accountRepository.calls, 0);
    assert.deepEqual(await state.otherTab.get("one"), newer);
});

test("does not copy a MindSpace made private while confirmation is open", async () => {
    const original = record("one", "local");
    const state = await setup([original]);
    const privateRecord = { id: "one", name: "one", favorite: false, private: true, privateContent: { ciphertext: "secret" } };
    await assert.rejects(runImport(state, {
        confirmImport: async () => { await state.otherTab.update("one", privateRecord); return true; }
    }), LocalMindspacesChangedError);
    assert.equal(state.accountRepository.calls, 0);
    assert.deepEqual(await state.otherTab.get("one"), privateRecord);
});

test("does not overwrite a local edit made while a conflict is being reviewed", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const newer = record("conflict", "newer");
    const state = await setup([local], [account]);
    await assert.rejects(runImport(state, {
        resolveConflict: async () => { await state.otherTab.update("conflict", newer); return local; }
    }), LocalMindspacesChangedError);
    assert.deepEqual(await state.otherTab.get("conflict"), newer);
    assert.deepEqual(state.accountRepository.records.get("conflict"), account);
});

for (const status of ["account-changed", "account-missing"]) {
    test(`retains the local version when the account version is ${status}`, async () => {
        const local = record("conflict", "local");
        const account = record("conflict", "account");
        const state = await setup([local], [account]);
        const result = await runImport(state, {
            resolveConflict: async () => {
                if (status === "account-missing") state.accountRepository.records.delete("conflict");
                else state.accountRepository.records.set("conflict", record("conflict", "newer account"));
                return local;
            }
        });
        assert.equal(result.status, status);
        assert.deepEqual(await state.localRepository.get("conflict"), local);
        assert.notDeepEqual(state.accountRepository.records.get("conflict"), local);
    });
}

test("reports partial progress when conflict resolution is cancelled", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const state = await setup([local, record("new", "new")], [account]);
    const result = await runImport(state, { resolveConflict: async () => null });
    assert.deepEqual(result, { status: "conflicts-cancelled", imported: 1, unchanged: 0, resolved: 0 });
    assert.deepEqual(await state.localRepository.get("conflict"), local);
    assert.deepEqual(state.accountRepository.records.get("conflict"), account);
});

test("stops when the signed-in account changes before copying", async () => {
    const state = await setup([record("one", "local")]);
    let signedIn = true;
    await assert.rejects(runImport(state, {
        isCurrentAccount: () => signedIn,
        confirmImport: async () => { signedIn = false; return true; }
    }), AccountSessionChangedError);
    assert.equal(state.accountRepository.calls, 0);
});

test("does not update the local version if the session changes during account resolution", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const state = await setup([local], [account]);
    let signedIn = true;
    const resolveAccount = state.accountRepository.resolvePublicMindspaceConflict;
    state.accountRepository.resolvePublicMindspaceConflict = async (...args) => {
        const result = await resolveAccount(...args);
        signedIn = false;
        return result;
    };
    await assert.rejects(runImport(state, {
        isCurrentAccount: () => signedIn,
        resolveConflict: async () => account
    }), AccountSessionChangedError);
    assert.deepEqual(await state.localRepository.get("conflict"), local);
});

test("does not overwrite a newer local snapshot from another tab", async () => {
    const original = record("one", "original");
    const state = await setup([original]);
    const stale = state.localRepository.getSnapshot();
    const newer = record("one", "newer");
    await state.otherTab.update("one", newer);
    await assert.rejects(
        state.localRepository.replaceAll([record("one", "stale edit")], { expectedMindspaces: stale }),
        LocalMindspacesChangedError
    );
    assert.deepEqual(await state.otherTab.get("one"), newer);
});

test("serializes a concurrent local save and rejects its outdated snapshot", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const state = await setup([local], [account]);
    let unblock;
    let notifyStarted;
    const started = new Promise((resolve) => { notifyStarted = resolve; });
    const wait = new Promise((resolve) => { unblock = resolve; });
    const resolveAccount = state.accountRepository.resolvePublicMindspaceConflict;
    state.accountRepository.resolvePublicMindspaceConflict = async (...args) => {
        notifyStarted();
        await wait;
        return resolveAccount(...args);
    };

    const copying = runImport(state, { resolveConflict: async () => account });
    await started;
    const staleSave = state.otherTab.update("conflict", record("conflict", "new local edit"));
    unblock();
    assert.equal((await copying).status, "completed");
    await assert.rejects(staleSave, LocalMindspacesChangedError);
    assert.deepEqual(await state.localRepository.get("conflict"), account);
    assert.deepEqual(state.accountRepository.records.get("conflict"), account);
});

test("retains a concurrent non-cooperating local write after account resolution", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const state = await setup([local], [account]);
    const resolveAccount = state.accountRepository.resolvePublicMindspaceConflict;
    state.accountRepository.resolvePublicMindspaceConflict = async (...args) => {
        const result = await resolveAccount(...args);
        state.storage.setItem("mindspaces", JSON.stringify([record("conflict", "new local edit")]));
        return result;
    };
    await assert.rejects(runImport(state, { resolveConflict: async () => account }), LocalMindspacesChangedError);
    assert.deepEqual(JSON.parse(state.storage.getItem("mindspaces")), [record("conflict", "new local edit")]);
    assert.deepEqual(state.accountRepository.records.get("conflict"), account);
});

test("does not overwrite local data when storage fails after account resolution", async () => {
    const local = record("conflict", "local");
    const account = record("conflict", "account");
    const state = await setup([local], [account]);
    await assert.rejects(runImport(state, {
        resolveConflict: async () => { state.storage.failWrites(); return account; }
    }), /Storage is unavailable/);
    assert.deepEqual(await state.localRepository.get("conflict"), local);
    assert.deepEqual(state.accountRepository.records.get("conflict"), account);
});

test("requires Web Locks before offering an import", async () => {
    const repository = createLocalMindspaceRepository(createStorage([record("one", "local")]));
    await repository.initialize();
    const accountRepository = createAccount();
    await assert.rejects(runImport({ localRepository: repository, accountRepository }), /Web Locks/);
    assert.equal(accountRepository.calls, 0);
});
