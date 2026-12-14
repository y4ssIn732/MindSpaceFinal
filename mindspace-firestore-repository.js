import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    runTransaction,
    where,
    writeBatch
} from "firebase/firestore";

const favoriteIconIds = new Set([
    "star",
    "heart",
    "lightning",
    "sun",
    "moon-stars",
    "flower1",
    "bookmark",
    "gem"
]);
const supportedFields = new Set([
    "id",
    "name",
    "favorite",
    "private",
    "favoriteIcon",
    "content"
]);
const firestoreBatchLimit = 500;

function cloneMindspaces(mindspaces) {
    return JSON.parse(JSON.stringify(mindspaces));
}

function copyPublicMindspace(mindspace) {
    if (!mindspace || typeof mindspace !== "object" || Array.isArray(mindspace)) {
        throw new TypeError("A MindSpace must be an object.");
    }

    if (Object.keys(mindspace).some((field) => !supportedFields.has(field))) {
        throw new TypeError("A MindSpace contains fields that cannot be synchronized.");
    }

    if (typeof mindspace.id !== "string" || mindspace.id.length === 0 || mindspace.id.includes("/")) {
        throw new TypeError("A MindSpace must have a non-empty ID without slashes.");
    }
    if (typeof mindspace.name !== "string" || typeof mindspace.favorite !== "boolean") {
        throw new TypeError("A MindSpace must have a string name and boolean favorite flag.");
    }
    if (mindspace.private !== false) {
        throw new TypeError("Only public MindSpaces can be synchronized.");
    }

    const copiedMindspace = {
        id: mindspace.id,
        name: mindspace.name,
        favorite: mindspace.favorite,
        private: false
    };

    if (Object.prototype.hasOwnProperty.call(mindspace, "favoriteIcon")) {
        if (!favoriteIconIds.has(mindspace.favoriteIcon)) {
            throw new TypeError("A MindSpace has an unsupported favorite icon.");
        }
        copiedMindspace.favoriteIcon = mindspace.favoriteIcon;
    }

    if (Object.prototype.hasOwnProperty.call(mindspace, "content")) {
        if (typeof mindspace.content !== "string") {
            throw new TypeError("MindSpace content must be a string.");
        }
        copiedMindspace.content = mindspace.content;
    }

    return copiedMindspace;
}

function validateMindspaceCollection(mindspaces) {
    if (!Array.isArray(mindspaces)) {
        throw new TypeError("MindSpaces must be provided as an array.");
    }

    const copiedMindspaces = mindspaces.map(copyPublicMindspace);
    const ids = copiedMindspaces.map((mindspace) => mindspace.id);
    if (new Set(ids).size !== ids.length) {
        throw new Error("MindSpace IDs must be unique.");
    }

    return copiedMindspaces;
}

function toFirestoreData(mindspace) {
    const data = { ...mindspace };
    delete data.id;
    return data;
}

function fromFirestoreDocument(snapshot) {
    const data = snapshot.data();
    if (Object.prototype.hasOwnProperty.call(data, "id")) {
        throw new TypeError("Firestore MindSpace IDs must come from document paths.");
    }
    return copyPublicMindspace({ ...data, id: snapshot.id });
}

function hasSameFields(left, right) {
    const leftFields = Object.keys(left).sort();
    const rightFields = Object.keys(right).sort();
    return leftFields.length === rightFields.length &&
        leftFields.every((field, index) =>
            field === rightFields[index] && left[field] === right[field]);
}

export function createFirebaseMindspaceRepository({ firestore, uid }) {
    if (!firestore) throw new TypeError("A Firestore instance is required.");
    if (typeof uid !== "string" || uid.length === 0 || uid.includes("/")) {
        throw new TypeError("A valid authenticated user ID is required.");
    }

    const mindspacesCollection = collection(firestore, "users", uid, "mindspaces");
    let mindspaces = [];
    let initialized = false;

    function ensureInitialized() {
        if (!initialized) {
            throw new Error("The MindSpace repository has not been initialized.");
        }
    }

    function documentReference(id) {
        return doc(mindspacesCollection, id);
    }

    async function readPublicMindspaces() {
        const publicQuery = query(mindspacesCollection, where("private", "==", false));
        const snapshot = await getDocs(publicQuery);
        return snapshot.docs.map(fromFirestoreDocument);
    }

    async function replaceAll(nextMindspaces) {
        ensureInitialized();
        const nextSnapshot = validateMindspaceCollection(nextMindspaces);
        const currentMindspaces = await readPublicMindspaces();
        const currentById = new Map(currentMindspaces.map((item) => [item.id, item]));
        const nextById = new Map(nextSnapshot.map((item) => [item.id, item]));
        const deletedIds = currentMindspaces
            .filter((item) => !nextById.has(item.id))
            .map((item) => item.id);
        const changedMindspaces = nextSnapshot.filter((item) => {
            const current = currentById.get(item.id);
            return !current || !hasSameFields(current, item);
        });

        const operationCount = deletedIds.length + changedMindspaces.length;
        if (operationCount > firestoreBatchLimit) {
            throw new RangeError("A MindSpace replacement cannot exceed 500 Firestore writes.");
        }

        if (operationCount > 0) {
            const batch = writeBatch(firestore);
            deletedIds.forEach((id) => batch.delete(documentReference(id)));
            changedMindspaces.forEach((item) =>
                batch.set(documentReference(item.id), toFirestoreData(item)));
            await batch.commit();
        }

        mindspaces = nextSnapshot;
        return cloneMindspaces(mindspaces);
    }

    async function importPublicMindspaces(localMindspaces) {
        ensureInitialized();
        const candidates = validateMindspaceCollection(localMindspaces);
        if (candidates.length > firestoreBatchLimit) {
            throw new RangeError("A MindSpace import cannot exceed 500 records.");
        }
        if (candidates.length === 0) {
            return { imported: [], unchanged: [], conflicts: [] };
        }

        const result = await runTransaction(firestore, async (transaction) => {
            const snapshots = await Promise.all(candidates.map((candidate) =>
                transaction.get(documentReference(candidate.id))
            ));
            const imported = [];
            const unchanged = [];
            const conflicts = [];

            snapshots.forEach((snapshot, index) => {
                const local = candidates[index];
                if (!snapshot.exists()) {
                    imported.push(local);
                    return;
                }

                const account = fromFirestoreDocument(snapshot);
                if (hasSameFields(local, account)) {
                    unchanged.push(account);
                } else {
                    conflicts.push({ local, account });
                }
            });

            imported.forEach((mindspace) =>
                transaction.set(documentReference(mindspace.id), toFirestoreData(mindspace)));
            return { imported, unchanged, conflicts };
        });

        const updatedById = new Map(mindspaces.map((mindspace) => [mindspace.id, mindspace]));
        [...result.imported, ...result.unchanged].forEach((mindspace) => {
            updatedById.set(mindspace.id, mindspace);
        });
        result.conflicts.forEach(({ account }) => {
            updatedById.set(account.id, account);
        });
        mindspaces = [...updatedById.values()];
        return JSON.parse(JSON.stringify(result));
    }

    async function resolvePublicMindspaceConflict(expectedAccount, resolution) {
        ensureInitialized();
        const expected = copyPublicMindspace(expectedAccount);
        const resolved = copyPublicMindspace(resolution);
        if (expected.id !== resolved.id) {
            throw new TypeError("The conflict resolution must keep the original MindSpace ID.");
        }

        const reference = documentReference(expected.id);
        const result = await runTransaction(firestore, async (transaction) => {
            const snapshot = await transaction.get(reference);
            if (!snapshot.exists()) {
                return { status: "account-missing" };
            }

            const current = fromFirestoreDocument(snapshot);
            if (!hasSameFields(expected, current)) {
                return { status: "account-changed", account: current };
            }

            if (!hasSameFields(current, resolved)) {
                transaction.set(reference, toFirestoreData(resolved));
            }
            return { status: "resolved", mindspace: resolved };
        });

        if (result.status === "resolved") {
            const updatedById = new Map(mindspaces.map((mindspace) => [mindspace.id, mindspace]));
            updatedById.set(resolved.id, resolved);
            mindspaces = [...updatedById.values()];
        }
        return JSON.parse(JSON.stringify(result));
    }

    return {
        async initialize() {
            if (!initialized) {
                mindspaces = await readPublicMindspaces();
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
            mindspaces = await readPublicMindspaces();
            return cloneMindspaces(mindspaces);
        },
        async get(id) {
            ensureInitialized();
            const snapshot = await getDoc(documentReference(id));
            if (!snapshot.exists()) return null;
            return cloneMindspaces([fromFirestoreDocument(snapshot)])[0];
        },
        async create(mindspace) {
            ensureInitialized();
            const nextMindspace = copyPublicMindspace(mindspace);
            const reference = documentReference(nextMindspace.id);

            await runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                if (snapshot.exists()) {
                    throw new Error(`MindSpace "${nextMindspace.id}" already exists.`);
                }
                transaction.set(reference, toFirestoreData(nextMindspace));
            });

            mindspaces = [...mindspaces, nextMindspace];
            return cloneMindspaces([nextMindspace])[0];
        },
        async update(id, mindspace) {
            ensureInitialized();
            if (!mindspace || mindspace.id !== id) {
                throw new TypeError("The updated MindSpace must keep its existing ID.");
            }
            const updatedMindspace = copyPublicMindspace(mindspace);
            const reference = documentReference(id);

            await runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                if (!snapshot.exists()) {
                    throw new Error(`MindSpace "${id}" does not exist.`);
                }
                fromFirestoreDocument(snapshot);
                transaction.set(reference, toFirestoreData(updatedMindspace));
            });

            const index = mindspaces.findIndex((item) => item.id === id);
            if (index === -1) {
                mindspaces = [...mindspaces, updatedMindspace];
            } else {
                mindspaces = mindspaces.map((item) => item.id === id ? updatedMindspace : item);
            }
            return cloneMindspaces([updatedMindspace])[0];
        },
        async delete(id) {
            ensureInitialized();
            const reference = documentReference(id);

            await runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                if (!snapshot.exists()) {
                    throw new Error(`MindSpace "${id}" does not exist.`);
                }
                fromFirestoreDocument(snapshot);
                transaction.delete(reference);
            });

            mindspaces = mindspaces.filter((item) => item.id !== id);
        },
        importPublicMindspaces,
        resolvePublicMindspaceConflict,
        replaceAll
    };
}
