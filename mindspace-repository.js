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

export class LocalMindspacesChangedError extends Error {
    constructor() {
        super("MindSpaces changed in another tab. Preserve any unsaved text and reload before trying again.");
        this.name = "LocalMindspacesChangedError";
    }
}

export function createLocalMindspaceRepository(storage, { locks = null } = {}) {
    let mindspaces = [];
    let initialized = false;

    function ensureInitialized() {
        if (!initialized) {
            throw new Error("The MindSpace repository has not been initialized.");
        }
    }

    function readStoredMindspaces() {
        const storedMindspaces = storage.getItem(mindspacesStorageKey);
        const loadedMindspaces = storedMindspaces === null ? [] : JSON.parse(storedMindspaces);
        validateMindspaceCollection(loadedMindspaces);
        return loadedMindspaces;
    }

    function replaceIfUnchanged(expectedMindspaces, nextMindspaces) {
        validateMindspaceCollection(expectedMindspaces);
        validateMindspaceCollection(nextMindspaces);
        if (JSON.stringify(readStoredMindspaces()) !== JSON.stringify(expectedMindspaces)) {
            throw new LocalMindspacesChangedError();
        }
        const nextSnapshot = cloneMindspaces(nextMindspaces);
        storage.setItem(mindspacesStorageKey, JSON.stringify(nextSnapshot));
        mindspaces = nextSnapshot;
        return cloneMindspaces(mindspaces);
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
            storage.setItem(mindspacesStorageKey, JSON.stringify(nextSnapshot));
            mindspaces = nextSnapshot;
            return cloneMindspaces(mindspaces);
        });
    }

    return {
        async initialize() {
            if (!initialized) {
                mindspaces = cloneMindspaces(readStoredMindspaces());
                initialized = true;
            }
            return cloneMindspaces(mindspaces);
        },
        getSnapshot() {
            ensureInitialized();
            return cloneMindspaces(mindspaces);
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
                throw new Error("Copying MindSpaces requires a browser with Web Locks support.");
            }
            return withWriteLock(() => callback({
                read: () => cloneMindspaces(readStoredMindspaces()),
                replaceIfUnchanged
            }));
        },
        replaceAll
    };
}
