import { randomBytes, randomUUID, createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse
} from "@simplewebauthn/server";

initializeApp();

const db = getFirestore();
const auth = getAuth();
const challengeCollection = db.collection("webauthnChallenges");
const credentialCollection = db.collection("webauthnCredentials");
const accountCollection = db.collection("webauthnAccounts");
const challengeLifetimeMs = 5 * 60 * 1000;
const rateWindowMs = 15 * 60 * 1000;
const rateLimit = 12;
const invalidIdTokenCodes = new Set([
    "auth/argument-error",
    "auth/id-token-expired",
    "auth/id-token-revoked",
    "auth/invalid-id-token",
    "auth/user-disabled",
    "auth/user-not-found"
]);
const originSettings = new Map([
    ["http://localhost:5173", "localhost"],
    ["https://y4ssin732.github.io", "y4ssin732.github.io"]
]);

class AuthFlowError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function rejectRequest(message = "Unable to complete the passkey request.") {
    throw new AuthFlowError(400, message);
}

function rejectUnauthorized() {
    throw new AuthFlowError(401, "Sign in with a verified email before adding a passkey.");
}

function normalizeEmail(value) {
    if (typeof value !== "string") rejectRequest("Enter a valid email address.");
    const email = value.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        rejectRequest("Enter a valid email address.");
    }
    return email;
}

async function requireVerifiedUser(request) {
    const authorization = request.get("authorization");
    const match = typeof authorization === "string"
        ? /^Bearer ([^\s]+)$/.exec(authorization)
        : null;
    if (!match) rejectUnauthorized();

    let decodedToken;
    try {
        decodedToken = await auth.verifyIdToken(match[1], true);
    } catch (error) {
        if (error && invalidIdTokenCodes.has(error.code)) rejectUnauthorized();
        console.error("Firebase could not verify the passkey enrollment session.", error);
        throw error;
    }

    if (decodedToken.email_verified !== true || typeof decodedToken.email !== "string") {
        rejectUnauthorized();
    }
    return {
        uid: decodedToken.uid,
        email: normalizeEmail(decodedToken.email)
    };
}

function hashValue(value) {
    return createHash("sha256").update(value).digest("hex");
}

async function consumeRateLimit(bucket, value) {
    const now = Date.now();
    const ref = db.collection("webauthnRateLimits").doc(hashValue(`${bucket}:${value}`));

    await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const windowStartedAt = snapshot.exists ? snapshot.get("windowStartedAt") : 0;
        const count = snapshot.exists ? snapshot.get("count") : 0;

        if (now - windowStartedAt >= rateWindowMs) {
            transaction.set(ref, {
                count: 1,
                windowStartedAt: now,
                expiresAt: new Date(now + rateWindowMs)
            });
            return;
        }

        if (count >= rateLimit) {
            throw new AuthFlowError(429, "Too many attempts. Try again later.");
        }

        transaction.update(ref, {
            count: count + 1,
            expiresAt: new Date(windowStartedAt + rateWindowMs)
        });
    });
}

async function applyRateLimits(request, email) {
    const address = typeof request.ip === "string" ? request.ip : "unknown";
    await consumeRateLimit("ip", address);
    await consumeRateLimit("email", email);
}

async function saveChallenge(type, fields, challenge) {
    const flowId = randomUUID();
    const now = Date.now();
    await challengeCollection.doc(flowId).create({
        type,
        ...fields,
        challenge,
        createdAt: now,
        expiresAt: Timestamp.fromMillis(now + challengeLifetimeMs)
    });
    return flowId;
}

async function consumeChallenge(flowId, type) {
    if (typeof flowId !== "string" || !/^[0-9a-f-]{36}$/i.test(flowId)) {
        rejectRequest();
    }

    const ref = challengeCollection.doc(flowId);
    return db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) rejectRequest();

        const challenge = snapshot.data();
        transaction.delete(ref);
        if (challenge.type !== type || challenge.expiresAt.toMillis() <= Date.now()) {
            rejectRequest();
        }
        return challenge;
    });
}

async function makeCustomToken(uid) {
    if (process.env.FUNCTIONS_EMULATOR === "true") {
        if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
            throw new Error("The functions emulator must not mint local tokens without the Auth emulator.");
        }
        const projectId = process.env.GCLOUD_PROJECT || "mindspace-beta-6099c";
        const serviceAccount = `emulator@${projectId}.iam.gserviceaccount.com`;
        const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
        const now = Math.floor(Date.now() / 1000);
        return [
            encode({ alg: "RS256", typ: "JWT" }),
            encode({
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

    return auth.createCustomToken(uid);
}

function publicCredential(credential) {
    return {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey, "base64url"),
        counter: credential.counter,
        transports: credential.transports
    };
}

async function createRegistrationOptions(request, response, rpId) {
    const user = await requireVerifiedUser(request);
    const { email, uid } = user;
    await applyRateLimits(request, email);

    const accountRef = accountCollection.doc(uid);
    const userHandle = await db.runTransaction(async (transaction) => {
        const accountSnapshot = await transaction.get(accountRef);
        if (accountSnapshot.exists) {
            const existingHandle = accountSnapshot.get("userHandle");
            if (typeof existingHandle !== "string") {
                throw new Error("The WebAuthn account record is invalid.");
            }
            return existingHandle;
        }

        const newHandle = randomBytes(32).toString("base64url");
        transaction.create(accountRef, {
            userHandle: newHandle,
            createdAt: FieldValue.serverTimestamp()
        });
        return newHandle;
    });
    const existingCredentials = await credentialCollection.where("uid", "==", uid).get();
    const options = await generateRegistrationOptions({
        rpName: "MindSpace",
        rpID: rpId,
        userID: Buffer.from(userHandle, "base64url"),
        userName: email,
        userDisplayName: email,
        attestationType: "none",
        excludeCredentials: existingCredentials.docs.map((document) => ({
            id: document.id,
            transports: document.get("transports") || []
        })),
        authenticatorSelection: {
            residentKey: "required",
            userVerification: "required"
        },
        supportedAlgorithmIDs: [-7, -257]
    });
    const flowId = await saveChallenge("register", {
        userId: uid,
        userHandle
    }, options.challenge);

    response.status(200).json({ flowId, options });
}

async function verifyRegistration(request, response, origin, rpId) {
    const { flowId, credential } = request.body;
    if (!credential || typeof credential !== "object" || Array.isArray(credential)) {
        rejectRequest();
    }

    const user = await requireVerifiedUser(request);
    const challenge = await consumeChallenge(flowId, "register");
    if (challenge.userId !== user.uid) rejectUnauthorized();
    let verification;
    try {
        verification = await verifyRegistrationResponse({
            response: credential,
            expectedChallenge: challenge.challenge,
            expectedOrigin: origin,
            expectedRPID: rpId,
            requireUserVerification: true
        });
    } catch (error) {
        console.warn("Passkey registration response was rejected.", error);
        rejectRequest();
    }

    if (!verification.verified || !verification.registrationInfo) rejectRequest();
    const {
        credential: registeredCredential,
        credentialDeviceType,
        credentialBackedUp
    } = verification.registrationInfo;
    const credentialRef = credentialCollection.doc(registeredCredential.id);
    if ((await credentialRef.get()).exists) rejectRequest();

    await db.runTransaction(async (transaction) => {
        const [existingCredential, accountSnapshot] = await Promise.all([
            transaction.get(credentialRef),
            transaction.get(accountCollection.doc(challenge.userId))
        ]);
        if (existingCredential.exists ||
            !accountSnapshot.exists ||
            accountSnapshot.get("userHandle") !== challenge.userHandle) {
            rejectRequest();
        }
        transaction.create(credentialRef, {
            uid: challenge.userId,
            publicKey: Buffer.from(registeredCredential.publicKey).toString("base64url"),
            counter: registeredCredential.counter,
            transports: registeredCredential.transports || [],
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp,
            createdAt: FieldValue.serverTimestamp()
        });
    });

    response.status(200).json({ verified: true });
}

async function createAuthenticationOptions(request, response, rpId) {
    const email = normalizeEmail(request.body.email);
    await applyRateLimits(request, email);

    let user;
    try {
        user = await auth.getUserByEmail(email);
    } catch (error) {
        if (error.code === "auth/user-not-found") rejectRequest("Unable to sign in with that email and passkey.");
        throw error;
    }
    if (user.disabled || !user.emailVerified) {
        rejectRequest("Unable to sign in with that email and passkey.");
    }

    const snapshot = await credentialCollection.where("uid", "==", user.uid).get();
    if (snapshot.empty) rejectRequest("Unable to sign in with that email and passkey.");
    const credentials = snapshot.docs.map((document) => ({
        id: document.id,
        transports: document.get("transports") || []
    }));
    const options = await generateAuthenticationOptions({
        rpID: rpId,
        userVerification: "required",
        allowCredentials: credentials
    });
    const flowId = await saveChallenge("authenticate", {
        userId: user.uid,
        credentialIds: credentials.map(({ id }) => id)
    }, options.challenge);

    response.status(200).json({ flowId, options });
}

async function verifyAuthentication(request, response, origin, rpId) {
    const { flowId, credential } = request.body;
    if (!credential || typeof credential !== "object" || Array.isArray(credential) ||
        typeof credential.id !== "string") {
        rejectRequest();
    }

    const challenge = await consumeChallenge(flowId, "authenticate");
    if (!challenge.credentialIds.includes(credential.id)) rejectRequest();
    const credentialRef = credentialCollection.doc(credential.id);
    const credentialSnapshot = await credentialRef.get();
    if (!credentialSnapshot.exists || credentialSnapshot.get("uid") !== challenge.userId) {
        rejectRequest();
    }
    const storedCredential = credentialSnapshot.data();

    let verification;
    try {
        verification = await verifyAuthenticationResponse({
            response: credential,
            expectedChallenge: challenge.challenge,
            expectedOrigin: origin,
            expectedRPID: rpId,
            credential: publicCredential({
                id: credentialSnapshot.id,
                publicKey: storedCredential.publicKey,
                counter: storedCredential.counter,
                transports: storedCredential.transports
            }),
            requireUserVerification: true
        });
    } catch (error) {
        console.warn("Passkey authentication response was rejected.", error);
        rejectRequest("Unable to sign in with that email and passkey.");
    }

    if (!verification.verified) rejectRequest("Unable to sign in with that email and passkey.");
    await db.runTransaction(async (transaction) => {
        const currentCredential = await transaction.get(credentialRef);
        if (!currentCredential.exists ||
            currentCredential.get("uid") !== challenge.userId ||
            currentCredential.get("counter") !== storedCredential.counter) {
            rejectRequest("Unable to sign in with that email and passkey.");
        }
        transaction.update(credentialRef, {
            counter: verification.authenticationInfo.newCounter,
            updatedAt: FieldValue.serverTimestamp()
        });
    });

    response.status(200).json({
        customToken: await makeCustomToken(challenge.userId)
    });
}

export const webauthnApi = onRequest(
    { region: "europe-west3", cors: false, timeoutSeconds: 30, memory: "512MiB" },
    async (request, response) => {
        const origin = request.get("origin");
        const rpId = originSettings.get(origin);
        if (!rpId) {
            response.status(403).json({ error: "This site is not allowed to use account sign-in." });
            return;
        }

        response.set("Access-Control-Allow-Origin", origin);
        response.set("Vary", "Origin");
        response.set("Access-Control-Allow-Methods", "POST, OPTIONS");
        response.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
        response.set("Access-Control-Max-Age", "600");
        response.set("Cache-Control", "no-store");

        if (request.method === "OPTIONS") {
            response.status(204).send("");
            return;
        }
        if (request.method !== "POST") {
            response.status(405).json({ error: "Use POST for this request." });
            return;
        }
        if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
            response.status(400).json({ error: "A JSON request body is required." });
            return;
        }

        try {
            const path = request.path.replace(/\/+$/, "");
            if (path === "/register/options") {
                await createRegistrationOptions(request, response, rpId);
            } else if (path === "/register/verify") {
                await verifyRegistration(request, response, origin, rpId);
            } else if (path === "/login/options") {
                await createAuthenticationOptions(request, response, rpId);
            } else if (path === "/login/verify") {
                await verifyAuthentication(request, response, origin, rpId);
            } else {
                response.status(404).json({ error: "Unknown passkey request." });
            }
        } catch (error) {
            if (error instanceof AuthFlowError) {
                response.status(error.status).json({ error: error.message });
                return;
            }
            console.error("Passkey request failed.", error);
            response.status(500).json({ error: "The passkey request could not be completed." });
        }
    }
);
