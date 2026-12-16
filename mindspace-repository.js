import { copyPublicMindspace } from "./mindspace-public.js";
import { isValidPrivateMindspaceEnvelope } from "./private-vault.js";

const mindspacesStorageKey = "mindspaces";

function cloneMindspaces(mindspaces) {
    return JSON.parse(JSON.stringify(mindspaces));
}

function validateMindspaceCollection(mindspaces) {
    if (!Array.isArray(mindspaces) ||
        mindspaces.some((mindspace) => !mindspace || typeof mindspace.id !== "string")) {
        throw new TypeError("MindSpaces must be an array of records with string IDs.");
    }

    const ids = mindspaces.map((mindspace) => mindspace.id);
    if (new Set(ids).size !== ids.length) {
        throw new Error("MindSpace IDs must be unique.");
    }
}

function validateSyncBase(syncBase) {
    if (!Array.isArray(syncBase)) {
        throw new TypeError("The sync base must be an array.");
    }
    const fields = new Set(["id", "name", "favorite", "private", "favoriteIcon", "content"]);
    const ids = new Set();
    for (const entry of syncBase) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
            Object.keys(entry).some((field) => !["id", "revision", "mindspace"].includes(field)) ||
            typeof entry.id !== "string" || entry.id.length === 0 || entry.id.includes("/") ||
            typeof entry.revision !== "string" || entry.revision.length === 0 ||
            !Object.prototype.hasOwnProperty.call(entry, "mindspace") || ids.has(entry.id)) {
            throw new TypeError("The sync base must contain unique versioned records.");
        }
        ids.add(entry.id);
        const item = entry.mindspace;
        if (item === null) continue;
        if (!item || typeof item !== "object" || Array.isArray(item) ||
            item.id !== entry.id || item.private !== false ||
            typeof item.name !== "string" || typeof item.favorite !== "boolean" ||
            (item.favoriteIcon !== undefined && typeof item.favoriteIcon !== "string") ||
            (item.content !== undefined && typeof item.content !== "string") ||
            Object.keys(item).some((field) => !fields.has(field))) {
            throw new TypeError("The sync base can contain only valid public MindSpaces or deletions.");
        }
    }
}

function validatePrivateSyncBase(syncBase) {
    if (!Array.isArray(syncBase)) throw new TypeError("The private sync base must be an array.");
    const ids = new Set();
    for (const entry of syncBase) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
            Object.keys(entry).sort().join(",") !== "id,payload,revision" ||
            typeof entry.id !== "string" || !entry.id || entry.id.includes("/") ||
            typeof entry.revision !== "string" || !entry.revision ||
            (entry.payload !== null && !isValidPrivateMindspaceEnvelope(entry.payload)) ||
            ids.has(entry.id)) {
            throw new TypeError("The private sync base must contain unique encrypted version records.");
        }
        ids.add(entry.id);
    }
}

function validateIdList(ids, description) {
    if (!Array.isArray(ids) ||
        ids.some((id) => typeof id !== "string" || !id || id.includes("/")) ||
        new Set(ids).size !== ids.length) {
        throw new TypeError(`The ${description} state is invalid.`);
    }
}

function validateSyncConflicts(conflicts) {
    if (!Array.isArray(conflicts)) throw new TypeError("The stored sync conflicts are invalid.");
    const ids = new Set();
    for (const conflict of conflicts) {
        if (!conflict || typeof conflict !== "object" || Array.isArray(conflict) ||
            Object.keys(conflict).sort().join(",") !== "account,base,id,local,type" ||
            typeof conflict.id !== "string" || !conflict.id || conflict.id.includes("/") ||
            !["edit", "deletion"].includes(conflict.type) || ids.has(conflict.id) ||
            !conflict.account || conflict.account.id !== conflict.id ||
            (conflict.base !== null && (!conflict.base || conflict.base.id !== conflict.id))) {
            throw new TypeError("The stored sync conflicts are invalid.");
        }
        ids.add(conflict.id);
        validateSyncBase(conflict.base === null ? [conflict.account] : [conflict.base]);
        if (conflict.base !== null) validateSyncBase([conflict.account]);
        if (conflict.local !== null) {
            const local = copyPublicMindspace(conflict.local);
            if (local.id !== conflict.id) throw new TypeError("The stored sync conflict ID is invalid.");
        }
    }
}

function validatePrivateSyncConflicts(conflicts) {
    if (!Array.isArray(conflicts)) {
        throw new TypeError("The stored private sync conflicts are invalid.");
    }
    const ids = new Set();
    for (const conflict of conflicts) {
        if (!conflict || typeof conflict !== "object" || Array.isArray(conflict) ||
            Object.keys(conflict).sort().join(",") !== "account,base,id,local,type" ||
            typeof conflict.id !== "string" || !conflict.id || conflict.id.includes("/") ||
            !["edit", "deletion", "account-missing"].includes(conflict.type) ||
            ids.has(conflict.id)) {
            throw new TypeError("The stored private sync conflicts are invalid.");
        }
        ids.add(conflict.id);
        if (conflict.base !== null) {
            validatePrivateSyncBase([conflict.base]);
            if (conflict.base.id !== conflict.id) {
                throw new TypeError("The stored private sync conflict base ID is invalid.");
            }
        }
        if (conflict.account !== null) {
            validatePrivateSyncBase([conflict.account]);
            if (conflict.account.id !== conflict.id) {
                throw new TypeError("The stored private sync conflict account ID is invalid.");
            }
        }
        if (conflict.local !== null) {
            validatePrivateSyncBase([{
                id: conflict.id,
                revision: "local",
                payload: conflict.local
            }]);
        }
    }
}

export class LocalMindspacesChangedError extends Error {
    constructor() {
        super("MindSpaces changed in another tab. Preserve any unsaved text and reload before trying again.");
        this.name = "LocalMindspacesChangedError";
    }
}

export class SyncedMindspacePrivacyError extends Error {
    constructor() {
        super("A MindSpace cannot change its privacy while a sync record exists.");
        this.name = "SyncedMindspacePrivacyError";
    }
}

export function createLocalMindspaceRepository(storage, { locks = null, preserveSnapshotId = () => null } = {}) {
    let mindspaces = [];
    let initialized = false;
    const editorLockPrefix = typeof storage.storageKey === "function"
        ? storage.storageKey("editor:")
        : "mindspace-editor:";

    function editorLockName(id) {
        if (typeof id !== "string" || !id || id.includes("/")) {
            throw new TypeError("A valid MindSpace ID is required.");
        }
        return editorLockPrefix + id;
    }

    function requireLocks() {
        if (!locks) {
            throw new Error("MindSpace synchronization requires a browser with Web Locks support.");
        }
    }

    function ensureInitialized() {
        if (!initialized) {
            throw new Error("The MindSpace repository has not been initialized.");
        }
    }

    function readStoredState() {
        const storedMindspaces = storage.getItem(mindspacesStorageKey);
        const stored = storedMindspaces === null ? [] : JSON.parse(storedMindspaces);
        if (Array.isArray(stored)) {
            validateMindspaceCollection(stored);
            return { mindspaces: stored, syncBase: null };
        }
        if (!stored || typeof stored !== "object" || stored.version !== 1 ||
            !Array.isArray(stored.syncBase)) {
            throw new TypeError("The stored MindSpace sync state is invalid.");
        }
        validateMindspaceCollection(stored.mindspaces);
        validateSyncBase(stored.syncBase);
        if (stored.privateSyncBase !== undefined) validatePrivateSyncBase(stored.privateSyncBase);
        if (stored.syncPending !== undefined &&
            (!Array.isArray(stored.syncPending) ||
                stored.syncPending.some((id) => typeof id !== "string" || !id || id.includes("/")) ||
                new Set(stored.syncPending).size !== stored.syncPending.length)) {
            throw new TypeError("The stored pending sync state is invalid.");
        }
        if (stored.syncConflicts !== undefined) validateSyncConflicts(stored.syncConflicts);
        if (stored.privateSyncPending !== undefined) {
            validateIdList(stored.privateSyncPending, "private pending sync");
        }
        if (stored.privateSyncConflicts !== undefined) {
            validatePrivateSyncConflicts(stored.privateSyncConflicts);
        }
        return {
            mindspaces: stored.mindspaces,
            syncBase: stored.syncBase,
            ...(stored.privateSyncBase?.length ? { privateSyncBase: stored.privateSyncBase } : {}),
            ...(stored.syncPending?.length ? { syncPending: stored.syncPending } : {}),
            ...(stored.syncConflicts?.length ? { syncConflicts: stored.syncConflicts } : {}),
            ...(stored.privateSyncPending?.length
                ? { privateSyncPending: stored.privateSyncPending } : {}),
            ...(stored.privateSyncConflicts?.length
                ? { privateSyncConflicts: stored.privateSyncConflicts } : {})
        };
    }

    function writeStoredState(state, { preserveId = null } = {}) {
        validateMindspaceCollection(state.mindspaces);
        const current = readStoredState();
        const protectedIds = new Set([
            ...(current.syncBase || []).map((entry) => entry.id),
            ...(current.privateSyncBase || []).map((entry) => entry.id),
            ...(current.syncPending || []),
            ...(current.privateSyncPending || []),
            ...(current.syncConflicts || []).map((entry) => entry.id),
            ...(current.privateSyncConflicts || []).map((entry) => entry.id)
        ]);
        const privateProtectedIds = new Set([
            ...(current.privateSyncBase || []).map((entry) => entry.id),
            ...(current.privateSyncPending || []),
            ...(current.privateSyncConflicts || []).map((entry) => entry.id)
        ]);
        if (state.mindspaces.some((item) => item.private === true && protectedIds.has(item.id) &&
            !current.mindspaces.some((previous) => previous.id === item.id && previous.private === true))) {
            throw new SyncedMindspacePrivacyError();
        }
        if (state.mindspaces.some((item) => item.private !== true && privateProtectedIds.has(item.id) &&
            current.mindspaces.some((previous) => previous.id === item.id && previous.private === true))) {
            throw new SyncedMindspacePrivacyError();
        }
        if (state.syncPending !== undefined &&
            (!Array.isArray(state.syncPending) ||
                state.syncPending.some((id) => typeof id !== "string" || !id || id.includes("/")) ||
                new Set(state.syncPending).size !== state.syncPending.length)) {
            throw new TypeError("The pending sync state is invalid.");
        }
        if (state.syncConflicts !== undefined) validateSyncConflicts(state.syncConflicts);
        if (state.privateSyncBase !== undefined) validatePrivateSyncBase(state.privateSyncBase);
        if (state.privateSyncPending !== undefined) {
            validateIdList(state.privateSyncPending, "private pending sync");
        }
        if (state.privateSyncConflicts !== undefined) {
            validatePrivateSyncConflicts(state.privateSyncConflicts);
        }
        if (state.syncBase === null) {
            if (state.syncPending?.length || state.syncConflicts?.length ||
                state.privateSyncBase?.length || state.privateSyncPending?.length ||
                state.privateSyncConflicts?.length) {
                throw new TypeError("Pending sync requires a sync base.");
            }
            storage.setItem(mindspacesStorageKey, JSON.stringify(state.mindspaces));
        } else {
            validateSyncBase(state.syncBase);
            storage.setItem(mindspacesStorageKey, JSON.stringify({
                version: 1,
                mindspaces: state.mindspaces,
                syncBase: state.syncBase,
                ...(state.privateSyncBase?.length ? { privateSyncBase: state.privateSyncBase } : {}),
                ...(state.syncPending?.length ? { syncPending: state.syncPending } : {}),
                ...(state.syncConflicts?.length ? { syncConflicts: state.syncConflicts } : {}),
                ...(state.privateSyncPending?.length
                    ? { privateSyncPending: state.privateSyncPending } : {}),
                ...(state.privateSyncConflicts?.length
                    ? { privateSyncConflicts: state.privateSyncConflicts } : {})
            }));
        }
        const previous = mindspaces.find((item) => item.id === preserveId) || null;
        const next = cloneMindspaces(state.mindspaces);
        if (preserveId !== null) {
            const index = next.findIndex((item) => item.id === preserveId);
            if (previous && index !== -1) next[index] = cloneMindspaces([previous])[0];
            else if (previous) next.push(cloneMindspaces([previous])[0]);
            else if (index !== -1) next.splice(index, 1);
        }
        mindspaces = next;
    }

    function replaceIfUnchanged(expectedMindspaces, nextMindspaces) {
        validateMindspaceCollection(expectedMindspaces);
        validateMindspaceCollection(nextMindspaces);
        const state = readStoredState();
        if (JSON.stringify(state.mindspaces) !== JSON.stringify(expectedMindspaces)) {
            throw new LocalMindspacesChangedError();
        }
        writeStoredState({ ...state, mindspaces: nextMindspaces });
        return cloneMindspaces(mindspaces);
    }

    function replaceSyncStateIfUnchanged(expectedState, nextState) {
        const current = readStoredState();
        if (JSON.stringify(current) !== JSON.stringify(expectedState)) {
            throw new LocalMindspacesChangedError();
        }
        if (!nextState || !Array.isArray(nextState.syncBase)) {
            throw new TypeError("A sync state must include a public MindSpace base.");
        }
        writeStoredState(nextState, { preserveId: preserveSnapshotId() });
        return cloneMindspaces(nextState);
    }

    function withWriteLock(callback) {
        return locks ? locks.request("mindspace-local-write", { mode: "exclusive" }, callback) : callback();
    }

    async function replaceAll(nextMindspaces, { expectedMindspaces = null } = {}) {
        ensureInitialized();
        validateMindspaceCollection(nextMindspaces);
        const nextSnapshot = cloneMindspaces(nextMindspaces);
        const expected = expectedMindspaces === null ? null : cloneMindspaces(expectedMindspaces);
        return withWriteLock(() => {
            if (expected !== null) return replaceIfUnchanged(expected, nextSnapshot);
            writeStoredState({ ...readStoredState(), mindspaces: nextSnapshot });
            return cloneMindspaces(mindspaces);
        });
    }

    return {
        async initialize() {
            if (!initialized) {
                mindspaces = cloneMindspaces(readStoredState().mindspaces);
                initialized = true;
            }
            return cloneMindspaces(mindspaces);
        },
        getSnapshot() {
            ensureInitialized();
            return cloneMindspaces(mindspaces);
        },
        async refreshSnapshot({ preserveId = null } = {}) {
            ensureInitialized();
            const previous = mindspaces.find((item) => item.id === preserveId) || null;
            return withWriteLock(() => {
                const current = readStoredState().mindspaces;
                const preserved = current.find((item) => item.id === preserveId) || null;
                if (preserveId !== null && JSON.stringify(previous) !== JSON.stringify(preserved)) {
                    throw new LocalMindspacesChangedError();
                }
                mindspaces = cloneMindspaces(current);
                return cloneMindspaces(mindspaces);
            });
        },
        async list() {
            ensureInitialized();
            return cloneMindspaces(mindspaces);
        },
        async get(id) {
            ensureInitialized();
            const mindspace = mindspaces.find((item) => item.id === id);
            return mindspace ? cloneMindspaces([mindspace])[0] : null;
        },
        async create(mindspace) {
            ensureInitialized();
            if (!mindspace || typeof mindspace.id !== "string") {
                throw new TypeError("A MindSpace must have a string ID.");
            }
            if (mindspaces.some((item) => item.id === mindspace.id)) {
                throw new Error(`MindSpace "${mindspace.id}" already exists.`);
            }
            await replaceAll([...mindspaces, mindspace], { expectedMindspaces: mindspaces });
            return cloneMindspaces([mindspace])[0];
        },
        async update(id, mindspace) {
            ensureInitialized();
            if (!mindspace || mindspace.id !== id) {
                throw new TypeError("The updated MindSpace must keep its existing ID.");
            }
            const index = mindspaces.findIndex((item) => item.id === id);
            if (index === -1) throw new Error(`MindSpace "${id}" does not exist.`);

            const updatedMindspaces = [...mindspaces];
            updatedMindspaces[index] = mindspace;
            await replaceAll(updatedMindspaces, { expectedMindspaces: mindspaces });
            return cloneMindspaces([mindspace])[0];
        },
        async delete(id) {
            ensureInitialized();
            const index = mindspaces.findIndex((item) => item.id === id);
            if (index === -1) throw new Error(`MindSpace "${id}" does not exist.`);

            const updatedMindspaces = [...mindspaces];
            updatedMindspaces.splice(index, 1);
            await replaceAll(updatedMindspaces, { expectedMindspaces: mindspaces });
        },
        async withExclusiveAccess(callback) {
            ensureInitialized();
            if (!locks) {
                throw new Error("Exclusive MindSpace access requires a browser with Web Locks support.");
            }
            return withWriteLock(() => callback({
                read: () => cloneMindspaces(readStoredState().mindspaces),
                replaceIfUnchanged,
                readSyncState: () => cloneMindspaces(readStoredState()),
                replaceSyncStateIfUnchanged
            }));
        },
        async withExclusiveSync(callback) {
            ensureInitialized();
            requireLocks();
            return locks.request("mindspace-sync", { mode: "exclusive" }, callback);
        },
        async withEditorAccess(id, callback) {
            ensureInitialized();
            requireLocks();
            return locks.request(editorLockName(id), { mode: "shared" }, callback);
        },
        async tryExclusiveEditorAccess(id, callback) {
            ensureInitialized();
            requireLocks();
            return locks.request(editorLockName(id), { mode: "exclusive", ifAvailable: true }, (lock) => {
                if (lock === null) return { acquired: false };
                return Promise.resolve(callback()).then((value) => ({ acquired: true, value }));
            });
        },
        replaceAll
    };
}
