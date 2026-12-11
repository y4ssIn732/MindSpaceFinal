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

export function createLocalMindspaceRepository(storage) {
    let mindspaces = [];
    let initialized = false;

    function ensureInitialized() {
        if (!initialized) {
            throw new Error("The MindSpace repository has not been initialized.");
        }
    }

    async function replaceAll(nextMindspaces) {
        ensureInitialized();
        validateMindspaceCollection(nextMindspaces);
        const nextSnapshot = cloneMindspaces(nextMindspaces);
        storage.setItem(mindspacesStorageKey, JSON.stringify(nextSnapshot));
        mindspaces = nextSnapshot;
        return cloneMindspaces(mindspaces);
    }

    return {
        async initialize() {
            if (!initialized) {
                const storedMindspaces = storage.getItem(mindspacesStorageKey);
                const loadedMindspaces = storedMindspaces === null ? [] : JSON.parse(storedMindspaces);
                validateMindspaceCollection(loadedMindspaces);
                mindspaces = cloneMindspaces(loadedMindspaces);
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
            await replaceAll([...mindspaces, mindspace]);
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
            await replaceAll(updatedMindspaces);
            return cloneMindspaces([mindspace])[0];
        },
        async delete(id) {
            ensureInitialized();
            const index = mindspaces.findIndex((item) => item.id === id);
            if (index === -1) throw new Error(`MindSpace "${id}" does not exist.`);

            const updatedMindspaces = [...mindspaces];
            updatedMindspaces.splice(index, 1);
            await replaceAll(updatedMindspaces);
        },
        replaceAll
    };
}
