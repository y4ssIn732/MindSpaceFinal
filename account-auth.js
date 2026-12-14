import {
    onAuthStateChanged,
    signInWithCustomToken,
    signOut
} from "firebase/auth";
import { firebaseApp, firebaseAuth } from "./firebase-auth-client.js";

const apiBaseUrl = import.meta.env.DEV
    ? `http://127.0.0.1:5001/${firebaseApp.options.projectId}/europe-west3/webauthnApi`
    : `https://europe-west3-${firebaseApp.options.projectId}.cloudfunctions.net/webauthnApi`;

async function requestApi(path, body) {
    const headers = { "Content-Type": "application/json" };
    if (path.startsWith("/register/")) {
        const user = firebaseAuth.currentUser;
        if (!user || !user.emailVerified) {
            throw new Error("Verify your email before adding a passkey.");
        }
        headers.Authorization = `Bearer ${await user.getIdToken()}`;
    }

    const response = await fetch(`${apiBaseUrl}${path}`, {
        method: "POST",
        headers,
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify(body)
    });

    let result;
    try {
        result = await response.json();
    } catch (error) {
        throw new Error("The account service returned an invalid response.", { cause: error });
    }
    if (!response.ok) {
        throw new Error(typeof result.error === "string"
            ? result.error
            : "The account service could not complete the request.");
    }
    return result;
}

function getEmailInput() {
    const input = document.getElementById("account-auth-email");
    if (!(input instanceof HTMLInputElement)) throw new Error("Account email input is unavailable.");
    return input;
}

export function createAccountAuth({ dialog, openDialog, copyLocalMindspaces }) {
    const emailInput = getEmailInput();
    const actionPanel = document.getElementById("account-auth-actions");
    const sessionPanel = document.getElementById("account-auth-session");
    const status = document.getElementById("account-auth-status");
    const emailLabel = document.getElementById("account-auth-email-label");
    const emailCodeButton = document.getElementById("account-auth-email-code");
    const emailCodeLabel = document.getElementById("account-auth-code-label");
    const emailCodeInput = document.getElementById("account-auth-code");
    const verifyEmailCodeButton = document.getElementById("account-auth-verify-email-code");
    const registerButton = document.getElementById("account-auth-register");
    const importButton = document.getElementById("account-auth-import");
    const signInButton = document.getElementById("account-auth-sign-in");
    const signOutButton = document.getElementById("account-auth-sign-out");
    const actionButtons = [
        emailCodeButton,
        verifyEmailCodeButton,
        registerButton,
        importButton,
        signInButton,
        signOutButton
    ];

    let renderedUid;
    let emailCodeSent = false;

    function renderUser(user) {
        const uid = user ? user.uid : null;
        const userChanged = uid !== renderedUid;
        renderedUid = uid;
        const signedIn = Boolean(user) && user.emailVerified;
        actionPanel.hidden = signedIn;
        sessionPanel.hidden = !signedIn;
        emailInput.disabled = signedIn;
        emailCodeLabel.hidden = !emailCodeSent;
        verifyEmailCodeButton.hidden = !emailCodeSent;
        if (!user) {
            if (userChanged) status.textContent = "Not signed in. Your MindSpaces remain on this device.";
            return;
        }

        if (!signedIn) {
            if (user.email && !emailInput.value) emailInput.value = user.email;
            status.textContent = "Verify your email address with a one-time code to continue.";
            return;
        }

        emailLabel.textContent = user.email || "Signed in with passkey.";
        registerButton.hidden = !user.emailVerified;
        if (userChanged) {
            status.textContent = "Email verified. You can copy local MindSpaces to your account. Automatic sync is not connected.";
        }
    }

    function setBusy(busy) {
        for (const button of actionButtons) button.disabled = busy;
    }

    function showOperationError(error) {
        console.error("Account authentication request failed.", error);
        if (error && (error.name === "NotAllowedError" || error.name === "AbortError")) {
            status.textContent = "The passkey request was cancelled or could not be completed.";
        } else if (error && error.code === "auth/too-many-requests") {
            status.textContent = "Too many attempts. Please wait and try again.";
        } else if (error && [
            "auth/operation-not-allowed",
            "auth/unauthorized-continue-uri",
            "auth/invalid-continue-uri"
        ].includes(error.code)) {
            status.textContent = "Email sign-in is not enabled for this site. Check Firebase Auth settings and authorized domains.";
        } else {
            status.textContent = error instanceof Error
                ? error.message
                : "The account request could not be completed.";
        }
    }

    async function runPasskeyFlow(flow) {
        if (!window.isSecureContext) {
            throw new Error("Passkeys require a supported browser and a secure connection.");
        }
        const webAuthn = await import("@simplewebauthn/browser");
        if (!webAuthn.browserSupportsWebAuthn()) {
            throw new Error("Passkeys require a supported browser and a secure connection.");
        }

        const register = flow === "register";
        const prefix = register ? "/register" : "/login";
        const email = emailInput.value.trim();
        if (!register && !emailInput.reportValidity()) return;
        const { flowId, options } = await requestApi(
            `${prefix}/options`,
            register ? {} : { email }
        );
        const credential = register
            ? await webAuthn.startRegistration({ optionsJSON: options })
            : await webAuthn.startAuthentication({ optionsJSON: options });
        const result = await requestApi(`${prefix}/verify`, { flowId, credential });
        if (register) {
            if (result.verified !== true) throw new Error("The account service could not add this passkey.");
            status.textContent = "Passkey added. You can use it for future sign-ins.";
            return;
        }
        if (typeof result.customToken !== "string" || result.customToken.length === 0) {
            throw new Error("The account service did not return a sign-in token.");
        }
        await signInWithCustomToken(firebaseAuth, result.customToken);
    }

    async function authenticateForPrivateVault(prfSalt) {
        const user = firebaseAuth.currentUser;
        if (!user || !user.emailVerified || !user.email) {
            open();
            throw new Error("Sign in with your verified email before opening a private MindSpace.");
        }

        if (!window.isSecureContext) {
            throw new Error("Private MindSpaces require a supported authenticator and a secure connection.");
        }
        const webAuthn = await import("@simplewebauthn/browser");
        if (!webAuthn.browserSupportsWebAuthn()) {
            throw new Error("This browser does not support device authentication for private MindSpaces.");
        }

        let flow;
        try {
            flow = await requestApi("/login/options", { email: user.email });
        } catch (error) {
            if (error instanceof Error && error.message === "Unable to sign in with that email and passkey.") {
                throw new Error(
                    "Add a passkey in Account & Sync before unlocking private MindSpaces.",
                    { cause: error }
                );
            }
            throw error;
        }
        const { flowId, options } = flow;
        options.extensions = {
            ...options.extensions,
            prf: {
                eval: {
                    first: webAuthn.base64URLStringToBuffer(prfSalt)
                }
            }
        };
        const credential = await webAuthn.startAuthentication({ optionsJSON: options });
        const prfResult = credential.clientExtensionResults?.prf?.results?.first;
        const prfOutput = prfResult instanceof ArrayBuffer
            ? new Uint8Array(prfResult)
            : ArrayBuffer.isView(prfResult)
                ? new Uint8Array(prfResult.buffer, prfResult.byteOffset, prfResult.byteLength)
                : null;
        const serverCredential = {
            id: credential.id,
            rawId: credential.rawId,
            response: credential.response,
            type: credential.type
        };
        const result = await requestApi("/login/verify", { flowId, credential: serverCredential });
        if (typeof result.customToken !== "string" || result.customToken.length === 0) {
            throw new Error("The account service did not return a sign-in token.");
        }
        const signedInUser = await signInWithCustomToken(firebaseAuth, result.customToken);
        return {
            credentialId: credential.id,
            prfOutput,
            uid: signedInUser.user.uid
        };
    }

    async function sendEmailCode() {
        const email = emailInput.value.trim();
        if (!emailInput.reportValidity()) return;
        await requestApi("/email/send-code", { email });
        emailCodeSent = true;
        emailCodeLabel.hidden = false;
        verifyEmailCodeButton.hidden = false;
        emailCodeInput.focus();
        status.textContent = `A one-time code was sent to ${email}. Enter it here to verify your email and sign in; requesting another code invalidates this one.`;
    }

    async function verifyEmailCode() {
        const email = emailInput.value.trim();
        if (!emailInput.reportValidity()) return;
        const code = emailCodeInput.value.trim();
        if (!/^\d{6}$/.test(code)) {
            status.textContent = "Enter the six-digit code from your email.";
            emailCodeInput.focus();
            return;
        }
        const result = await requestApi("/email/verify-code", { email, code });
        if (typeof result.customToken !== "string" || result.customToken.length === 0) {
            throw new Error("The account service did not return a sign-in token.");
        }
        await signInWithCustomToken(firebaseAuth, result.customToken);
        emailCodeSent = false;
        emailCodeInput.value = "";
        emailCodeLabel.hidden = true;
        verifyEmailCodeButton.hidden = true;
        renderUser(firebaseAuth.currentUser);
        status.textContent = "Email verified and signed in. You can add a passkey for future sign-ins.";
    }

    async function runAction(action) {
        setBusy(true);
        try {
            await action();
        } catch (error) {
            showOperationError(error);
        } finally {
            setBusy(false);
        }
    }

    emailCodeButton.addEventListener("click", () => runAction(sendEmailCode));
    verifyEmailCodeButton.addEventListener("click", () => runAction(verifyEmailCode));
    emailInput.addEventListener("input", () => {
        if (!emailCodeSent) return;
        emailCodeSent = false;
        emailCodeInput.value = "";
        emailCodeLabel.hidden = true;
        verifyEmailCodeButton.hidden = true;
        status.textContent = "";
    });
    registerButton.addEventListener("click", () => runAction(() => runPasskeyFlow("register")));
    importButton.addEventListener("click", () => runAction(async () => {
        const user = firebaseAuth.currentUser;
        if (!user || !user.emailVerified || !user.email) {
            throw new Error("Sign in with a verified email before copying MindSpaces.");
        }
        await copyLocalMindspaces(user, () => firebaseAuth.currentUser === user);
    }));
    signInButton.addEventListener("click", () => runAction(() => runPasskeyFlow("login")));
    signOutButton.addEventListener("click", () => runAction(() => signOut(firebaseAuth)));

    onAuthStateChanged(
        firebaseAuth,
        renderUser,
        (error) => {
            console.error("Could not read the Firebase Auth session.", error);
            status.textContent = "Account status could not be loaded.";
        }
    );

    function open() {
        renderUser(firebaseAuth.currentUser);
        openDialog(dialog);
    }

    return {
        open,
        authenticateForPrivateVault
    };
}
