import { copyPublicMindspace } from "./mindspace-public.js";

function copyRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        Object.keys(record).some((key) => !["id", "revision", "mindspace"].includes(key)) ||
        typeof record.id !== "string" || !record.id || record.id.includes("/") ||
        typeof record.revision !== "string" || !record.revision ||
        !Object.prototype.hasOwnProperty.call(record, "mindspace")) {
        throw new TypeError("Invalid account sync record.");
    }
    const mindspace = record.mindspace === null ? null : copyPublicMindspace(record.mindspace);
    if (mindspace && mindspace.id !== record.id) throw new TypeError("Mismatched account MindSpace ID.");
    return { id: record.id, revision: record.revision, mindspace };
}

function copyLocalMindspace(mindspace) {
    if (mindspace === null) return null;
    return copyPublicMindspace(mindspace.private === undefined ? { ...mindspace, private: false } : mindspace);
}

function sameMindspace(left, right) {
    return JSON.stringify(left === null ? null : copyPublicMindspace(left)) ===
        JSON.stringify(right === null ? null : copyPublicMindspace(right));
}

function sameBase(left, right) {
    return left === null ? right === null :
        right !== null && left.revision === right.revision && sameMindspace(left.mindspace, right.mindspace);
}

function setBase(state, record) {
    const syncBase = (state.syncBase || []).filter((entry) => entry.id !== record.id);
    syncBase.push(record);
    return { ...state, syncBase };
}

function clearPending(state, id) {
    const pending = (state.syncPending || []).filter((item) => item !== id);
    const rest = { ...state };
    delete rest.syncPending;
    return pending.length ? { ...rest, syncPending: pending } : rest;
}

function setLocal(state, id, mindspace) {
    const index = state.mindspaces.findIndex((entry) => entry.id === id);
    const mindspaces = [...state.mindspaces];
    if (mindspace === null) {
        if (index !== -1) mindspaces.splice(index, 1);
    } else if (index === -1) {
        mindspaces.push(mindspace);
    } else {
        mindspaces[index] = mindspace;
    }
    return { ...state, mindspaces };
}

function decide(state, id, account) {
    const savedConflict = (state.syncConflicts || []).find((entry) => entry.id === id);
    if (savedConflict) return { action: "conflict", ...savedConflict };
    const local = state.mindspaces.find((entry) => entry.id === id) || null;
    const base = (state.syncBase || []).find((entry) => entry.id === id) || null;
    const pending = (state.syncPending || []).includes(id);

    if (local && local.private === true) {
        return base || account
            ? { action: "conflict", id, type: "private", base, local, account }
            : { action: "skip" };
    }
    const publicLocal = copyLocalMindspace(local);
    if (base && !account) return { action: "conflict", id, type: "account-missing", base, local, account };
    if (base && account && base.revision === account.revision &&
        !sameMindspace(base.mindspace, account.mindspace)) {
        throw new Error("An account revision has inconsistent MindSpace content.");
    }
    if (!account) return publicLocal === null
        ? { action: pending ? "clear-pending" : "skip" }
        : { action: "push", base, local: publicLocal };
    if (sameMindspace(publicLocal, account.mindspace)) {
        return sameBase(base, account) && !pending ? { action: "skip" } : { action: "adopt", account };
    }
    if (pending && !sameBase(base, account)) return {
        action: "conflict", id, type: publicLocal === null || account.mindspace === null ? "deletion" : "edit",
        base, local: publicLocal, account
    };
    if (!base) {
        return publicLocal === null
            ? { action: "pull", account }
            : { action: "conflict", id, type: account.mindspace === null ? "deletion" : "edit",
                base, local: publicLocal, account };
    }
    if (sameMindspace(publicLocal, base.mindspace)) return { action: "pull", account };
    if (base.revision === account.revision) return { action: "push", base, local: publicLocal };
    return {
        action: "conflict",
        id,
        type: publicLocal === null || account.mindspace === null ? "deletion" : "edit",
        base,
        local: publicLocal,
        account
    };
}

export function createMindspaceSync({
    localRepository,
    accountRepository,
    assertActive = () => {},
    shouldDeferPull = () => false
}) {
    if (!localRepository || typeof localRepository.withExclusiveAccess !== "function" ||
        typeof localRepository.withExclusiveSync !== "function" ||
        typeof localRepository.tryExclusiveEditorAccess !== "function" ||
        !accountRepository || typeof accountRepository.list !== "function" ||
        typeof accountRepository.compareAndSet !== "function" ||
        typeof assertActive !== "function" || typeof shouldDeferPull !== "function") {
        throw new TypeError("Local and versioned account repositories are required.");
    }

    async function synchronize() {
        assertActive();
        const records = await accountRepository.list();
        assertActive();
        if (!Array.isArray(records)) throw new TypeError("Account sync records must be an array.");
        const accounts = new Map();
        for (const raw of records) {
            const record = copyRecord(raw);
            if (accounts.has(record.id)) throw new Error("Duplicate account MindSpace ID.");
            accounts.set(record.id, record);
        }

        const ids = await localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            return [...new Set([
                ...state.mindspaces.map((item) => item.id),
                ...(state.syncBase || []).map((item) => item.id),
                ...(state.syncPending || []),
                ...(state.syncConflicts || []).map((item) => item.id),
                ...accounts.keys()
            ])];
        });

        const conflicts = [];
        const retryIds = [];
        const deferredIds = [];
        for (const id of ids) {
            let finished = false;
            for (let attempt = 0; attempt < 3 && !finished; attempt += 1) {
                const account = accounts.get(id) || null;
                const plan = await localRepository.withExclusiveAccess(
                    async ({ readSyncState, replaceSyncStateIfUnchanged }) => {
                        assertActive();
                        const state = readSyncState();
                        const decision = decide(state, id, account);
                        if (decision.action === "pull") {
                            if (shouldDeferPull(id)) return { action: "deferred" };
                            const guarded = await localRepository.tryExclusiveEditorAccess(id, () => {
                                assertActive();
                                if (shouldDeferPull(id)) return false;
                                const next = setLocal(state, id, account.mindspace);
                                replaceSyncStateIfUnchanged(state, clearPending(setBase(next, account), id));
                                return true;
                            });
                            if (!guarded.acquired || !guarded.value) return { action: "deferred" };
                        } else if (decision.action === "adopt") {
                            replaceSyncStateIfUnchanged(state, clearPending(setBase(state, account), id));
                        } else if (decision.action === "clear-pending") {
                            replaceSyncStateIfUnchanged(state, clearPending(state, id));
                        } else if (decision.action === "conflict" &&
                            ["edit", "deletion"].includes(decision.type) &&
                            !(state.syncConflicts || []).some((entry) => entry.id === id)) {
                            const { id: conflictId, type, base, local, account: conflictAccount } = decision;
                            replaceSyncStateIfUnchanged(state, {
                                ...state,
                                syncBase: state.syncBase || [],
                                syncConflicts: [...(state.syncConflicts || []), {
                                    id: conflictId, type, base, local, account: conflictAccount
                                }]
                            });
                        } else if (decision.action === "push" && !(state.syncPending || []).includes(id)) {
                            replaceSyncStateIfUnchanged(state, {
                                ...state,
                                syncBase: state.syncBase || [],
                                syncPending: [...(state.syncPending || []), id]
                            });
                        }
                        return decision;
                    }
                );
                if (plan.action === "conflict") {
                    conflicts.push(plan);
                    finished = true;
                } else if (plan.action === "deferred") {
                    deferredIds.push(id);
                    finished = true;
                } else if (plan.action !== "push") {
                    finished = true;
                } else {
                    assertActive();
                    const result = await accountRepository.compareAndSet(
                        id, plan.base ? plan.base.revision : null, plan.local
                    );
                    if (!result || !["saved", "account-changed"].includes(result.status)) {
                        throw new Error("The account repository returned an invalid sync result.");
                    }
                    const returned = result.account === null ? null : copyRecord(result.account);
                    if (returned && returned.id !== id) throw new Error("Mismatched sync result ID.");
                    if (result.status === "account-changed") {
                        if (returned) accounts.set(id, returned);
                        else accounts.delete(id);
                        continue;
                    }
                    if (!returned || !sameMindspace(returned.mindspace, plan.local) ||
                        (plan.base && returned.revision === plan.base.revision)) {
                        throw new Error("The account repository did not confirm the requested MindSpace.");
                    }
                    const recorded = await localRepository.withExclusiveAccess(
                        ({ readSyncState, replaceSyncStateIfUnchanged }) => {
                            assertActive();
                            const state = readSyncState();
                            const currentBase = (state.syncBase || []).find((entry) => entry.id === id) || null;
                            if (!sameBase(currentBase, plan.base)) return false;
                            replaceSyncStateIfUnchanged(state, clearPending(setBase(state, returned), id));
                            return true;
                        }
                    );
                    if (recorded) {
                        finished = true;
                    } else {
                        accounts.set(id, returned);
                    }
                }
            }
            if (!finished) retryIds.push(id);
        }
        return deferredIds.length ? { conflicts, retryIds, deferredIds } : { conflicts, retryIds };
    }

    function savedConflictMatches(saved, conflict) {
        return saved && JSON.stringify(saved) === JSON.stringify({
            id: conflict.id, type: conflict.type, base: conflict.base,
            local: conflict.local, account: conflict.account
        });
    }

    async function inspectConflict(conflict) {
        if (!conflict || typeof conflict.id !== "string" ||
            typeof accountRepository.get !== "function") {
            throw new TypeError("A saved conflict and an account read operation are required.");
        }
        assertActive();
        const account = await accountRepository.get(conflict.id);
        assertActive();
        const currentAccount = account === null ? null : copyRecord(account);
        if (currentAccount && currentAccount.id !== conflict.id) {
            throw new Error("Mismatched account MindSpace ID.");
        }
        return localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.syncConflicts || []).find((item) => item.id === conflict.id);
            if (!savedConflictMatches(saved, conflict)) return { status: "conflict-changed" };
            const current = state.mindspaces.find((item) => item.id === conflict.id) || null;
            if (current && current.private === true) return { status: "local-private" };
            return {
                status: "available",
                saved,
                local: copyLocalMindspace(current),
                account: currentAccount
            };
        });
    }

    async function resolveConflict(conflict, resolution, versions = null) {
        assertActive();
        if (!conflict || !["edit", "deletion"].includes(conflict.type) ||
            typeof conflict.id !== "string" || !conflict.id ||
            !conflict.account || conflict.account.id !== conflict.id) {
            throw new TypeError("A saved MindSpace conflict is required.");
        }
        if (versions !== null && (!versions || versions.status !== "available" ||
            !savedConflictMatches(versions.saved, conflict) || !versions.account)) {
            throw new TypeError("The reviewed versions must include the saved conflict and account record.");
        }
        const account = copyRecord(versions === null ? conflict.account : versions.account);
        if (account.id !== conflict.id) throw new TypeError("The account version must keep the MindSpace ID.");
        const expectedLocal = versions === null ? conflict.local : copyLocalMindspace(versions.local);
        if (expectedLocal && expectedLocal.id !== conflict.id) {
            throw new TypeError("The local version must keep the MindSpace ID.");
        }
        const next = resolution === null ? null : copyPublicMindspace(resolution);
        if (next && next.id !== conflict.id) throw new TypeError("The resolution must keep the MindSpace ID.");

        const checkLocal = async () => localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.syncConflicts || []).find((item) => item.id === conflict.id);
            if (!savedConflictMatches(saved, conflict)) {
                return { status: "conflict-changed" };
            }
            const current = state.mindspaces.find((item) => item.id === conflict.id) || null;
            if (current && current.private === true) return { status: "local-changed" };
            if (!sameMindspace(copyLocalMindspace(current), expectedLocal)) return { status: "local-changed" };
            return { status: "unchanged" };
        });

        const initial = await checkLocal();
        if (initial.status !== "unchanged") return initial;

        assertActive();
        const result = await accountRepository.compareAndSet(conflict.id, account.revision, next);
        assertActive();
        if (!result || !["saved", "account-changed"].includes(result.status)) {
            throw new Error("The account repository returned an invalid sync result.");
        }
        const returned = result.account === null ? null : copyRecord(result.account);
        if (returned && returned.id !== conflict.id) throw new Error("Mismatched sync result ID.");
        if (result.status === "account-changed") return { status: "account-changed", account: returned };
        if (!returned || returned.revision === account.revision || !sameMindspace(returned.mindspace, next)) {
            throw new Error("The account repository did not confirm the requested resolution.");
        }

        return localRepository.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.syncConflicts || []).find((item) => item.id === conflict.id);
            const current = state.mindspaces.find((item) => item.id === conflict.id) || null;
            if (!savedConflictMatches(saved, conflict)) return { status: "conflict-changed" };
            if ((current && current.private === true) ||
                !sameMindspace(copyLocalMindspace(current), expectedLocal)) {
                return { status: "local-changed" };
            }
            const updated = clearPending(setBase(setLocal(state, conflict.id, next), returned), conflict.id);
            const conflicts = (updated.syncConflicts || []).filter((item) => item.id !== conflict.id);
            if (conflicts.length) updated.syncConflicts = conflicts;
            else delete updated.syncConflicts;
            replaceSyncStateIfUnchanged(state, updated);
            return { status: "resolved", account: returned };
        });
    }

    return {
        synchronize: () => localRepository.withExclusiveSync(synchronize),
        inspectConflict: (conflict) => localRepository.withExclusiveSync(() => inspectConflict(conflict)),
        resolveConflict: (conflict, resolution, versions = null) =>
            localRepository.withExclusiveSync(async () => {
                assertActive();
                if (!conflict || typeof conflict.id !== "string" || !conflict.id || conflict.id.includes("/")) {
                    throw new TypeError("A saved MindSpace conflict is required.");
                }
                if (shouldDeferPull(conflict.id)) return { status: "editor-open" };
                const guarded = await localRepository.tryExclusiveEditorAccess(conflict.id, () => {
                    assertActive();
                    if (shouldDeferPull(conflict.id)) return { status: "editor-open" };
                    return resolveConflict(conflict, resolution, versions);
                });
                return guarded.acquired ? guarded.value : { status: "editor-open" };
            })
    };
}
