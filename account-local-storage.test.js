import assert from "node:assert/strict";
import test from "node:test";
import { createAccountLocalStorage } from "./account-local-storage.js";

test("isolates account data without modifying old unscoped data", () => {
    const values = new Map([["mindspaces", "old test data"]]);
    const storage = {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key)
    };
    const first = createAccountLocalStorage(storage, "account:one");
    const second = createAccountLocalStorage(storage, "account");
    first.setItem("mindspaces", "first");
    first.setItem("mindspacePrivateVault", "vault");
    second.setItem("mindspaces", "second");
    assert.equal(first.getItem("mindspaces"), "first");
    assert.equal(second.getItem("mindspaces"), "second");
    assert.equal(second.getItem("mindspacePrivateVault"), null);
    first.removeItem("mindspaces");
    assert.equal(second.getItem("mindspaces"), "second");
    assert.equal(storage.getItem("mindspaces"), "old test data");
    assert.throws(() => createAccountLocalStorage(storage, ""), TypeError);
});
