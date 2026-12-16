import { isValidPrivateMindspaceEnvelope } from "./private-vault.js";

function copyEnvelope(envelope) {
    if (!isValidPrivateMindspaceEnvelope(envelope)) {
        throw new TypeError("Invalid encrypted private MindSpace payload.");
    }
    return {
        version: envelope.version,
        iv: envelope.iv,
        ciphertext: envelope.ciphertext
    };
}

function copyRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        Object.keys(record).sort().join(",") !== "id,payload,revision" ||
        typeof record.id !== "string" || !record.id || record.id.includes("/") ||
        typeof record.revision !== "string" || !record.revision ||
        (record.payload !== null && !isValidPrivateMindspaceEnvelope(record.payload))) {
        throw new TypeError("Invalid encrypted private account sync record.");
    }
    return {
        id: record.id,
        revision: record.revision,
        payload: record.payload === null ? null : copyEnvelope(record.payload)
    };
}

function copyLocalMindspace(mindspace) {
    if (mindspace === null) return null;
    if (!mindspace || typeof mindspace !== "object" || mindspace.private !== true) {
        throw new TypeError("A local private MindSpace is required.");
    }
    return {
        ...mindspace,
        ...(mindspace.privateSyncPayload === undefined
            ? {}
            : { privateSyncPayload: copyEnvelope(mindspace.privateSyncPayload) })
    };
}

function localPayload(mindspace) {
    return mindspace && mindspace.privateSyncPayload
        ? copyEnvelope(mindspace.privateSyncPayload)
        : null;
}

function samePayload(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}

function sameBase(left, right) {
    return left === null ? right === null :
        right !== null && left.revision === right.revision && samePayload(left.payload, right.payload);
}

function setBase(state, record) {
    const privateSyncBase = (state.privateSyncBase || []).filter((entry) => entry.id !== record.id);
    privateSyncBase.push(record);
    return { ...state, syncBase: state.syncBase || [], privateSyncBase };
}

function clearPending(state, id) {
    const pending = (state.privateSyncPending || []).filter((item) => item !== id);
    const next = { ...state };
    delete next.privateSyncPending;
    return pending.length ? { ...next, privateSyncPending: pending } : next;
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

function privatePlaceholder(id, payload) {
    return {
        id,
        name: "Private MindSpace",
        favorite: false,
        private: true,
        privateSyncPayload: copyEnvelope(payload)
    };
}

function savedConflictMatches(saved, conflict) {
    return saved && JSON.stringify(saved) === JSON.stringify({
        id: conflict.id,
        type: conflict.type,
        base: conflict.base,
        local: conflict.local,
        account: conflict.account
    });
}

function conflictType(local, account) {
    return local === null || account === null ? "deletion" : "edit";
}

function decide(state, id, account) {
    const savedConflict = (state.privateSyncConflicts || []).find((entry) => entry.id === id);
    if (savedConflict) return { action: "conflict", ...savedConflict };

    const localEntry = state.mindspaces.find((entry) => entry.id === id) || null;
    const local = localEntry && localEntry.private === true ? copyLocalMindspace(localEntry) : null;
    const payload = localPayload(local);
    const base = (state.privateSyncBase || []).find((entry) => entry.id === id) || null;
    const pending = (state.privateSyncPending || []).includes(id);

    if (base && !account) {
        return { action: "conflict", id, type: "account-missing", base, local: payload, account };
    }
    if (base && account && base.revision === account.revision &&
        !samePayload(base.payload, account.payload)) {
        throw new Error("A private account revision has inconsistent ciphertext.");
    }
    if (!account) {
        if (payload === null) return { action: pending ? "clear-pending" : "skip" };
        return { action: "push", base, local: payload };
    }
    if (local && payload === null) return { action: "skip" };
    if (!local && base && sameBase(base, account) && account.payload !== null) {
        return { action: "push", base, local: null };
    }
    if (!local && !base) {
        return account.payload === null
            ? { action: "adopt", account }
            : { action: "pull", account };
    }
    if (payload !== null && samePayload(payload, account.payload)) {
        return sameBase(base, account) && !pending ? { action: "skip" } : { action: "adopt", account };
    }
    if (pending && !sameBase(base, account)) {
        return { action: "conflict", id, type: conflictType(payload, account.payload), base, local: payload, account };
    }
    if (!base) {
        return payload === null
            ? { action: "pull", account }
            : { action: "conflict", id, type: conflictType(payload, account.payload),
                base, local: payload, account };
    }
    if (samePayload(payload, base.payload)) return { action: "pull", account };
    if (base.revision === account.revision) return { action: "push", base, local: payload };
    return { action: "conflict", id, type: conflictType(payload, account.payload), base, local: payload, account };
}

export function createPrivateMindspaceSync({
    localRepository,
    accountRepository,
    assertActive = () => {},
    shouldDeferPull = () => {}
}) {
    if (!localRepository || typeof localRepository.withExclusiveAccess !== "function" ||
        typeof localRepository.withExclusiveSync !== "function" ||
        typeof localRepository.tryExclusiveEditorAccess !== "function" ||
        !accountRepository || typeof accountRepository.list !== "function" ||
        typeof accountRepository.compareAndSet !== "function" ||
        typeof assertActive !== "function" || typeof shouldDeferPull !== "function") {
        throw new TypeError("Local and versioned private account repositories are required.");
    }

    async function synchronize() {
        assertActive();
        const records = await accountRepository.list();
        assertActive();
        if (!Array.isArray(records)) throw new TypeError("Private account sync records must be an array.");
        const accounts = new Map();
        for (const raw of records) {
            const record = copyRecord(raw);
            if (accounts.has(record.id)) throw new Error("Duplicate private account MindSpace ID.");
            accounts.set(record.id, record);
        }

        const ids = await localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            return [...new Set([
                ...state.mindspaces.filter((item) => item.private === true).map((item) => item.id),
                ...(state.privateSyncBase || []).map((entry) => entry.id),
                ...(state.privateSyncPending || []),
                ...(state.privateSyncConflicts || []).map((entry) => entry.id),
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
                                const nextLocal = account.payload === null
                                    ? null
                                    : privatePlaceholder(id, account.payload);
                                const next = setLocal(state, id, nextLocal);
                                replaceSyncStateIfUnchanged(state, clearPending(setBase(next, account), id));
                                return true;
                            });
                            if (!guarded.acquired || !guarded.value) return { action: "deferred" };
                        } else if (decision.action === "adopt") {
                            replaceSyncStateIfUnchanged(state, clearPending(setBase(state, account), id));
                        } else if (decision.action === "clear-pending") {
                            replaceSyncStateIfUnchanged(state, clearPending(state, id));
                        } else if (decision.action === "conflict" &&
                            !(state.privateSyncConflicts || []).some((entry) => entry.id === id)) {
                            const conflict = {
                                id,
                                type: decision.type,
                                base: decision.base,
                                local: decision.local,
                                account: decision.account
                            };
                            replaceSyncStateIfUnchanged(state, {
                                ...state,
                                syncBase: state.syncBase || [],
                                privateSyncConflicts: [
                                    ...(state.privateSyncConflicts || []),
                                    conflict
                                ]
                            });
                        } else if (decision.action === "push" &&
                            !(state.privateSyncPending || []).includes(id)) {
                            replaceSyncStateIfUnchanged(state, {
                                ...state,
                                syncBase: state.syncBase || [],
                                privateSyncPending: [...(state.privateSyncPending || []), id]
                            });
                        }
                        return decision;
                    }
                );
                if (plan.action === "conflict") {
                    conflicts.push({ ...plan, scope: "private" });
                    finished = true;
                } else if (plan.action === "deferred") {
                    deferredIds.push(id);
                    finished = true;
                } else if (plan.action !== "push") {
                    finished = true;
                } else {
                    assertActive();
                    const result = await accountRepository.compareAndSet(
                        id,
                        plan.base ? plan.base.revision : null,
                        plan.local
                    );
                    if (!result || !["saved", "account-changed"].includes(result.status)) {
                        throw new Error("The private account repository returned an invalid sync result.");
                    }
                    const returned = result.account === null ? null : copyRecord(result.account);
                    if (returned && returned.id !== id) {
                        throw new Error("Mismatched private sync result ID.");
                    }
                    if (result.status === "account-changed") {
                        if (returned) accounts.set(id, returned);
                        else accounts.delete(id);
                        continue;
                    }
                    if (!returned || !samePayload(returned.payload, plan.local) ||
                        (plan.base && returned.revision === plan.base.revision)) {
                        throw new Error("The private account repository did not confirm the requested payload.");
                    }
                    const recorded = await localRepository.withExclusiveAccess(
                        ({ readSyncState, replaceSyncStateIfUnchanged }) => {
                            assertActive();
                            const state = readSyncState();
                            const currentBase = (state.privateSyncBase || [])
                                .find((entry) => entry.id === id) || null;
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

    async function inspectConflict(conflict) {
        if (!conflict || typeof conflict.id !== "string" ||
            typeof accountRepository.get !== "function") {
            throw new TypeError("A saved private MindSpace conflict and account read operation are required.");
        }
        assertActive();
        const account = await accountRepository.get(conflict.id);
        assertActive();
        const currentAccount = account === null ? null : copyRecord(account);
        if (currentAccount && currentAccount.id !== conflict.id) {
            throw new Error("Mismatched private account MindSpace ID.");
        }
        return localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.privateSyncConflicts || []).find((item) => item.id === conflict.id);
            if (!savedConflictMatches(saved, conflict)) return { status: "conflict-changed" };
            const local = state.mindspaces.find((item) => item.id === conflict.id) || null;
            const localPrivate = local && local.private === true ? copyLocalMindspace(local) : null;
            if (!samePayload(localPayload(localPrivate), saved.local)) {
                return { status: "local-changed" };
            }
            return {
                status: "available",
                saved,
                local: localPrivate,
                account: currentAccount
            };
        });
    }

    async function resolveConflict(conflict, resolution, versions = null) {
        assertActive();
        if (!conflict || !["edit", "deletion", "account-missing"].includes(conflict.type) ||
            typeof conflict.id !== "string" || !conflict.id ||
            !conflict.account || conflict.account.id !== conflict.id) {
            throw new TypeError("A saved private MindSpace conflict is required.");
        }
        if (versions !== null && (!versions || versions.status !== "available" ||
            !savedConflictMatches(versions.saved, conflict) || !versions.account)) {
            throw new TypeError("Reviewed private versions must include the saved conflict and account record.");
        }
        const account = copyRecord(versions === null ? conflict.account : versions.account);
        if (account.id !== conflict.id) throw new TypeError("The private account version must keep its ID.");
        const expectedLocal = versions === null
            ? conflict.local
            : localPayload(versions.local ? copyLocalMindspace(versions.local) : null);
        const nextLocal = resolution === null ? null : copyLocalMindspace(resolution);
        if (nextLocal && (nextLocal.id !== conflict.id || nextLocal.privateSyncPayload === undefined)) {
            throw new TypeError("The private resolution must include its encrypted payload and keep its ID.");
        }
        const nextPayload = nextLocal ? copyEnvelope(nextLocal.privateSyncPayload) : null;
        const checkLocal = async () => localRepository.withExclusiveAccess(({ readSyncState }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.privateSyncConflicts || []).find((item) => item.id === conflict.id);
            if (!savedConflictMatches(saved, conflict)) return { status: "conflict-changed" };
            const current = state.mindspaces.find((item) => item.id === conflict.id) || null;
            const local = current && current.private === true ? copyLocalMindspace(current) : null;
            return samePayload(localPayload(local), expectedLocal)
                ? { status: "unchanged" }
                : { status: "local-changed" };
        });

        const initial = await checkLocal();
        if (initial.status !== "unchanged") return initial;
        assertActive();
        const result = await accountRepository.compareAndSet(conflict.id, account.revision, nextPayload);
        assertActive();
        if (!result || !["saved", "account-changed"].includes(result.status)) {
            throw new Error("The private account repository returned an invalid conflict result.");
        }
        const returned = result.account === null ? null : copyRecord(result.account);
        if (returned && returned.id !== conflict.id) throw new Error("Mismatched private sync result ID.");
        if (result.status === "account-changed") return { status: "account-changed", account: returned };
        if (!returned || returned.revision === account.revision || !samePayload(returned.payload, nextPayload)) {
            throw new Error("The private account repository did not confirm the requested resolution.");
        }

        return localRepository.withExclusiveAccess(({ readSyncState, replaceSyncStateIfUnchanged }) => {
            assertActive();
            const state = readSyncState();
            const saved = (state.privateSyncConflicts || []).find((item) => item.id === conflict.id);
            const current = state.mindspaces.find((item) => item.id === conflict.id) || null;
            const local = current && current.private === true ? copyLocalMindspace(current) : null;
            if (!savedConflictMatches(saved, conflict)) return { status: "conflict-changed" };
            if (!samePayload(localPayload(local), expectedLocal)) return { status: "local-changed" };
            const next = clearPending(
                setBase(setLocal(state, conflict.id, nextLocal), returned),
                conflict.id
            );
            const conflicts = (next.privateSyncConflicts || []).filter((item) => item.id !== conflict.id);
            if (conflicts.length) next.privateSyncConflicts = conflicts;
            else delete next.privateSyncConflicts;
            replaceSyncStateIfUnchanged(state, next);
            return { status: "resolved", account: returned };
        });
    }

    return {
        synchronize: () => localRepository.withExclusiveSync(synchronize),
        inspectConflict: (conflict) =>
            localRepository.withExclusiveSync(() => inspectConflict(conflict)),
        resolveConflict: (conflict, resolution, versions = null) =>
            localRepository.withExclusiveSync(async () => {
                assertActive();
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
