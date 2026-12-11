import assert from "node:assert/strict";
import test from "node:test";
import { createLocalMindspaceRepository } from "./mindspace-repository.js";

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
