import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { firebaseApp, useFirebaseEmulators } from "./firebase-auth-client.js";
export { firebaseApp, firebaseAuth } from "./firebase-auth-client.js";
export const firestore = getFirestore(firebaseApp);

if (useFirebaseEmulators) {
    connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
}
