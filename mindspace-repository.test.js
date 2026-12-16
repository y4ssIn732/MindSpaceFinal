import assert from "node:assert/strict";
import test from "node:test";
import {
    createLocalMindspaceRepository,
    LocalMindspacesChangedError,
    SyncedMindspacePrivacyError
} from "./mindspace-repository.js";

function createMemoryStorage(initialValue = null) {
    const values = new Map();
    if (initialValue !== null) values.set("mindspaces", initialValue);
    let failWrites = false;

    return {
        getItem(key) {
            return values.has(key) ? values.get(key) : null;
        },
        setItem(key, value) {
            if (failWrites) throw new Error("Storage is unavailable.");
            values.set(key, value);
        },
        setFailWrites(value) {
            failWrites = value;
        }
    };
}

function createMindspace(id, name = "Test") {
    return { id, name, favorite: false, private: false };
}

test("requires initialization before repository access", async () => {
    const repository = createLocalMindspaceRepository(createMemoryStorage());

    assert.throws(() => repository.getSnapshot(), /not been initialized/);
    await assert.rejects(repository.list(), /not been initialized/);
});

test("initializes and supports asynchronous MindSpace CRUD", async () => {
    const storage = createMemoryStorage();
    const repository = createLocalMindspaceRepository(storage);
    assert.deepEqual(await repository.initialize(), []);

    assert.deepEqual(await repository.create(createMindspace("one")), createMindspace("one"));
    assert.deepEqual(await repository.get("one"), createMindspace("one"));
    assert.deepEqual(await repository.list(), [createMindspace("one")]);

    const returnedMindspace = await repository.get("one");
    returnedMindspace.name = "Changed outside the repository";
    assert.equal((await repository.get("one")).name, "Test");

    assert.deepEqual(
        await repository.update("one", createMindspace("one", "Updated")),
        createMindspace("one", "Updated")
    );
    assert.equal((await repository.get("one")).name, "Updated");

    await repository.delete("one");
    assert.deepEqual(await repository.list(), []);
    assert.deepEqual(JSON.parse(storage.getItem("mindspaces")), []);
});

test("rejects duplicate IDs and updates or deletes for missing records", async () => {
    const repository = createLocalMindspaceRepository(createMemoryStorage());
    await repository.initialize();
    await repository.create(createMindspace("one"));

    await assert.rejects(repository.create(createMindspace("one")), /already exists/);
    await assert.rejects(repository.update("missing", createMindspace("missing")), /does not exist/);
    await assert.rejects(repository.update("one", createMindspace("different")), /keep its existing ID/);
    await assert.rejects(repository.delete("missing"), /does not exist/);
    assert.deepEqual(await repository.list(), [createMindspace("one")]);
});

test("rejects malformed stored JSON without initializing the repository", async () => {
    const repository = createLocalMindspaceRepository(createMemoryStorage("{"));

    await assert.rejects(repository.initialize(), SyntaxError);
    assert.throws(() => repository.getSnapshot(), /not been initialized/);
});

test("does not update its in-memory snapshot when persistence fails", async () => {
    const storage = createMemoryStorage();
    const repository = createLocalMindspaceRepository(storage);
    await repository.initialize();
    storage.setFailWrites(true);

    await assert.rejects(repository.create(createMindspace("one")), /Storage is unavailable/);
    assert.deepEqual(await repository.list(), []);
});

test("replaces the full collection and rejects duplicate IDs", async () => {
    const storage = createMemoryStorage();
    const repository = createLocalMindspaceRepository(storage);
    await repository.initialize();
    const mindspaces = [createMindspace("one"), createMindspace("two")];

    await repository.replaceAll(mindspaces);
    assert.deepEqual(await repository.list(), mindspaces);
    await assert.rejects(
        repository.replaceAll([createMindspace("same"), createMindspace("same")]),
        /IDs must be unique/
    );
    assert.deepEqual(await repository.list(), mindspaces);
});

test("rejects a stale snapshot rather than overwriting another tab's changes", async () => {
    const storage = createMemoryStorage();
    const first = createLocalMindspaceRepository(storage);
    const second = createLocalMindspaceRepository(storage);
    await Promise.all([first.initialize(), second.initialize()]);
    await first.create(createMindspace("one"));
    await assert.rejects(second.create(createMindspace("two")), LocalMindspacesChangedError);
    assert.deepEqual(JSON.parse(storage.getItem("mindspaces")), [createMindspace("one")]);
});

test("exclusive access fails without Web Locks", async () => {
    const repository = createLocalMindspaceRepository(createMemoryStorage());
    await repository.initialize();
    await assert.rejects(repository.withExclusiveAccess(() => {}), /Web Locks/);
    await assert.rejects(repository.withExclusiveSync(() => {}), /Web Locks/);
    await assert.rejects(repository.withEditorAccess("one", () => {}), /Web Locks/);
    await assert.rejects(repository.tryExclusiveEditorAccess("one", () => {}), /Web Locks/);
});

test("refreshes other records without replacing the snapshot of an outdated open editor", async () => {
    const storage = createMemoryStorage();
    const first = createLocalMindspaceRepository(storage);
    await first.initialize();
    await first.replaceAll([createMindspace("one"), createMindspace("two")]);
    const second = createLocalMindspaceRepository(storage);
    await second.initialize();
    await second.update("two", createMindspace("two", "Newer"));
    await first.refreshSnapshot({ preserveId: "one" });
    assert.equal((await first.get("two")).name, "Newer");

    await second.update("one", createMindspace("one", "Other tab"));
    await assert.rejects(first.refreshSnapshot({ preserveId: "one" }), LocalMindspacesChangedError);
    assert.equal((await first.get("one")).name, "Test");
});

test("sync-state writes preserve an open editor's stale baseline so its next save is rejected", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const first = createLocalMindspaceRepository(storage, { locks, preserveSnapshotId: () => "one" });
    await first.initialize();
    await first.replaceAll([createMindspace("one"), createMindspace("two")]);
    const second = createLocalMindspaceRepository(storage, { locks });
    await second.initialize();
    await second.update("one", createMindspace("one", "Other tab"));

    await first.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
        const state = readSyncState();
        const updated = state.mindspaces.map((item) =>
            item.id === "two" ? createMindspace("two", "Cloud") : item);
        replaceSyncStateIfUnchanged(state, { ...state, mindspaces: updated, syncBase: [] });
    });
    assert.equal((await first.get("one")).name, "Test");
    assert.equal((await first.get("two")).name, "Cloud");
    await assert.rejects(first.update("one", createMindspace("one", "Unsaved editor")), LocalMindspacesChangedError);
    assert.equal(JSON.parse(storage.getItem("mindspaces")).mindspaces[0].name, "Other tab");
});

test("persists local MindSpaces and their public sync base together across restart", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const repository = createLocalMindspaceRepository(storage, { locks });
    const local = createMindspace("one", "Local edit");
    const base = {
        id: "one",
        revision: "revision-1",
        mindspace: createMindspace("one", "Account version")
    };
    await repository.initialize();
    await repository.create(local);

    await repository.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
        const before = readSyncState();
        assert.deepEqual(before, { mindspaces: [local], syncBase: null });
        replaceSyncStateIfUnchanged(before, { mindspaces: [local], syncBase: [base] });
    });

    const restarted = createLocalMindspaceRepository(storage, { locks });
    assert.deepEqual(await restarted.initialize(), [local]);
    await restarted.update("one", createMindspace("one", "Another edit"));
    const state = await restarted.withExclusiveAccess(({ readSyncState }) => readSyncState());
    assert.deepEqual(state, {
        mindspaces: [createMindspace("one", "Another edit")],
        syncBase: [base]
    });
});

test("sync-state updates reject stale local data and failed storage writes", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const first = createLocalMindspaceRepository(storage, { locks });
    const second = createLocalMindspaceRepository(storage, { locks });
    await Promise.all([first.initialize(), second.initialize()]);
    const stale = await first.withExclusiveAccess(({ readSyncState }) => readSyncState());
    await second.create(createMindspace("one"));

    await assert.rejects(first.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(stale, { mindspaces: [], syncBase: [] })),
    LocalMindspacesChangedError);
    const before = await second.withExclusiveAccess(({ readSyncState }) => readSyncState());
    storage.setFailWrites(true);
    await assert.rejects(second.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(before, { mindspaces: [], syncBase: [] })), /Storage is unavailable/);
    assert.deepEqual(second.getSnapshot(), [createMindspace("one")]);
    assert.deepEqual(JSON.parse(storage.getItem("mindspaces")), [createMindspace("one")]);
});

test("local edits retain a newer sync base and stale sync-state updates are rejected", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const first = createLocalMindspaceRepository(storage, { locks });
    const second = createLocalMindspaceRepository(storage, { locks });
    await Promise.all([first.initialize(), second.initialize()]);
    const oldState = await first.withExclusiveAccess(({ readSyncState }) => readSyncState());
    const base = { id: "remote", revision: "revision-1", mindspace: null };
    await second.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(readSyncState(), { mindspaces: [], syncBase: [base] }));

    await first.create(createMindspace("local"));
    const state = await first.withExclusiveAccess(({ readSyncState }) => readSyncState());
    assert.deepEqual(state, { mindspaces: [createMindspace("local")], syncBase: [base] });
    await assert.rejects(first.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(oldState, { mindspaces: [], syncBase: [] })),
    LocalMindspacesChangedError);
});

test("rejects private or malformed sync bases without changing saved data", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const repository = createLocalMindspaceRepository(storage, { locks });
    await repository.initialize();
    await repository.create(createMindspace("one"));
    const before = await repository.withExclusiveAccess(({ readSyncState }) => readSyncState());

    await assert.rejects(repository.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(before, {
            mindspaces: before.mindspaces,
            syncBase: [{
                id: "private", revision: "revision-1",
                mindspace: { ...createMindspace("private"), private: true }
            }]
        })), /only valid public/);
    await assert.rejects(repository.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(before, {
            mindspaces: before.mindspaces,
            syncBase: [{
                id: "public", revision: "revision-1",
                mindspace: { ...createMindspace("public"), privateContent: { ciphertext: "secret" } }
            }]
        })), /only valid public/);
    await assert.rejects(repository.withExclusiveAccess(({ replaceSyncStateIfUnchanged }) =>
        replaceSyncStateIfUnchanged(before, {
            mindspaces: before.mindspaces,
            syncBase: [{ id: "public", mindspace: createMindspace("public") }]
        })), /unique versioned records/);
    assert.deepEqual(JSON.parse(storage.getItem("mindspaces")), before.mindspaces);

    storage.setItem("mindspaces", JSON.stringify({ version: 2, mindspaces: [], syncBase: [] }));
    await assert.rejects(createLocalMindspaceRepository(storage).initialize(), /sync state is invalid/);
});

test("persists encrypted private sync baselines and rejects plaintext or privacy changes", async () => {
    const storage = createMemoryStorage();
    const locks = { request: async (_name, _options, callback) => callback() };
    const repository = createLocalMindspaceRepository(storage, { locks });
    await repository.initialize();
    const privateMindspace = {
        id: "private",
        name: "Private MindSpace",
        favorite: false,
        private: true,
        privateSyncPayload: {
            version: 1,
            iv: "A".repeat(16),
            ciphertext: "B".repeat(48)
        }
    };
    const privateBase = {
        id: privateMindspace.id,
        revision: "revision-1",
        payload: privateMindspace.privateSyncPayload
    };

    await repository.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
        const state = readSyncState();
        replaceSyncStateIfUnchanged(state, {
            mindspaces: [privateMindspace],
            syncBase: [],
            privateSyncBase: [privateBase]
        });
    });

    const restarted = createLocalMindspaceRepository(storage, { locks });
    await restarted.initialize();
    assert.deepEqual(await restarted.withExclusiveAccess(({ readSyncState }) => readSyncState()), {
        mindspaces: [privateMindspace],
        syncBase: [],
        privateSyncBase: [privateBase]
    });

    await assert.rejects(restarted.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
        const state = readSyncState();
        replaceSyncStateIfUnchanged(state, {
            ...state,
            privateSyncBase: [{
                ...privateBase,
                payload: { ...privateBase.payload, name: "must-not-be-persisted" }
            }]
        });
    }), /encrypted version records/);
    await assert.rejects(restarted.replaceAll([{
        ...privateMindspace,
        private: false,
        content: "Now public"
    }]), SyncedMindspacePrivacyError);
});
