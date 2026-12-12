import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import sdkConfig from "./firebase-web-config.json";

const firebaseConfig = {
    apiKey: sdkConfig.apiKey,
    authDomain: sdkConfig.authDomain,
    projectId: sdkConfig.projectId,
    appId: sdkConfig.appId,
    messagingSenderId: sdkConfig.messagingSenderId,
    storageBucket: sdkConfig.storageBucket
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);

export const useFirebaseEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true" ||
    (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS !== "false");

if (useFirebaseEmulators) {
    connectAuthEmulator(firebaseAuth, "http://127.0.0.1:9099", {
        disableWarnings: true
    });
}
