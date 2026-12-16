import {
    collection,
    doc,
    getDoc,
    getDocFromServer,
    getDocs,
    getDocsFromServer,
    onSnapshot,
    query,
    runTransaction,
    where,
    writeBatch
} from "firebase/firestore";
import { copyPublicMindspace } from "./mindspace-public.js";
import {
    copyPrivateVaultRecoveryData,
    isValidPrivateMindspaceEnvelope,
    isValidPrivateVaultRecoveryRecord
} from "./private-vault.js";

const firestoreBatchLimit = 500;
const revisionPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function cloneMindspaces(mindspaces) {
    return JSON.parse(JSON.stringify(mindspaces));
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

function validateId(id) {
    if (typeof id !== "string" || id.length === 0 || id.includes("/")) {
        throw new TypeError("A valid MindSpace ID is required.");
    }
}

function fromVersionedDocument(snapshot) {
    const data = snapshot.data();
    if (!data || Object.keys(data).sort().join(",") !== "mindspace,private,revision" ||
        data.private !== false || typeof data.revision !== "string" ||
        !revisionPattern.test(data.revision)) {
        throw new TypeError("The versioned MindSpace record is invalid.");
    }
    if (data.mindspace !== null &&
        (typeof data.mindspace !== "object" || Array.isArray(data.mindspace) ||
            Object.prototype.hasOwnProperty.call(data.mindspace, "id"))) {
        throw new TypeError("The versioned MindSpace content is invalid.");
    }
    return {
        id: snapshot.id,
        revision: data.revision,
        mindspace: data.mindspace === null
            ? null
            : copyPublicMindspace({ ...data.mindspace, id: snapshot.id })
    };
}

function copyPrivateMindspaceEnvelope(envelope) {
    if (!isValidPrivateMindspaceEnvelope(envelope)) {
        throw new TypeError("The encrypted private MindSpace payload is invalid.");
    }
    return {
        version: envelope.version,
        iv: envelope.iv,
        ciphertext: envelope.ciphertext
    };
}

function fromVersionedPrivateDocument(snapshot) {
    const data = snapshot.data();
    if (!data ||
        Object.keys(data).sort().join(",") !== "payload,revision" ||
        typeof data.revision !== "string" ||
        !revisionPattern.test(data.revision)) {
        throw new TypeError("The versioned private MindSpace record is invalid.");
    }
    return {
        id: snapshot.id,
        revision: data.revision,
        payload: data.payload === null ? null : copyPrivateMindspaceEnvelope(data.payload)
    };
}

function fromVersionedPrivateVaultRecoveryDocument(snapshot) {
    const data = snapshot.data();
    if (!isValidPrivateVaultRecoveryRecord(data)) {
        throw new TypeError("The private vault recovery record is invalid.");
    }
    return {
        version: data.version,
        revision: data.revision,
        prfSalt: data.prfSalt,
        recoveryWrapper: {
            version: data.recoveryWrapper.version,
            salt: data.recoveryWrapper.salt,
            iv: data.recoveryWrapper.iv,
            ciphertext: data.recoveryWrapper.ciphertext
        }
    };
}

export function createFirebaseVersionedMindspaceRepository({ firestore, uid }) {
    if (!firestore) throw new TypeError("A Firestore instance is required.");
    if (typeof uid !== "string" || uid.length === 0 || uid.includes("/")) {
        throw new TypeError("A valid authenticated user ID is required.");
    }
    const records = collection(firestore, "users", uid, "mindspaceSync");

    return {
        watchChanges(onChange, onError) {
            if (typeof onChange !== "function" || typeof onError !== "function") {
                throw new TypeError("Account change and error callbacks are required.");
            }
            return onSnapshot(
                query(records, where("private", "==", false)),
                (snapshot) => {
                    if (snapshot.metadata.fromCache || snapshot.docChanges().length === 0) return;
                    try {
                        snapshot.docChanges().forEach((change) => fromVersionedDocument(change.doc));
                        onChange();
                    } catch (error) {
                        onError(error);
                    }
                },
                onError
            );
        },
        async list() {
            const snapshot = await getDocsFromServer(query(records, where("private", "==", false)));
            return snapshot.docs.map(fromVersionedDocument);
        },
        async get(id) {
            validateId(id);
            const snapshot = await getDocFromServer(doc(records, id));
            return snapshot.exists() ? fromVersionedDocument(snapshot) : null;
        },
        async compareAndSet(id, expectedRevision, nextMindspace) {
            validateId(id);
            if (expectedRevision !== null &&
                (typeof expectedRevision !== "string" || !revisionPattern.test(expectedRevision))) {
                throw new TypeError("The expected revision must be a UUID or null.");
            }
            const next = nextMindspace === null ? null : copyPublicMindspace(nextMindspace);
            if (next && next.id !== id) {
                throw new TypeError("The MindSpace must keep the requested ID.");
            }
            if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== "function") {
                throw new Error("Secure random UUID generation is required for synchronization.");
            }
            const revision = globalThis.crypto.randomUUID();
            const reference = doc(records, id);

            return runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                const current = snapshot.exists() ? fromVersionedDocument(snapshot) : null;
                if ((current ? current.revision : null) !== expectedRevision) {
                    return { status: "account-changed", account: current };
                }
                if (current === null && next === null) {
                    return { status: "saved", account: null };
                }
                if (current && revision === current.revision) {
                    throw new Error("Could not generate a new MindSpace revision.");
                }
                transaction.set(reference, {
                    private: false,
                    revision,
                    mindspace: next === null ? null : toFirestoreData(next)
                });
                return { status: "saved", account: { id, revision, mindspace: next } };
            });
        }
    };
}

export function createFirebasePrivateMindspaceRepository({ firestore, uid }) {
    if (!firestore) throw new TypeError("A Firestore instance is required.");
    if (typeof uid !== "string" || uid.length === 0 || uid.includes("/")) {
        throw new TypeError("A valid authenticated user ID is required.");
    }
    const records = collection(firestore, "users", uid, "privateMindspaceSync");

    return {
        watchChanges(onChange, onError) {
            if (typeof onChange !== "function" || typeof onError !== "function") {
                throw new TypeError("Account change and error callbacks are required.");
            }
            return onSnapshot(records, (snapshot) => {
                if (snapshot.metadata.fromCache || snapshot.docChanges().length === 0) return;
                try {
                    snapshot.docChanges().forEach((change) => fromVersionedPrivateDocument(change.doc));
                    onChange();
                } catch (error) {
                    onError(error);
                }
            }, onError);
        },
        async list() {
            const snapshot = await getDocsFromServer(records);
            return snapshot.docs.map(fromVersionedPrivateDocument);
        },
        async get(id) {
            validateId(id);
            const snapshot = await getDocFromServer(doc(records, id));
            return snapshot.exists() ? fromVersionedPrivateDocument(snapshot) : null;
        },
        async compareAndSet(id, expectedRevision, nextPayload) {
            validateId(id);
            if (expectedRevision !== null &&
                (typeof expectedRevision !== "string" || !revisionPattern.test(expectedRevision))) {
                throw new TypeError("The expected revision must be a UUID or null.");
            }
            const payload = nextPayload === null ? null : copyPrivateMindspaceEnvelope(nextPayload);
            if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== "function") {
                throw new Error("Secure random UUID generation is required for synchronization.");
            }
            const revision = globalThis.crypto.randomUUID();
            const reference = doc(records, id);

            return runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                const current = snapshot.exists() ? fromVersionedPrivateDocument(snapshot) : null;
                if ((current ? current.revision : null) !== expectedRevision) {
                    return { status: "account-changed", account: current };
                }
                if (current === null && payload === null) {
                    return { status: "saved", account: null };
                }
                if (current && revision === current.revision) {
                    throw new Error("Could not generate a new private MindSpace revision.");
                }
                transaction.set(reference, { revision, payload });
                return {
                    status: "saved",
                    account: { id, revision, payload }
                };
            });
        }
    };
}

export function createFirebasePrivateVaultRecoveryRepository({ firestore, uid }) {
    if (!firestore) throw new TypeError("A Firestore instance is required.");
    if (typeof uid !== "string" || uid.length === 0 || uid.includes("/")) {
        throw new TypeError("A valid authenticated user ID is required.");
    }
    const reference = doc(firestore, "users", uid, "privateVaults", "main");

    return {
        async get() {
            const snapshot = await getDocFromServer(reference);
            return snapshot.exists() ? fromVersionedPrivateVaultRecoveryDocument(snapshot) : null;
        },
        async compareAndSet(expectedRevision, nextVault) {
            if (expectedRevision !== null &&
                (typeof expectedRevision !== "string" || !revisionPattern.test(expectedRevision))) {
                throw new TypeError("The expected revision must be a UUID or null.");
            }
            const recoveryData = nextVault === null ? null : copyPrivateVaultRecoveryData(nextVault);
            if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== "function") {
                throw new Error("Secure random UUID generation is required for synchronization.");
            }
            const revision = globalThis.crypto.randomUUID();

            return runTransaction(firestore, async (transaction) => {
                const snapshot = await transaction.get(reference);
                const current = snapshot.exists()
                    ? fromVersionedPrivateVaultRecoveryDocument(snapshot)
                    : null;
                if ((current ? current.revision : null) !== expectedRevision) {
                    return { status: "account-changed", account: current };
                }
                if (current === null && recoveryData === null) {
                    return { status: "saved", account: null };
                }
                if (recoveryData === null) {
                    throw new TypeError("Private vault recovery data cannot be deleted.");
                }
                if (current && revision === current.revision) {
                    throw new Error("Could not generate a new private vault recovery revision.");
                }
                const account = { ...recoveryData, revision };
                transaction.set(reference, account);
                return { status: "saved", account };
            });
        }
    };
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

    async function compareAndSetPublicMindspace(id, expectedAccount, nextAccount) {
        ensureInitialized();
        if (typeof id !== "string" || id.length === 0 || id.includes("/")) {
            throw new TypeError("A valid MindSpace ID is required.");
        }
        const expected = expectedAccount === null ? null : copyPublicMindspace(expectedAccount);
        const next = nextAccount === null ? null : copyPublicMindspace(nextAccount);
        if ((expected && expected.id !== id) || (next && next.id !== id)) {
            throw new TypeError("The MindSpace versions must keep the requested ID.");
        }

        const reference = documentReference(id);
        const result = await runTransaction(firestore, async (transaction) => {
            const snapshot = await transaction.get(reference);
            const current = snapshot.exists() ? fromFirestoreDocument(snapshot) : null;
            if ((current === null) !== (expected === null) ||
                (current !== null && !hasSameFields(current, expected))) {
                return { status: "account-changed", account: current };
            }

            if (next === null) {
                if (current !== null) transaction.delete(reference);
            } else if (current === null || !hasSameFields(current, next)) {
                transaction.set(reference, toFirestoreData(next));
            }
            return { status: "saved", account: next };
        });

        if (result.status === "saved") {
            mindspaces = mindspaces.filter((item) => item.id !== id);
            if (next !== null) mindspaces.push(next);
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
        resolvePublicMindspaceConflict,
        compareAndSetPublicMindspace,
        replaceAll
    };
}
