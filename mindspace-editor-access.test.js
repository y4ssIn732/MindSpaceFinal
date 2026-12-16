import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { acquireMindspaceEditorAccess } from "./mindspace-editor-access.js";

test("reads only after the editor lock is granted and holds it until release", async () => {
    let grant;
    let lockFinished = false;
    let reads = 0;
    const repository = {
        async withEditorAccess(_id, callback) {
            await new Promise((resolve) => { grant = resolve; });
            await callback();
            lockFinished = true;
        },
        async refreshSnapshot({ preserveId }) {
            assert.equal(preserveId, "previous");
            reads += 1;
            return [{ id: "one", content: "Latest" }];
        }
    };
    const pending = acquireMindspaceEditorAccess(repository, "one", { preserveId: "previous" });
    assert.equal(reads, 0);
    grant();
    const access = await pending;
    assert.equal(access.mindspace.content, "Latest");
    assert.equal(lockFinished, false);
    await access.release();
    assert.equal(lockFinished, true);
});

test("propagates a failed read without keeping the lock", async () => {
    let lockFinished = false;
    const repository = {
        async withEditorAccess(_id, callback) {
            try {
                await callback();
            } finally {
                lockFinished = true;
            }
        },
        async refreshSnapshot() { throw new Error("Storage unavailable."); }
    };
    await assert.rejects(acquireMindspaceEditorAccess(repository, "one"), /Storage unavailable/);
    await setImmediate();
    assert.equal(lockFinished, true);
});

test("supports local-only editing without Web Locks", async () => {
    const repository = {
        async refreshSnapshot() { return [{ id: "one" }]; }
    };
    const access = await acquireMindspaceEditorAccess(repository, "one", { useLocks: false });
    assert.deepEqual(access.mindspace, { id: "one" });
    access.release();
});
