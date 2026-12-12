import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const apiUrl = "http://127.0.0.1:5001/mindspace-beta-6099c/europe-west3/webauthnApi";
const allowedOrigin = "http://localhost:5173";

async function post(path, body, origin = allowedOrigin, idToken) {
    const headers = {
        "Content-Type": "application/json",
        Origin: origin
    };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    return fetch(`${apiUrl}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body)
    });
}

async function readJson(response) {
    return response.json();
}

async function createUserToken(emailVerified) {
    const email = `passkey-${randomUUID()}@example.com`;
    const password = `Test-${randomUUID()}-Pass`;
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
    process.env.GCLOUD_PROJECT ||= "mindspace-beta-6099c";
    const adminApp = initializeApp(
        { projectId: "mindspace-beta-6099c" },
        `passkey-test-${randomUUID()}`
    );
    await getAuth(adminApp).createUser({ email, password, emailVerified });

    const emulatorUrl = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
    const apiKey = "demo-api-key";
    const signInResponse = await fetch(`${emulatorUrl}/accounts:signInWithPassword?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email,
            password,
            returnSecureToken: true
        })
    });
    assert.equal(signInResponse.status, 200);
    return (await readJson(signInResponse)).idToken;
}

async function createVerifiedUserToken() {
    return createUserToken(true);
}

test("allows only the configured site origin", async () => {
    const response = await post("/register/options", { email: "tester@example.com" }, "https://attacker.example");
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("handles preflight and rejects unsupported methods", async () => {
    const preflight = await fetch(`${apiUrl}/login/options`, {
        method: "OPTIONS",
        headers: {
            Origin: allowedOrigin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type"
        }
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), allowedOrigin);
    assert.match(preflight.headers.get("access-control-allow-headers"), /Authorization/i);

    const getResponse = await fetch(`${apiUrl}/login/options`, {
        headers: { Origin: allowedOrigin }
    });
    assert.equal(getResponse.status, 405);
});

test("rejects malformed registration input without creating a challenge", async () => {
    const response = await post("/login/options", { email: "not-an-email" });
    assert.equal(response.status, 400);
    assert.equal((await readJson(response)).error, "Enter a valid email address.");
});

test("rejects malformed email-code requests before sending or verifying", async () => {
    const invalidEmail = await post("/email/send-code", { email: "not-an-email" });
    assert.equal(invalidEmail.status, 400);
    assert.equal((await readJson(invalidEmail)).error, "Enter a valid email address.");

    const invalidCode = await post("/email/verify-code", {
        email: "tester@example.com",
        code: "12x456"
    });
    assert.equal(invalidCode.status, 400);
    assert.equal((await readJson(invalidCode)).error, "Enter the six-digit code from your email.");
});

test("requires a verified email before passkey enrollment", async () => {
    const response = await post("/register/options", {});
    assert.equal(response.status, 401);

    const unverifiedToken = await createUserToken(false);
    const unverifiedResponse = await post("/register/options", {}, allowedOrigin, unverifiedToken);
    assert.equal(unverifiedResponse.status, 401);
});

test("creates passkey options for a verified user and consumes a challenge only once", async () => {
    const idToken = await createVerifiedUserToken();
    const optionsResponse = await post("/register/options", {}, allowedOrigin, idToken);
    const optionsResult = await readJson(optionsResponse);
    assert.equal(optionsResponse.status, 200, JSON.stringify(optionsResult));
    const { flowId, options } = optionsResult;
    assert.match(flowId, /^[0-9a-f-]{36}$/i);
    assert.equal(options.rp.id, "localhost");
    assert.equal(options.authenticatorSelection.residentKey, "required");
    assert.equal(options.authenticatorSelection.userVerification, "required");
    assert.deepEqual(options.extensions, { prf: {}, credProps: true });
    assert.notEqual(options.user.id, idToken);

    const invalidCredential = { id: "invalid", response: {} };
    const firstAttempt = await post("/register/verify", {
        flowId,
        credential: invalidCredential
    }, allowedOrigin, idToken);
    const replayAttempt = await post("/register/verify", {
        flowId,
        credential: invalidCredential
    }, allowedOrigin, idToken);
    assert.equal(firstAttempt.status, 400);
    assert.equal(replayAttempt.status, 400);
});
