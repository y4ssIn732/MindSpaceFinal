import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { firebaseApp, useFirebaseEmulators } from "./firebase-auth-client.js";
import { createFirebaseMindspaceRepository } from "./mindspace-firestore-repository.js";

let firestore;

export function createAccountMindspaceRepository(uid) {
    if (!firestore) {
        firestore = getFirestore(firebaseApp);
        if (useFirebaseEmulators) connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
    }
    return createFirebaseMindspaceRepository({ firestore, uid });
}
