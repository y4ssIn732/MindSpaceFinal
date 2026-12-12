import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import {
    connectAuthEmulator,
    GoogleAuthProvider,
    inMemoryPersistence,
    initializeAuth,
    signInWithCredential,
    signInWithCustomToken,
    signOut
} from "firebase/auth";
import {
    connectFirestoreEmulator,
    doc,
    getDoc,
    getFirestore
} from "firebase/firestore";
import { createFirebaseMindspaceRepository } from "./mindspace-firestore-repository.js";

const projectId = "demo-mindspace";
const firebaseConfig = {
    apiKey: "demo-api-key",
    authDomain: "localhost",
    projectId
};
let app;
let auth;
let firestore;

function encodeJwtPart(value) {
    return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createEmulatorCustomToken(uid) {
    const now = Math.floor(Date.now() / 1000);
    const serviceAccount = "test-service-account@demo-mindspace.iam.gserviceaccount.com";
    return [
        encodeJwtPart({ alg: "RS256", typ: "JWT" }),
        encodeJwtPart({
            iss: serviceAccount,
            sub: serviceAccount,
            aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
            iat: now,
            exp: now + 3600,
            uid
        }),
        Buffer.from("emulator-only-invalid-signature").toString("base64url")
    ].join(".");
}

async function signInThroughEmulatorToken() {
    const seedCredential = GoogleAuthProvider.credential(JSON.stringify({
        sub: `test-${randomUUID()}`,
        email: `test-${randomUUID()}@example.com`,
        email_verified: true
    }));
    const seededUser = await signInWithCredential(auth, seedCredential);
    assert.equal(seededUser.user.emailVerified, true);
    const uid = seededUser.user.uid;
    const token = createEmulatorCustomToken(uid);
    await signOut(auth);
    const firstSignIn = await signInWithCustomToken(auth, token);
    assert.equal(firstSignIn.user.uid, uid);

    await signOut(auth);
    assert.equal(auth.currentUser, null);

    const secondSignIn = await signInWithCustomToken(auth, token);
    assert.equal(secondSignIn.user.uid, uid);
    return secondSignIn.user;
}

function isPermissionDenied(error) {
    return error.code === "permission-denied";
}

before(async () => {
    app = initializeApp(firebaseConfig, `mindspace-test-${randomUUID()}`);
    auth = initializeAuth(app, { persistence: inMemoryPersistence });
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });

    firestore = getFirestore(app);
    connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
});

after(async () => {
    if (auth && auth.currentUser) await signOut(auth);
    if (app) await deleteApp(app);
});

beforeEach(async () => {
    if (auth.currentUser) await signOut(auth);
});

test("signs in with an Auth emulator custom token and persists public data", async () => {
    const user = await signInThroughEmulatorToken();
    const repository = createFirebaseMindspaceRepository({
        firestore,
        uid: user.uid
    });

    assert.deepEqual(await repository.initialize(), []);
    assert.equal(await repository.get("not-created"), null);
    const firstMindspace = {
        id: "first",
        name: "First MindSpace",
        favorite: false,
        private: false,
        favoriteIcon: "heart",
        content: "<p>Public content</p>"
    };
    await repository.create(firstMindspace);
    assert.deepEqual(await repository.get(firstMindspace.id), firstMindspace);

    const storedDocument = await getDoc(doc(
        firestore,
        "users",
        user.uid,
        "mindspaces",
        firstMindspace.id
    ));
    assert.equal(storedDocument.exists(), true);
    assert.equal(Object.prototype.hasOwnProperty.call(storedDocument.data(), "id"), false);

    const updatedMindspace = { ...firstMindspace, name: "Updated MindSpace" };
    await repository.update(firstMindspace.id, updatedMindspace);
    const secondMindspace = {
        id: "second",
        name: "Second MindSpace",
        favorite: true,
        private: false
    };
    await repository.replaceAll([updatedMindspace, secondMindspace]);
    assert.deepEqual((await repository.list()).map((item) => item.id), ["first", "second"]);

    await repository.replaceAll([secondMindspace]);
    assert.equal(await repository.get(firstMindspace.id), null);
    assert.deepEqual((await repository.list()).map((item) => item.id), ["second"]);
    await repository.delete(secondMindspace.id);
    assert.deepEqual(await repository.list(), []);

    await signOut(auth);
    await assert.rejects(repository.list(), isPermissionDenied);
});

test("denies adapter access when authenticated as a different user", async () => {
    const owner = await signInThroughEmulatorToken();
    const ownerRepository = createFirebaseMindspaceRepository({
        firestore,
        uid: owner.uid
    });
    await ownerRepository.initialize();
    await ownerRepository.create({
        id: "owned",
        name: "Owner data",
        favorite: false,
        private: false
    });

    await signOut(auth);
    const otherUser = await signInThroughEmulatorToken();
    assert.notEqual(otherUser.uid, owner.uid);
    await assert.rejects(ownerRepository.list(), isPermissionDenied);
});

test("refuses private or unsupported records before sending them to Firestore", async () => {
    const user = await signInThroughEmulatorToken();
    const repository = createFirebaseMindspaceRepository({
        firestore,
        uid: user.uid
    });
    await repository.initialize();

    await assert.rejects(repository.create({
        id: "private",
        name: "Private MindSpace",
        favorite: false,
        private: true
    }), TypeError);
    await assert.rejects(repository.create({
        id: "legacy-secret",
        name: "Legacy record",
        favorite: false,
        private: false,
        privatePassword: "1234"
    }), TypeError);
    assert.deepEqual(await repository.list(), []);
});
