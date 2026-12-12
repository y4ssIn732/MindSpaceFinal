import {
    onAuthStateChanged,
    isSignInWithEmailLink,
    sendSignInLinkToEmail,
    signInWithCustomToken,
    signInWithEmailLink,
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

export function createAccountAuth({ dialog, openDialog }) {
    const emailInput = getEmailInput();
    const actionPanel = document.getElementById("account-auth-actions");
    const sessionPanel = document.getElementById("account-auth-session");
    const status = document.getElementById("account-auth-status");
    const emailLabel = document.getElementById("account-auth-email-label");
    const emailLinkButton = document.getElementById("account-auth-email-link");
    const finishEmailLinkButton = document.getElementById("account-auth-finish-email-link");
    const registerButton = document.getElementById("account-auth-register");
    const signInButton = document.getElementById("account-auth-sign-in");
    const signOutButton = document.getElementById("account-auth-sign-out");
    const actionButtons = [
        emailLinkButton,
        finishEmailLinkButton,
        registerButton,
        signInButton,
        signOutButton
    ];

    let renderedUid;

    function renderUser(user) {
        const uid = user ? user.uid : null;
        const userChanged = uid !== renderedUid;
        renderedUid = uid;
        const pendingEmailLink = isSignInWithEmailLink(firebaseAuth, window.location.href);
        const signedIn = Boolean(user) && !pendingEmailLink;
        actionPanel.hidden = signedIn;
        sessionPanel.hidden = !signedIn;
        emailInput.disabled = signedIn;
        finishEmailLinkButton.hidden = !pendingEmailLink;

        if (pendingEmailLink) {
            emailInput.disabled = false;
            status.textContent = "Enter the email address that received the link, then complete sign-in.";
            return;
        }
        if (!user) {
            if (userChanged) status.textContent = "Not signed in. Your MindSpaces remain on this device.";
            return;
        }

        emailLabel.textContent = user.email || "Signed in with passkey.";
        registerButton.hidden = !user.emailVerified;
        if (userChanged) {
            status.textContent = user.emailVerified
                ? "Email verified. Add a passkey for future sign-ins. Cloud sync is not connected yet."
                : "Email is not verified. Sign out and use an email sign-in link.";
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

    async function sendEmailLink() {
        const email = emailInput.value.trim();
        if (!emailInput.reportValidity()) return;
        await sendSignInLinkToEmail(firebaseAuth, email, {
            url: `${window.location.origin}${window.location.pathname}`,
            handleCodeInApp: true
        });
        status.textContent = "Email sign-in link sent. Open it, then return here to finish sign-in.";
    }

    async function finishEmailLinkSignIn() {
        const email = emailInput.value.trim();
        if (!emailInput.reportValidity()) return;
        await signInWithEmailLink(firebaseAuth, email, window.location.href);
        window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${window.location.hash}`
        );
        renderUser(firebaseAuth.currentUser);
        status.textContent = "Email verified and signed in. Add a passkey for future sign-ins.";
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

    emailLinkButton.addEventListener("click", () => runAction(sendEmailLink));
    finishEmailLinkButton.addEventListener("click", () => runAction(finishEmailLinkSignIn));
    registerButton.addEventListener("click", () => runAction(() => runPasskeyFlow("register")));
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

    return {
        open() {
            renderUser(firebaseAuth.currentUser);
            openDialog(dialog);
        }
    };
}
