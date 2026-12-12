import { randomBytes, randomUUID, createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse
} from "@simplewebauthn/server";
import {
    createEmailCode,
    createEmailCodeDigest,
    createEmailCodeDocumentId,
    createEmailCodeMessage,
    emailCodeAttemptLimit,
    emailCodeLifetimeMs,
    emailCodeMatches,
    isEmailCode
} from "./email-otp.js";

initializeApp();

const db = getFirestore();
const auth = getAuth();
const challengeCollection = db.collection("webauthnChallenges");
const credentialCollection = db.collection("webauthnCredentials");
const accountCollection = db.collection("webauthnAccounts");
const emailCodeCollection = db.collection("emailVerificationCodes");
const resendApiKey = defineSecret("RESEND_API_KEY");
const emailFrom = defineSecret("EMAIL_FROM");
const emailOtpHmacSecret = defineSecret("EMAIL_OTP_HMAC_SECRET");
const challengeLifetimeMs = 5 * 60 * 1000;
const rateWindowMs = 15 * 60 * 1000;
const rateLimit = 12;
const emailCodeSendIpLimit = 6;
const emailCodeSendAddressLimit = 3;
const emailCodeVerifyIpLimit = 20;
const emailCodeVerifyAddressLimit = 10;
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

async function consumeRateLimit(bucket, value, maxCount = rateLimit) {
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

        if (count >= maxCount) {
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

async function applyEmailCodeRateLimits(request, email, action) {
    const address = typeof request.ip === "string" ? request.ip : "unknown";
    const isSend = action === "send";
    await consumeRateLimit(
        `email-code-${action}-ip`,
        address,
        isSend ? emailCodeSendIpLimit : emailCodeVerifyIpLimit
    );
    await consumeRateLimit(
        `email-code-${action}-address`,
        email,
        isSend ? emailCodeSendAddressLimit : emailCodeVerifyAddressLimit
    );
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

async function sendEmailCode(request, response) {
    const email = normalizeEmail(request.body.email);
    await applyEmailCodeRateLimits(request, email, "send");

    const hmacSecret = emailOtpHmacSecret.value();
    const apiKey = resendApiKey.value();
    const from = emailFrom.value().trim();
    if (!from) throw new Error("The MindSpace email sender is not configured.");

    const code = createEmailCode();
    const salt = randomBytes(16).toString("base64url");
    const documentId = createEmailCodeDocumentId(email, hmacSecret);
    const codeRef = emailCodeCollection.doc(documentId);
    const codeHash = createEmailCodeDigest(email, code, salt, hmacSecret);
    await codeRef.set({
        codeHash,
        salt,
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + emailCodeLifetimeMs)
    });

    try {
        const mail = createEmailCodeMessage(code);
        const mailResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from,
                to: [email],
                subject: mail.subject,
                text: mail.text
            })
        });
        if (!mailResponse.ok) {
            throw new Error(`Resend rejected the verification email with status ${mailResponse.status}.`);
        }
    } catch (error) {
        await db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(codeRef);
            if (snapshot.exists && snapshot.get("codeHash") === codeHash) {
                transaction.delete(codeRef);
            }
        });
        throw error;
    }

    response.status(200).json({ sent: true });
}

async function consumeEmailCode(email, code, hmacSecret) {
    const documentId = createEmailCodeDocumentId(email, hmacSecret);
    const codeRef = emailCodeCollection.doc(documentId);
    return db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(codeRef);
        if (!snapshot.exists) return false;

        const record = snapshot.data();
        if (!record ||
            !(record.expiresAt instanceof Timestamp) ||
            record.expiresAt.toMillis() <= Date.now() ||
            !Number.isInteger(record.attempts) ||
            typeof record.salt !== "string" ||
            typeof record.codeHash !== "string") {
            transaction.delete(codeRef);
            return false;
        }

        if (emailCodeMatches(email, code, record.salt, record.codeHash, hmacSecret)) {
            transaction.delete(codeRef);
            return true;
        }

        if (record.attempts + 1 >= emailCodeAttemptLimit) {
            transaction.delete(codeRef);
        } else {
            transaction.update(codeRef, { attempts: record.attempts + 1 });
        }
        return false;
    });
}

async function getOrCreateVerifiedUser(email) {
    let user;
    try {
        user = await auth.getUserByEmail(email);
    } catch (error) {
        if (error && error.code === "auth/user-not-found") {
            return auth.createUser({ email, emailVerified: true });
        }
        throw error;
    }

    if (user.disabled) rejectRequest("Unable to sign in with that email and code.");
    if (!user.emailVerified) {
        user = await auth.updateUser(user.uid, { emailVerified: true });
    }
    return user;
}

async function verifyEmailCode(request, response) {
    const email = normalizeEmail(request.body.email);
    const { code } = request.body;
    if (!isEmailCode(code)) rejectRequest("Enter the six-digit code from your email.");
    await applyEmailCodeRateLimits(request, email, "verify");

    const hmacSecret = emailOtpHmacSecret.value();
    if (!(await consumeEmailCode(email, code, hmacSecret))) {
        rejectRequest("The code is invalid or expired. Request a new code and try again.");
    }

    const user = await getOrCreateVerifiedUser(email);
    response.status(200).json({
        customToken: await makeCustomToken(user.uid),
        verified: true
    });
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
        extensions: { prf: {} },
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
    {
        region: "europe-west3",
        cors: false,
        timeoutSeconds: 30,
        memory: "512MiB",
        secrets: [resendApiKey, emailFrom, emailOtpHmacSecret]
    },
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
            if (path === "/email/send-code") {
                await sendEmailCode(request, response);
            } else if (path === "/email/verify-code") {
                await verifyEmailCode(request, response);
            } else if (path === "/register/options") {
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
            console.error("Account request failed.", error);
            response.status(500).json({ error: "The account request could not be completed." });
        }
    }
);
