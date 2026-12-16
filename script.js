import { createLocalMindspaceRepository, LocalMindspacesChangedError } from "./mindspace-repository.js";
import { createAccountLocalStorage } from "./account-local-storage.js";
import { acquireMindspaceEditorAccess } from "./mindspace-editor-access.js";
import { createWebsiteSync } from "./website-sync.js";
import {
    createPrfSalt,
    createPrivateVaultFromRecoveryRecord,
    createPrivateVaultRepository,
    createRecoveryKey,
    createVaultKey,
    decryptVaultContent,
    decryptPrivateMindspaceEnvelope,
    encryptVaultContent,
    encryptPrivateMindspaceEnvelope,
    isValidPrivateVault,
    isValidPrivateMindspaceEnvelope,
    unwrapVaultKeyWithPasskey,
    unwrapVaultKeyWithRecoveryKey,
    wrapVaultKeyWithPasskey,
    wrapVaultKeyWithRecoveryKey
} from "./private-vault.js";

const themeToggle = document.getElementById("theme-toggle");
const accountGate = document.getElementById("account-gate");
const accountGateStatus = document.getElementById("account-gate-status");
const accountGateSignIn = document.getElementById("account-gate-sign-in");
const accountGateRetry = document.getElementById("account-gate-retry");
const themeIcon = themeToggle.querySelector("i");
const isDarkModeOnLoad = localStorage.getItem("theme") === "dark";
const addControl = document.querySelector(".add-control");
const addButton = document.getElementById("add-button");
const nameInput = document.getElementById("name-input");
const main = document.querySelector("main");
const recentMindspaces = document.getElementById("recent-mindspaces");
const recentMindspacesToggle = document.getElementById("recent-mindspaces-toggle");
const sidebarRecentPage = document.getElementById("sidebar-recent-page");
const sidebarRecentBack = document.getElementById("sidebar-recent-back");
const recentMindspaceList = document.getElementById("sidebar-recent-list");
const mainNavigationPage = document.getElementById("main-navigation-page");
const sidebarSettingsPage = document.getElementById("sidebar-settings-page");
const sidebarSettingsToggle = document.getElementById("sidebar-settings-toggle");
const sidebarSettingsBack = document.getElementById("sidebar-settings-back");
const accountSyncStatus = document.getElementById("account-sync-status");
const accountSyncReview = document.getElementById("account-sync-review");
const accountPasskeyAction = document.getElementById("account-passkey-action");
const accountRecoverySetupPreview = document.getElementById("account-recovery-setup-preview");
const accountRecoveryRestorePreview = document.getElementById("account-recovery-restore-preview");
const accountPrfPreview = document.getElementById("account-prf-preview");
const accountPrfPreviewLabel = document.getElementById("account-prf-preview-label");
const sidebarFriendsPage = document.getElementById("sidebar-friends-page");
const sidebarFriendsToggle = document.getElementById("sidebar-friends-toggle");
const sidebarFriendsBack = document.getElementById("sidebar-friends-back");
const sidebarFriendsList = document.getElementById("sidebar-friends-list");
const sidebarFriendsEmpty = document.getElementById("sidebar-friends-empty");
const sidebarNotificationsPage = document.getElementById("sidebar-notifications-page");
const sidebarNotificationsToggle = document.getElementById("sidebar-notifications-toggle");
const sidebarNotificationsBack = document.getElementById("sidebar-notifications-back");
const sidebarNotificationsList = document.getElementById("sidebar-notifications-list");
const sidebarNotificationsEmpty = document.getElementById("sidebar-notifications-empty");
const mindspaceSearchWrapper = document.getElementById("mindspace-search-wrapper");
const mindspaceSearchToggle = document.getElementById("mindspace-search-toggle");
const mindspaceSearchPanel = document.getElementById("mindspace-search-panel");
const mindspaceSearchInput = document.getElementById("mindspace-search-input");
const mindspaceSearchClear = document.getElementById("mindspace-search-clear");
const mindspaceSearchResults = document.getElementById("mindspace-search-results");
const deleteConfirmation = document.getElementById("delete-confirmation");
const backupConfirmation = document.getElementById("backup-confirmation");
const conflictDialog = document.getElementById("conflict-dialog");
const conflictForm = document.getElementById("conflict-form");
const conflictCancel = conflictForm.querySelector('button[value="cancel"]');
const conflictInstructions = document.getElementById("conflict-instructions");
const conflictPreview = document.getElementById("conflict-preview");
const conflictResult = document.getElementById("conflict-result");
const conflictResultName = document.getElementById("conflict-result-name");
const conflictResultFavorite = document.getElementById("conflict-result-favorite");
const conflictResultContent = document.getElementById("conflict-result-content");
const conflictConfirm = document.getElementById("conflict-confirm");
const conflictError = document.getElementById("conflict-error");
const conflictVersions = {
    local: {
        name: document.getElementById("conflict-local-name"),
        favorite: document.getElementById("conflict-local-favorite"),
        content: document.getElementById("conflict-local-content"),
        button: document.getElementById("conflict-use-local")
    },
    account: {
        name: document.getElementById("conflict-account-name"),
        favorite: document.getElementById("conflict-account-favorite"),
        content: document.getElementById("conflict-account-content"),
        button: document.getElementById("conflict-use-account")
    },
    previousLocal: {
        section: document.getElementById("conflict-previous-local"),
        name: document.getElementById("conflict-previous-local-name"),
        favorite: document.getElementById("conflict-previous-local-favorite"),
        content: document.getElementById("conflict-previous-local-content"),
        button: document.getElementById("conflict-use-previous-local")
    },
    previousAccount: {
        section: document.getElementById("conflict-previous-account"),
        name: document.getElementById("conflict-previous-account-name"),
        favorite: document.getElementById("conflict-previous-account-favorite"),
        content: document.getElementById("conflict-previous-account-content"),
        button: document.getElementById("conflict-use-previous-account")
    },
    draft: {
        section: document.getElementById("conflict-draft"),
        name: document.getElementById("conflict-draft-name"),
        favorite: document.getElementById("conflict-draft-favorite"),
        content: document.getElementById("conflict-draft-content"),
        button: document.getElementById("conflict-use-draft")
    }
};
const accountPrototypeDialog = document.getElementById("account-prototype-dialog");
const accountPrototypeTitle = document.getElementById("account-prototype-title");
const accountPrototypeMessage = document.getElementById("account-prototype-message");
const accountPrototypeSteps = document.getElementById("account-prototype-steps");
const accountAuthDialog = document.getElementById("account-auth-dialog");
const accountAuthStatus = document.getElementById("account-auth-status");
const favoriteIconDialog = document.getElementById("favorite-icon-dialog");
const favoriteIconOptions = document.getElementById("favorite-icon-options");
const favoriteIconError = document.getElementById("favorite-icon-error");
const favoriteIconChoices = [
    { id: "star", label: "Star" },
    { id: "heart", label: "Heart" },
    { id: "lightning", label: "Lightning" },
    { id: "sun", label: "Sun" },
    { id: "moon-stars", label: "Moon and stars" },
    { id: "flower1", label: "Flower" },
    { id: "bookmark", label: "Bookmark" },
    { id: "gem", label: "Gem" }
];
const mindspaceBackupToggle = document.getElementById("mindspace-backup-toggle");
const mindspaceBackupMenu = document.getElementById("mindspace-backup-menu");
const mindspaceBackupExport = document.getElementById("mindspace-backup-export");
const mindspaceBackupImport = document.getElementById("mindspace-backup-import");
const mindspaceBackupFile = document.getElementById("mindspace-backup-file");
const mindspaceBackupStatus = document.getElementById("mindspace-backup-status");
const privateVaultDialog = document.getElementById("private-vault-dialog");
const privateVaultForm = document.getElementById("private-vault-form");
const privateVaultTitle = document.getElementById("private-vault-title");
const privateVaultMessage = document.getElementById("private-vault-message");
const privateVaultKeyDisplay = document.getElementById("private-vault-key-display");
const privateVaultKeyLabel = document.getElementById("private-vault-key-label");
const privateVaultRecoveryLabel = document.getElementById("private-vault-recovery-label");
const privateVaultRecoveryKeyInput = document.getElementById("private-vault-recovery-key");
const privateVaultConfirmLabel = document.getElementById("private-vault-confirm-label");
const privateVaultSavedCheckbox = document.getElementById("private-vault-saved-checkbox");
const privateVaultSubmit = document.getElementById("private-vault-submit");
const privateVaultError = document.getElementById("private-vault-error");
const recentMindspacesStorageKey = "recentMindspaces";
const recentMindspacesLimit = 8;
let accountStorage = null;
let mindspaceRepository = null;
let privateVaultRepository = null;
let activeAccountUid = null;
let sessionTransitionPending = false;
let accountSessionGeneration = 0;
let openedMindspaceAccess = null;
// Keep disabled until sync and conflict flows are fully tested and UI refresh is safe.
const websiteSyncEnabled = false;
let websiteSync = null;
let websiteSyncConflicts = [];
const mindspaceSnapshotBaselines = new WeakMap();
let accountAuthPromise;
const mindspaceIdleLockDelay = 60 * 1000;
const sidebarDropdownAnimationDuration = 220;
const sidebarDropdownCloseTimers = new WeakMap();
const motionMicroDuration = 120;
const motionStandardDuration = 180;
const motionNavigationDuration = 240;
const reducedMindspaceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionEngine = window.gsap;
if (!motionEngine) console.error("Could not load GSAP; transitions will be skipped.");
const closingDialogs = new WeakSet();
const mindspaceActionCloseTimers = new WeakMap();
const mindspaceEditToggle = document.getElementById("mindspace-edit-toggle");
const mindspaceEditLabel = document.getElementById("mindspace-edit-label");
const mindspaceEditIcon = document.getElementById("mindspace-edit-icon");
const mindspaceEditMenu = document.getElementById("mindspace-edit-menu");
const mindspaceEditStatus = document.getElementById("mindspace-edit-status");
const mindspaceEditWrapper = document.querySelector(".mindspace-edit-wrapper");
const headerActions = document.querySelector(".header-actions");
const mindspaceEditNavSlot = document.getElementById("mindspace-edit-nav-slot");
const mindspaceActionsBackdrop = document.getElementById("mindspace-actions-backdrop");
let mindspaceEditMode = null;
let renamingMindspaceId = null;
let renamingLink = null;
let privateVaultDialogMode = null;
let privateVaultDialogValidator = null;
let privateVaultDialogResult = null;
let privateVaultDialogResolve = null;
let mindspaceTransitionInProgress = false;
let mindspaceIdleTimer = null;
let idleMindspaceId = null;
let lastMindspaceActivityAt = 0;
let modalPageScrollY = 0;
let favoriteIconMindspaceId = null;
let conflictState = null;
let conflictEditorState = null;
const unlockedMindspaceKeys = new Map();
const privateMetadataAccessKeys = new Map();
const mindspaceDocumentStates = new Map();
const collapsedMindspaceSections = new Set();
const documentEncoder = new TextEncoder();
let friends = [
    { id: "example-friend", name: "Alex Example" }
];
let notifications = [
    {
        id: "example-friend-request",
        message: "Sam Example sent you a friend request.",
        accepts: true,
        friend: { id: "example-friend-sam", name: "Sam Example" }
    },
    {
        id: "example-message",
        message: "Welcome to MindSpace.",
        accepts: false
    }
];

function renderFriends() {
    sidebarFriendsList.replaceChildren();
    friends.forEach((friend) => {
        const item = document.createElement("li");
        item.className = "sidebar-friend";

        const name = document.createElement("span");
        name.className = "sidebar-friend-name";
        name.textContent = friend.name;

        const removeButton = document.createElement("button");
        removeButton.className = "sidebar-friend-remove";
        removeButton.type = "button";
        removeButton.dataset.friendId = friend.id;
        removeButton.setAttribute("aria-label", `Remove ${friend.name}`);
        removeButton.title = `Remove ${friend.name}`;
        removeButton.innerHTML = '<i class="bi bi-x-lg function-icon" aria-hidden="true"></i>';

        item.append(name, removeButton);
        sidebarFriendsList.append(item);
    });
    sidebarFriendsEmpty.hidden = friends.length > 0;
}

function renderNotifications() {
    sidebarNotificationsList.replaceChildren();
    notifications.forEach((notification) => {
        const item = document.createElement("li");
        item.className = "sidebar-notification";

        const message = document.createElement("span");
        message.className = "sidebar-notification-message";
        message.textContent = notification.message;

        const actions = document.createElement("span");
        actions.className = "sidebar-notification-actions";

        if (notification.accepts) {
            const acceptButton = document.createElement("button");
            acceptButton.className = "sidebar-notification-accept";
            acceptButton.type = "button";
            acceptButton.dataset.notificationId = notification.id;
            acceptButton.setAttribute("aria-label", `Accept ${notification.message}`);
            acceptButton.title = "Accept";
            acceptButton.innerHTML = '<i class="bi bi-check-lg function-icon" aria-hidden="true"></i>';
            actions.append(acceptButton);
        }

        const removeButton = document.createElement("button");
        removeButton.className = "sidebar-notification-remove";
        removeButton.type = "button";
        removeButton.dataset.notificationId = notification.id;
        removeButton.setAttribute("aria-label", `Delete ${notification.message}`);
        removeButton.title = "Delete";
        removeButton.innerHTML = '<i class="bi bi-x-lg function-icon" aria-hidden="true"></i>';
        actions.append(removeButton);

        item.append(message, actions);
        sidebarNotificationsList.append(item);
    });
    sidebarNotificationsEmpty.hidden = notifications.length > 0;
}

function lockPageScrollForModal() {
    if (document.documentElement.classList.contains("modal-open")) return;

    modalPageScrollY = window.scrollY;
    document.documentElement.style.setProperty("--mindspace-page-scroll-top", `${-modalPageScrollY}px`);
    document.documentElement.classList.add("modal-open");
    document.body.classList.add("modal-open");
}

function unlockPageScrollForModal() {
    if (deleteConfirmation.open || backupConfirmation.open || conflictDialog.open || accountAuthDialog.open || accountPrototypeDialog.open ||
        privateVaultDialog.open || favoriteIconDialog.open) return;

    document.documentElement.classList.remove("modal-open");
    document.body.classList.remove("modal-open");
    document.documentElement.style.removeProperty("--mindspace-page-scroll-top");
    document.documentElement.style.removeProperty("--mindspace-dialog-viewport-height");
    document.documentElement.style.removeProperty("--mindspace-dialog-center-y");
    window.scrollTo(0, modalPageScrollY);
}

function updateModalViewport() {
    if (!deleteConfirmation.open && !backupConfirmation.open && !conflictDialog.open && !accountAuthDialog.open && !accountPrototypeDialog.open &&
        !privateVaultDialog.open && !favoriteIconDialog.open) return;

    const viewport = window.visualViewport;
    const viewportTop = viewport ? viewport.offsetTop : 0;
    let visibleHeight = viewport ? viewport.height : window.innerHeight;
    const virtualKeyboard = navigator.virtualKeyboard;
    if (virtualKeyboard && virtualKeyboard.boundingRect.height > 0) {
        visibleHeight = Math.min(visibleHeight, virtualKeyboard.boundingRect.top - viewportTop);
    }

    visibleHeight = Math.max(1, visibleHeight);
    document.documentElement.style.setProperty("--mindspace-dialog-viewport-height", `${visibleHeight}px`);
    document.documentElement.style.setProperty(
        "--mindspace-dialog-center-y",
        `${viewportTop + visibleHeight / 2}px`
    );
}

function showMindspaceModal(dialog) {
    closingDialogs.delete(dialog);
    lockPageScrollForModal();
    try {
        dialog.showModal();
    } catch (error) {
        unlockPageScrollForModal();
        throw error;
    }
    updateModalViewport();
    if (reducedMindspaceMotion.matches) {
        dialog.classList.add("is-open");
    } else {
        window.requestAnimationFrame(() => {
            if (dialog.open && !closingDialogs.has(dialog)) {
                dialog.classList.add("is-open");
                getMotionAnimation(dialog, [
                    { opacity: 0, y: 6, scale: 0.97 },
                    { opacity: 1, y: 0, scale: 1 }
                ], motionStandardDuration, { clearProps: "opacity,transform" });
            }
        });
    }

}

async function createPrivateVaultRecoveryRepository(uid) {
    const [{ firestore, firebaseAuth }, { createFirebasePrivateVaultRecoveryRepository }] = await Promise.all([
        import("./firebase-client.js"),
        import("./mindspace-firestore-repository.js")
    ]);
    if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== uid ||
        !firebaseAuth.currentUser.emailVerified) {
        throw new Error("The verified account session changed.");
    }
    return createFirebasePrivateVaultRecoveryRepository({ firestore, uid });
}

async function closeMindspaceModal(dialog, returnValue) {
    if (!dialog.open || closingDialogs.has(dialog)) return;

    closingDialogs.add(dialog);
    const shouldAnimate = dialog.classList.contains("is-open");
    dialog.classList.remove("is-open");
    if (shouldAnimate) {
        await getMotionAnimation(dialog, [
            { opacity: 1, y: 0, scale: 1 },
            { opacity: 0, y: 6, scale: 0.97 }
        ], motionStandardDuration, { clearProps: "opacity,transform", fromCurrent: true });
    }
    dialog.close(returnValue);
    closingDialogs.delete(dialog);
}
function getMotionAnimation(element, frames, duration, options = {}) {
	if (!motionEngine || reducedMindspaceMotion.matches || !frames || frames.length < 2) return Promise.resolve();

	const [startFrame] = frames;
	const endFrame = frames[frames.length - 1];

	return new Promise((resolve) => {
		const animationOptions = {
			...endFrame,
			duration: duration / 1000,
			ease: "power3.out",
			overwrite: "auto",
			clearProps: options.clearProps || Object.keys(endFrame).join(","),
			onComplete: resolve,
			onInterrupt: resolve
		};

		if (options.fromCurrent) {
			motionEngine.to(element, animationOptions);
		} else {
			motionEngine.fromTo(element, startFrame, animationOptions);
		}
	});
}

const accountPrototypeFlows = {
    recoveryRestore: {
        title: "Unlock with recovery key",
        message: "Open a private MindSpace. If the device authenticator cannot unlock its vault, MindSpace will ask for the recovery key.",
        steps: [
            "The key unlocks private content; it does not sign you in to your Firebase account.",
            "On devices without PRF support, the key is required each time you open a private MindSpace.",
            "The recovery key is never included in MindSpace backups."
        ]
    }
};

function openAccountPrototypeDialog(flowName) {
    const flow = accountPrototypeFlows[flowName];
    if (!flow) throw new Error(`Unknown account preview flow: ${flowName}`);

    accountPrototypeTitle.textContent = flow.title;
    accountPrototypeMessage.textContent = flow.message;
    accountPrototypeSteps.replaceChildren(
        ...flow.steps.map((step) => {
            const item = document.createElement("li");
            item.textContent = step;
            return item;
        })
    );
    showMindspaceModal(accountPrototypeDialog);
}

async function getAccountAuth() {
    if (!accountAuthPromise) {
        accountAuthPromise = import("./account-auth.js").then(({ createAccountAuth }) =>
            createAccountAuth({
                dialog: accountAuthDialog,
                openDialog: showMindspaceModal,
                onSessionChange: handleAccountSessionChange,
                onSessionError: handleAccountSessionError,
                beforeSignOut: flushAllMindspaceDocumentSaves
            })
        );
    }
    return accountAuthPromise;
}

async function openAccountAuth() {
    try {
        const accountAuth = await getAccountAuth();
        accountAuth.open();
    } catch (error) {
        accountAuthPromise = null;
        console.error("Could not load account sign-in.", error);
        accountAuthStatus.textContent = "Account sign-in could not be loaded. Please try again.";
        if (!accountAuthDialog.open) showMindspaceModal(accountAuthDialog);
    }
}

[deleteConfirmation, backupConfirmation, conflictDialog, accountAuthDialog, accountPrototypeDialog, privateVaultDialog, favoriteIconDialog].forEach((dialog) => {
    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        const returnValue = dialog === accountAuthDialog
            ? "close"
            : dialog === conflictDialog || dialog === privateVaultDialog || dialog === favoriteIconDialog
                ? "cancel"
                : "no";
        closeMindspaceModal(dialog, returnValue);
    });
});

[deleteConfirmation, backupConfirmation, accountAuthDialog, accountPrototypeDialog, favoriteIconDialog].forEach((dialog) => {
    dialog.addEventListener("submit", (event) => {
        if (!(event.target instanceof HTMLFormElement) || event.target.method !== "dialog") return;
        event.preventDefault();
        closeMindspaceModal(dialog, event.submitter ? event.submitter.value : "cancel");
    });
});

function getMindspaces() {
    const mindspaces = mindspaceRepository.getSnapshot();
    if (Array.isArray(mindspaces) && mindspaces.some((mindspace) =>
        mindspace && (mindspace.privatePassword !== undefined ||
            (mindspace.privateContent && mindspace.privateContent.version !== 3)))) {
        throw new Error("Old PIN-protected MindSpaces are no longer supported. The saved data has not been deleted.");
    }
    if (!Array.isArray(mindspaces) || mindspaces.some((mindspace) => !isValidMindspace(mindspace))) {
        throw new Error("Stored MindSpaces must be an array of valid MindSpaces.");
    }

    mindspaceSnapshotBaselines.set(mindspaces, JSON.parse(JSON.stringify(mindspaces)));
    mindspaces.forEach((mindspace) => {
        if (mindspace.private === undefined) mindspace.private = false;
    });
    return mindspaces;
}

function isValidMindspace(mindspace) {
    return Boolean(mindspace &&
        typeof mindspace.id === "string" &&
        typeof mindspace.name === "string" &&
        typeof mindspace.favorite === "boolean" &&
        (mindspace.favoriteIcon === undefined ||
            favoriteIconChoices.some((icon) => icon.id === mindspace.favoriteIcon)) &&
        (mindspace.private === undefined || typeof mindspace.private === "boolean") &&
        mindspace.privatePassword === undefined &&
        (mindspace.content === undefined || typeof mindspace.content === "string") &&
        (mindspace.privateSyncPayload === undefined ||
            isValidPrivateMindspaceEnvelope(mindspace.privateSyncPayload)) &&
        (mindspace.private
            ? (mindspace.content === undefined &&
                ((mindspace.privateContent &&
                    mindspace.privateContent.version === 3 &&
                    typeof mindspace.privateContent.iv === "string" &&
                    typeof mindspace.privateContent.ciphertext === "string" &&
                    typeof mindspace.privateContent.preview === "string") ||
                    (!mindspace.privateContent && isValidPrivateMindspaceEnvelope(mindspace.privateSyncPayload))))
            : mindspace.privateContent === undefined && mindspace.privateSyncPayload === undefined));
}

function bytesToBase64(bytes) {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
}

async function encryptPrivateVaultMindspaceContent(content, key, mindspaceId) {
    const safeContent = sanitizeMindspaceContent(content);
    return {
        ...(await encryptVaultContent(safeContent, key, mindspaceId)),
        preview: await createMindspaceEncryptedPreview(safeContent, key)
    };
}

async function encryptMindspaceText(text, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        documentEncoder.encode(text)
    );
    return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`;
}

async function createMindspaceEncryptedPreview(content, key) {
    const container = document.createElement("div");
    container.innerHTML = sanitizeMindspaceContent(content);
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node = walker.nextNode();
    while (node) {
        if (node.textContent.trim()) textNodes.push(node);
        node = walker.nextNode();
    }

    const encryptedTexts = await Promise.all(
        textNodes.map((textNode) => encryptMindspaceText(textNode.textContent, key))
    );
    textNodes.forEach((textNode, index) => {
        textNode.textContent = encryptedTexts[index];
    });
    return container.innerHTML;
}

function sanitizeMindspaceContent(content) {
    const parsed = new DOMParser().parseFromString(content, "text/html");
    const container = document.createElement("div");
    const allowedTags = new Set(["B", "BR", "DIV", "EM", "I", "LI", "OL", "P", "STRONG", "U", "UL"]);

    function appendSafeNode(source, parent) {
        if (source.nodeType === Node.TEXT_NODE) {
            parent.append(document.createTextNode(source.textContent));
            return;
        }
        if (source.nodeType !== Node.ELEMENT_NODE) return;

        if (!allowedTags.has(source.tagName)) {
            source.childNodes.forEach((child) => appendSafeNode(child, parent));
            return;
        }

        const safeElement = document.createElement(source.tagName.toLowerCase());
        if (source.tagName === "OL" && /^\d+$/.test(source.getAttribute("start") || "")) {
            safeElement.start = Number(source.getAttribute("start"));
        }
        source.childNodes.forEach((child) => appendSafeNode(child, safeElement));
        parent.append(safeElement);
    }

    parsed.body.childNodes.forEach((child) => appendSafeNode(child, container));
    return container.innerHTML;
}

async function saveMindspaces(mindspaces, { skipPrivateSyncPayloadRefresh = false } = {}) {
    const expectedMindspaces = mindspaceSnapshotBaselines.get(mindspaces) || mindspaceRepository.getSnapshot();
    const changedIds = new Set([
        ...expectedMindspaces.map((mindspace) => mindspace.id),
        ...mindspaces.map((mindspace) => mindspace.id)
    ]);
    try {
        if (!skipPrivateSyncPayloadRefresh) {
            await refreshPrivateSyncPayloads(mindspaces, expectedMindspaces);
        }
        await mindspaceRepository.replaceAll(mindspaces, { expectedMindspaces });
        requestWebsiteSync();
    } catch (error) {
        if (error instanceof LocalMindspacesChangedError) {
            console.error("Could not save an outdated MindSpace snapshot.", error);
            accountSyncStatus.textContent = error.message;
            mindspaceEditStatus.textContent = error.message;
        }
        throw error;
    } finally {
        changedIds.forEach((id) => privateMetadataAccessKeys.delete(id));
    }
}

async function refreshPrivateSyncPayloads(mindspaces, previousMindspaces) {
    const previousById = new Map(previousMindspaces.map((mindspace) => [mindspace.id, mindspace]));
    for (const mindspace of mindspaces) {
        const previous = previousById.get(mindspace.id);
        if (!mindspace.private || !previous?.private || !mindspace.privateContent) continue;

        const contentChanged = JSON.stringify(mindspace.privateContent) !== JSON.stringify(previous.privateContent);
        const metadataChanged = mindspace.name !== previous.name ||
            mindspace.favorite !== previous.favorite ||
            mindspace.favoriteIcon !== previous.favoriteIcon;
        if (!contentChanged && !metadataChanged) continue;

        const key = unlockedMindspaceKeys.get(mindspace.id) ||
            privateMetadataAccessKeys.get(mindspace.id) ||
            await getPrivateVaultKey();
        if (!key) throw new Error("Authenticate with your device to sync private MindSpace changes.");
        const content = contentChanged && mindspaceDocumentStates.has(mindspace.id)
            ? getCurrentMindspaceContent(mindspace)
            : await decryptVaultContent(mindspace.privateContent, key, mindspace.id);
        mindspace.privateSyncPayload = await encryptPrivateMindspaceEnvelope({
            id: mindspace.id,
            name: mindspace.name,
            favorite: mindspace.favorite,
            favoriteIcon: mindspace.favoriteIcon,
            content: sanitizeMindspaceContent(content)
        }, key);
    }
}

function requestWebsiteSync() {
    if (!websiteSync) return;
    websiteSync.request().catch((error) => {
        console.error("Could not schedule MindSpace synchronization.", error);
        accountSyncStatus.textContent = "Could not synchronize MindSpaces. Your changes remain on this device.";
    });
}

function releaseEditorAccess(access) {
    if (!access) return;
    access.release().then(requestWebsiteSync).catch((error) => {
        console.error("Could not release MindSpace editor access.", error);
        accountSyncStatus.textContent = "Could not release the MindSpace editor. Reload this tab after saving.";
    });
}

function refreshVisibleMindspaceLists() {
    const modalOpen = [deleteConfirmation, backupConfirmation, conflictDialog, accountAuthDialog,
        accountPrototypeDialog, privateVaultDialog, favoriteIconDialog].some((dialog) => dialog.open);
    if (pageLayout.hidden || mindspaceId !== null || !sidebarRecentPage.hidden || modalOpen || mindspaceEditMode ||
        renamingMindspaceId || !nameInput.hidden || !mindspaceSearchPanel.hidden ||
        document.activeElement?.closest("#sidebar-recent-list, #sidebar-search-results")) return;
    renderMindspaces();
    renderRecentMindspaces();
}

function prepareWebsiteSync(uid, generation) {
    let syncAuth = null;
    return createWebsiteSync({
        enabled: websiteSyncEnabled,
        localRepository: mindspaceRepository,
        async createAccountRepository() {
            const [{ firestore, firebaseAuth }, { createFirebaseVersionedMindspaceRepository }] = await Promise.all([
                import("./firebase-client.js"),
                import("./mindspace-firestore-repository.js")
            ]);
            syncAuth = firebaseAuth;
            if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== uid ||
                !firebaseAuth.currentUser.emailVerified) {
                throw new Error("The verified account session changed.");
            }
            return createFirebaseVersionedMindspaceRepository({ firestore, uid });
        },
        async createPrivateAccountRepository() {
            const [{ firestore, firebaseAuth }, { createFirebasePrivateMindspaceRepository }] = await Promise.all([
                import("./firebase-client.js"),
                import("./mindspace-firestore-repository.js")
            ]);
            syncAuth = firebaseAuth;
            if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== uid ||
                !firebaseAuth.currentUser.emailVerified) {
                throw new Error("The verified account session changed.");
            }
            return createFirebasePrivateMindspaceRepository({ firestore, uid });
        },
        isSessionCurrent: () => activeAccountUid === uid && accountSessionGeneration === generation &&
            !sessionTransitionPending && (!syncAuth ||
                Boolean(syncAuth.currentUser && syncAuth.currentUser.uid === uid && syncAuth.currentUser.emailVerified)),
        shouldDeferPull: (id) => routeTransitionInProgress || mindspaceTransitionInProgress ||
            (mindspaceId === id && document.body.classList.contains("document-open")),
        onResult(result) {
            const hadConflicts = websiteSyncConflicts.length > 0;
            websiteSyncConflicts = result.conflicts;
            accountSyncReview.hidden = !websiteSyncConflicts.some((conflict) =>
                conflict.scope !== "private" &&
                (conflict.type === "edit" || conflict.type === "deletion"));
            if (result.conflicts.some((conflict) => conflict.scope === "private")) {
                accountSyncStatus.textContent = "Conflicting private versions are preserved securely; review support is still in progress.";
            } else if (result.conflicts.length) {
                accountSyncStatus.textContent = "Some MindSpaces need attention before they can sync.";
            } else if (result.retryIds.length || result.deferredIds?.length) {
                accountSyncStatus.textContent = "Some MindSpaces are waiting to sync.";
            } else if (hadConflicts) {
                accountSyncStatus.textContent = "No versions need review.";
            } else {
                accountSyncStatus.textContent = "MindSpaces are up to date.";
            }
            refreshVisibleMindspaceLists();
        },
        onError(error) {
            console.error("Could not synchronize MindSpaces.", error);
            accountSyncStatus.textContent = "Could not synchronize MindSpaces. Your changes remain on this device.";
        }
    });
}

function createMindspaceBackup() {
    return {
        format: "mindspace-backup",
        version: 2,
        exportedAt: new Date().toISOString(),
        mindspaces: getMindspaces(),
        privateVault: privateVaultRepository.get(),
        recentMindspaceIds: getRecentMindspaceIds(),
        theme: localStorage.getItem("theme")
    };
}

function isValidMindspaceBackup(backup) {
    if (!backup || backup.format !== "mindspace-backup" || ![1, 2].includes(backup.version) ||
        typeof backup.exportedAt !== "string" || !Array.isArray(backup.mindspaces) ||
        !Array.isArray(backup.recentMindspaceIds) ||
        backup.recentMindspaceIds.some((id) => typeof id !== "string") ||
        (backup.theme !== null && backup.theme !== "dark" && backup.theme !== "light") ||
        backup.mindspaces.some((mindspace) => !isValidMindspace(mindspace)) ||
        (backup.version === 2 &&
            backup.privateVault !== null &&
            !isValidPrivateVault(backup.privateVault)) ||
        (backup.mindspaces.some((mindspace) => mindspace.privateContent &&
            mindspace.privateContent.version === 3) &&
            !isValidPrivateVault(backup.privateVault))) {
        return false;
    }

    const ids = backup.mindspaces.map((mindspace) => mindspace.id);
    return new Set(ids).size === ids.length &&
        backup.recentMindspaceIds.every((id) => ids.includes(id));
}

function confirmBackupRestore() {
    return new Promise((resolve) => {
        backupConfirmation.addEventListener("close", () => {
            resolve(backupConfirmation.returnValue === "yes");
        }, { once: true });
        backupConfirmation.returnValue = "no";
        showMindspaceModal(backupConfirmation);
    });
}

async function exportMindspaceBackup() {
    try {
        if (mindspaceId !== null) await flushMindspaceDocumentSave(mindspaceId);

        const backup = createMindspaceBackup();
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = `mindspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        mindspaceBackupStatus.textContent = "Backup downloaded.";
    } catch (error) {
        console.error("Could not export the MindSpace backup.", error);
        mindspaceBackupStatus.textContent = "Backup could not be created. Check available browser storage.";
    }
}

async function restoreMindspaceBackup(file) {
    try {
        const backup = JSON.parse(await file.text());
        if (!isValidMindspaceBackup(backup)) {
            mindspaceBackupStatus.textContent = "This file is not a valid MindSpace backup.";
            return;
        }
        if (!(await confirmBackupRestore())) return;
        if (mindspaceId !== null) await flushMindspaceDocumentSave(mindspaceId);

        await saveMindspaces(backup.mindspaces);
        if (backup.privateVault && isValidPrivateVault(backup.privateVault)) {
            privateVaultRepository.save(backup.privateVault);
        } else {
            privateVaultRepository.clear();
        }
        accountStorage.setItem(recentMindspacesStorageKey, JSON.stringify(backup.recentMindspaceIds));
        if (backup.theme) localStorage.setItem("theme", backup.theme);
        else localStorage.removeItem("theme");
        window.location.reload();
    } catch (error) {
        console.error("Could not restore the MindSpace backup.", error);
        mindspaceBackupStatus.textContent = "Could not read or restore this backup. Check the file and browser storage.";
    }
}

function createFavoriteIcon(mindspace) {
    const icon = document.createElement("i");
    icon.className = `bi bi-${mindspace.favoriteIcon || "star"} mindspace-favorite-icon function-icon`;
    icon.setAttribute("aria-hidden", "true");
    return icon;
}

function createMindspaceLink(mindspace) {
    const documentUrl = new URL(window.location.href);
    documentUrl.searchParams.set("mindspaceId", mindspace.id);
    documentUrl.searchParams.delete("mindspace");

    const link = document.createElement("a");
    link.className = "mindspace";
    link.href = documentUrl.toString();
    const name = document.createElement("span");
    name.textContent = mindspace.name;
    link.dataset.mindspaceId = mindspace.id;
    const labels = [];
    if (mindspace.favorite) labels.push("favorisiert");
    if (mindspace.private) labels.push("privat");
    link.setAttribute("aria-label", labels.length
        ? `${mindspace.name}, ${labels.join(", ")}`
        : mindspace.name);
    if (mindspace.favorite) {
        link.classList.add("favorite");
        link.append(createFavoriteIcon(mindspace));
    }
    link.append(name);
    if (mindspace.private) {
        const privateIcon = document.createElement("i");
        privateIcon.className = "bi bi-eye-slash mindspace-private-icon function-icon";
        privateIcon.setAttribute("aria-hidden", "true");
        link.append(privateIcon);
    }
    return link;
}

function createMindspaceCard(mindspace) {
    const card = document.createElement("div");
    card.className = "mindspace-card";
    card.classList.toggle("favorite", Boolean(mindspace.favorite));
    const link = createMindspaceLink(mindspace);
    const name = link.querySelector("span");
    name.className = "mindspace-name";
    card.append(link);

    const actions = document.createElement("div");
    actions.className = "mindspace-actions";

    const toggle = document.createElement("button");
    toggle.className = "mindspace-actions-toggle";
    toggle.type = "button";
    toggle.setAttribute("aria-label", `Actions for ${mindspace.name}`);
    toggle.setAttribute("aria-expanded", "false");
    const toggleIcon = document.createElement("i");
    toggleIcon.className = "bi bi-three-dots-vertical function-icon";
    toggleIcon.setAttribute("aria-hidden", "true");
    toggle.append(toggleIcon);

    const menu = document.createElement("div");
    menu.className = "mindspace-actions-menu popup-panel";
    menu.hidden = true;
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", `Actions for ${mindspace.name}`);

    const menuActions = [
        {
            action: "favorite",
            label: mindspace.favorite ? "Remove icon" : "Add icon",
            icon: mindspace.favorite ? "bi-star-fill" : "bi-star"
        },
        {
            action: "private",
            label: mindspace.private ? "Make public" : "Make private",
            icon: mindspace.private ? "bi-eye" : "bi-eye-slash"
        },
        { action: "rename", label: "Rename", icon: "bi-pencil" },
        { action: "delete", label: "Delete", icon: "bi-trash" }
    ];
    if (mindspace.favorite) {
        menuActions.splice(1, 0, { action: "change-icon", label: "Change icon", icon: "bi-palette" });
    }

    menuActions.forEach(({ action, label, icon }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.mindspaceAction = action;
        button.dataset.mindspaceId = mindspace.id;
        button.append(document.createTextNode(label));
        const actionIcon = document.createElement("i");
        actionIcon.className = `bi ${icon} function-icon`;
        actionIcon.setAttribute("aria-hidden", "true");
        button.append(actionIcon);
        menu.append(button);
    });

    actions.append(toggle, menu);
    card.append(actions);
    return card;
}

function captureMindspaceCardPositions() {
    return new Map(Array.from(main.querySelectorAll(".mindspace-card")).map((card) => {
        const link = card.querySelector(".mindspace");
        return [link.dataset.mindspaceId, card.getBoundingClientRect()];
    }));
}

async function renderMindspacesWithMotion(changedMindspaceId, { removed = false } = {}) {
    const previousPositions = captureMindspaceCardPositions();
    const changedCard = Array.from(main.querySelectorAll(".mindspace-card")).find((card) =>
        card.querySelector(".mindspace").dataset.mindspaceId === changedMindspaceId
    );

    if (removed && changedCard && !reducedMindspaceMotion.matches) {
        await getMotionAnimation(changedCard, [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: "scale(0.96)" }
        ], motionStandardDuration);
    }

    renderMindspaces();
    Array.from(main.querySelectorAll(".mindspace-card")).forEach((card) => {
        const id = card.querySelector(".mindspace").dataset.mindspaceId;
        const previous = previousPositions.get(id);
        const next = card.getBoundingClientRect();
        if (previous && !reducedMindspaceMotion.matches) {
            const deltaX = previous.left - next.left;
            const deltaY = previous.top - next.top;
            if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
                getMotionAnimation(card, [
                    { transform: `translate(${deltaX}px, ${deltaY}px)` },
                    { transform: "translate(0, 0)" }
                ], motionNavigationDuration);
            }
        } else if (id === changedMindspaceId && !removed) {
            getMotionAnimation(card, [
                { opacity: 0, transform: "translateY(6px)" },
                { opacity: 1, transform: "translateY(0)" }
            ], motionStandardDuration);
        }
    });
}

async function setMindspaceSectionOpen(toggle, items, isOpen) {
    toggle.setAttribute("aria-expanded", String(isOpen));

    if (isOpen) {
        items.hidden = false;
        const targetHeight = items.scrollHeight;
        await getMotionAnimation(items, [
            { height: "0px", opacity: 0, transform: "translateY(-4px)" },
            { height: `${targetHeight}px`, opacity: 1, transform: "translateY(0)" }
        ], motionStandardDuration);
        return;
    }

    if (!items.hidden) {
        await getMotionAnimation(items, [
            { height: `${items.getBoundingClientRect().height}px`, opacity: 1, transform: "translateY(0)" },
            { height: "0px", opacity: 0, transform: "translateY(-4px)" }
        ], motionStandardDuration);
    }
    if (toggle.getAttribute("aria-expanded") === "false") items.hidden = true;
}

function renderMindspaces() {
    const mindspaces = getMindspaces();
    main.querySelectorAll(".mindspace-section").forEach((section) => section.remove());
    const sections = [
        { id: "favorites", label: "Favorites", mindspaces: mindspaces.filter((item) => item.favorite) },
        { id: "private", label: "Private", mindspaces: mindspaces.filter((item) => !item.favorite && item.private) },
        { id: "other", label: "Other", mindspaces: mindspaces.filter((item) => !item.favorite && !item.private) }
    ];

    sections.forEach(({ id, label, mindspaces: sectionMindspaces }) => {
        if (sectionMindspaces.length === 0) return;

        const section = document.createElement("section");
        section.className = "mindspace-section";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "mindspace-section-toggle";
        toggle.setAttribute("aria-expanded", String(!collapsedMindspaceSections.has(id)));
        toggle.setAttribute("aria-controls", `mindspace-section-${id}`);
        const heading = document.createElement("span");
        heading.textContent = label;
        const icon = document.createElement("i");
        icon.className = "bi bi-chevron-down function-icon";
        icon.setAttribute("aria-hidden", "true");
        toggle.append(heading, icon);

        const items = document.createElement("div");
        items.id = `mindspace-section-${id}`;
        items.className = "mindspace-section-items";
        items.hidden = collapsedMindspaceSections.has(id);
        sectionMindspaces.forEach((mindspace) => items.append(createMindspaceCard(mindspace)));
        toggle.addEventListener("click", async () => {
            const collapsed = toggle.getAttribute("aria-expanded") === "true";
            if (collapsed) collapsedMindspaceSections.add(id);
            else collapsedMindspaceSections.delete(id);
            await setMindspaceSectionOpen(toggle, items, !collapsed);
        });
        section.append(toggle, items);
        main.append(section);
    });

    if (mindspaceSearchToggle.getAttribute("aria-expanded") === "true") {
        renderMindspaceSearchResults();
    }
}

function renderMindspaceSearchResults() {
    const query = mindspaceSearchInput.value.trim();
    const normalizedQuery = query.toLocaleLowerCase();
    const matches = normalizedQuery
        ? getMindspaces().filter((mindspace) => mindspace.name.toLocaleLowerCase().includes(normalizedQuery))
        : [];

    mindspaceSearchResults.replaceChildren();
    mindspaceSearchClear.hidden =
        mindspaceSearchToggle.getAttribute("aria-expanded") !== "true" || !query;

    if (!query || matches.length === 0) return;

    matches.forEach((mindspace) => {
        const item = document.createElement("li");
        item.append(createMindspaceLink(mindspace));
        mindspaceSearchResults.append(item);
    });
}

function closeMindspaceEditMenu() {
    const isTitleMenu = Boolean(mindspaceEditWrapper.closest(".document-title-row"));
    if (isTitleMenu && mindspaceEditToggle.getAttribute("aria-expanded") === "true") {
        mindspaceEditToggle.setAttribute("aria-expanded", "false");
        mindspaceEditMenu.classList.remove("is-open");
        const activeTimer = mindspaceActionCloseTimers.get(mindspaceEditMenu);
        if (activeTimer !== undefined) window.clearTimeout(activeTimer);
        const closeTimer = window.setTimeout(() => {
            if (mindspaceEditToggle.getAttribute("aria-expanded") === "false") {
                mindspaceEditMenu.hidden = true;
            }
            mindspaceActionCloseTimers.delete(mindspaceEditMenu);
        }, reducedMindspaceMotion.matches ? 0 : motionStandardDuration);
        mindspaceActionCloseTimers.set(mindspaceEditMenu, closeTimer);
        closeMindspacePopupBackdrop();
        return;
    }

    setSidebarDropdownOpen(mindspaceEditToggle, mindspaceEditMenu, false);
}

function openMindspacePopupBackdrop() {
    mindspaceActionsBackdrop.hidden = false;
    window.requestAnimationFrame(() => {
        const hasOpenActionMenu = Boolean(
            main.querySelector(".mindspace-actions-toggle[aria-expanded='true']")
        );
        const hasOpenEditMenu = mindspaceEditToggle.getAttribute("aria-expanded") === "true";
        if (hasOpenActionMenu || hasOpenEditMenu) {
            mindspaceActionsBackdrop.classList.add("is-open");
        }
    });
}

function closeMindspacePopupBackdrop() {
    const hasOpenActionMenu = Boolean(
        main.querySelector(".mindspace-actions-toggle[aria-expanded='true']")
    );
    const hasOpenEditMenu = mindspaceEditToggle.getAttribute("aria-expanded") === "true";
    if (hasOpenActionMenu || hasOpenEditMenu) return;

    mindspaceActionsBackdrop.classList.remove("is-open");
    window.setTimeout(() => {
        const actionMenuStillOpen = Boolean(
            main.querySelector(".mindspace-actions-toggle[aria-expanded='true']")
        );
        const editMenuStillOpen = mindspaceEditToggle.getAttribute("aria-expanded") === "true";
        if (!actionMenuStillOpen && !editMenuStillOpen) {
            mindspaceActionsBackdrop.hidden = true;
        }
    }, reducedMindspaceMotion.matches ? 0 : motionStandardDuration);
}

function closeMindspaceActionMenus() {
    main.querySelectorAll(".mindspace-actions-toggle[aria-expanded='true']").forEach((toggle) => {
        toggle.setAttribute("aria-expanded", "false");
        const menu = toggle.nextElementSibling;
        menu.classList.remove("is-open");
        const activeTimer = mindspaceActionCloseTimers.get(menu);
        if (activeTimer !== undefined) window.clearTimeout(activeTimer);
        const closeTimer = window.setTimeout(() => {
            if (toggle.getAttribute("aria-expanded") === "false") {
                menu.hidden = true;
                menu.style.removeProperty("left");
                menu.style.removeProperty("top");
            }
            mindspaceActionCloseTimers.delete(menu);
        }, reducedMindspaceMotion.matches ? 0 : motionStandardDuration);
        mindspaceActionCloseTimers.set(menu, closeTimer);
    });
    closeMindspacePopupBackdrop();
}

mindspaceActionsBackdrop.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeMindspaceActionMenus();
    closeMindspaceEditMenu();
});
mindspaceActionsBackdrop.addEventListener("wheel", (event) => event.preventDefault(), { passive: false });

function closeMindspaceSearch() {
    mindspaceSearchWrapper.classList.remove("is-open");
    setSidebarDropdownOpen(mindspaceSearchToggle, mindspaceSearchPanel, false);
    mindspaceSearchClear.hidden = true;
}

let sidebarPageTarget = "navigation";
let sidebarPageTransition = Promise.resolve();

function queueSidebarPageTransition(target, restoreFocusTarget = null) {
    sidebarPageTarget = target;
    sidebarPageTransition = sidebarPageTransition.then(async () => {
        if (sidebarPageTarget !== target) return;

        const pages = [
            mainNavigationPage,
            sidebarSettingsPage,
            sidebarFriendsPage,
            sidebarNotificationsPage,
            sidebarRecentPage
        ];
        const incoming = target === "settings"
            ? sidebarSettingsPage
            : target === "friends"
                ? sidebarFriendsPage
                : target === "notifications"
                    ? sidebarNotificationsPage
                    : target === "recent"
                        ? sidebarRecentPage
                        : mainNavigationPage;
        const outgoing = pages.find((page) => page !== incoming && !page.hidden);
        const isSecondaryPage = target !== "navigation";
        if (incoming.hidden === false && !outgoing) return;

        if (isSecondaryPage) document.body.classList.add("sidebar-subpage-open");
        if (outgoing) {
            await getMotionAnimation(outgoing, [
                { opacity: 1, transform: "translateX(0)" },
                { opacity: 0, transform: `translateX(${isSecondaryPage ? "-10px" : "10px"})` }
            ], motionMicroDuration);
            outgoing.hidden = true;
        }

        if (sidebarPageTarget !== target) return;
        incoming.hidden = false;
        updateSidebarClipping();
        await getMotionAnimation(incoming, [
            { opacity: 0, transform: `translateX(${isSecondaryPage ? "10px" : "-10px"})` },
            { opacity: 1, transform: "translateX(0)" }
        ], motionMicroDuration);

        sidebarSettingsToggle.setAttribute("aria-expanded", String(target === "settings"));
        sidebarFriendsToggle.setAttribute("aria-expanded", String(target === "friends"));
        sidebarNotificationsToggle.setAttribute("aria-expanded", String(target === "notifications"));
        recentMindspacesToggle.setAttribute("aria-expanded", String(target === "recent"));
        if (!isSecondaryPage) document.body.classList.remove("sidebar-subpage-open");
        if (target === "settings") sidebarSettingsBack.focus();
        else if (target === "friends") sidebarFriendsBack.focus();
        else if (target === "notifications") sidebarNotificationsBack.focus();
        else if (target === "recent") sidebarRecentBack.focus();
        else {
            restoreFocusTarget?.focus();
            restoreSidebarAfterFunction();
        }
    });
    return sidebarPageTransition;
}

function closeSidebarSettings(restoreFocus = true) {
    if (sidebarSettingsPage.hidden && sidebarPageTarget === "navigation") return;
    queueSidebarPageTransition("navigation", restoreFocus ? sidebarSettingsToggle : null);
}

function openSidebarSettings() {
    if (mindspaceEditMode) setMindspaceEditMode(null);
    closeMindspaceSearch();
    closeMindspaceEditMenu();
    setSidebarDropdownOpen(mindspaceBackupToggle, mindspaceBackupMenu, false);
    queueSidebarPageTransition("settings");
}

function closeSidebarFriends(restoreFocus = true) {
    if (sidebarFriendsPage.hidden && sidebarPageTarget === "navigation") return;
    queueSidebarPageTransition("navigation", restoreFocus ? sidebarFriendsToggle : null);
}

function openSidebarFriends() {
    if (mindspaceEditMode) setMindspaceEditMode(null);
    closeMindspaceSearch();
    closeMindspaceEditMenu();
    renderFriends();
    queueSidebarPageTransition("friends");
}

function closeSidebarNotifications(restoreFocus = true) {
    if (sidebarNotificationsPage.hidden && sidebarPageTarget === "navigation") return;
    queueSidebarPageTransition("navigation", restoreFocus ? sidebarNotificationsToggle : null);
}

function openSidebarNotifications() {
    if (mindspaceEditMode) setMindspaceEditMode(null);
    closeMindspaceSearch();
    closeMindspaceEditMenu();
    renderNotifications();
    queueSidebarPageTransition("notifications");
}

function closeSidebarRecent(restoreFocus = true) {
    if (sidebarRecentPage.hidden && sidebarPageTarget === "navigation") return Promise.resolve();
    return queueSidebarPageTransition("navigation", restoreFocus ? recentMindspacesToggle : null)
        .then(refreshVisibleMindspaceLists);
}

function openSidebarRecent() {
    if (mindspaceEditMode) setMindspaceEditMode(null);
    closeMindspaceSearch();
    closeMindspaceEditMenu();
    renderRecentMindspaces();
    queueSidebarPageTransition("recent");
}

function updateMindspaceEditPlacement() {
    const titleRow = main.querySelector(".document-title-row");
    if (titleRow) {
        mindspaceEditNavSlot.hidden = true;
        if (mindspaceEditWrapper.parentElement !== titleRow) {
            closeMindspaceEditMenu();
            titleRow.append(mindspaceEditWrapper);
        }
        mindspaceEditIcon.className = mindspaceEditMode
            ? "bi bi-x-lg function-icon"
            : "bi bi-three-dots-vertical function-icon";
        return;
    }

    const shouldBeInNavigation = !mindspaceEditMode;
    if (shouldBeInNavigation) {
        mindspaceEditNavSlot.hidden = false;
        if (mindspaceEditWrapper.parentElement !== mindspaceEditNavSlot) {
            closeMindspaceEditMenu();
            mindspaceEditNavSlot.append(mindspaceEditWrapper);
        }
        return;
    }

    mindspaceEditNavSlot.hidden = true;
    if (mindspaceEditWrapper.parentElement !== headerActions) {
        closeMindspaceEditMenu();
        headerActions.append(mindspaceEditWrapper);
    }
    mindspaceEditIcon.className = mindspaceEditMode
        ? "bi bi-x-lg function-icon"
        : "bi bi-pencil-square function-icon";
}

function setMindspaceEditMode(mode) {
    if (renamingMindspaceId) cancelInlineRename();
    if (!mode && mindspaceId !== null) {
        const titleInput = main.querySelector(".document-title-input");
        if (titleInput) {
            const openedMindspace = getOpenedMindspace();
            if (openedMindspace) {
                const title = document.createElement("h1");
                title.className = "document-title";
                updateOpenedMindspaceTitle(title, openedMindspace);
                titleInput.replaceWith(title);
            }
        }
    }
    mindspaceEditMode = mode;
    headerActions.classList.toggle("is-editing", Boolean(mode));
    mindspaceEditLabel.hidden = !mode;
    mindspaceEditToggle.classList.toggle("is-editing", Boolean(mode));
    mindspaceEditToggle.setAttribute("aria-label", mode ? "Bearbeitung beenden" : "MindSpaces bearbeiten");
    const modeNames = {
        favorite: "Favourisieren",
        private: "Privat schalten",
        rename: "Umbenennen",
        delete: "Löschen"
    };
    mindspaceEditStatus.textContent = mode ? `${modeNames[mode]}: MindSpace auswählen.` : "";
    main.classList.toggle("mindspace-editing", Boolean(mode));
    closeMindspaceEditMenu();
    updateMindspaceEditPlacement();
    if (!mode) {
        restoreSidebarAfterFunction();
        refreshVisibleMindspaceLists();
    }
}

function getRecentMindspaceIds() {
    const storedIdsValue = accountStorage.getItem(recentMindspacesStorageKey);
    if (!storedIdsValue) return [];

    const storedIds = JSON.parse(storedIdsValue);
    if (!Array.isArray(storedIds) || storedIds.some((id) => typeof id !== "string")) {
        throw new Error("Stored recent MindSpaces must be an array of IDs.");
    }

    const mindspaces = getMindspaces();
    const validIds = storedIds.map((id) => {
        if (mindspaces.some((mindspace) => mindspace.id === id)) return id;
        const matches = mindspaces.filter((mindspace) => mindspace.name === id);
        return matches.length === 1 ? matches[0].id : null;
    }).filter(Boolean);
    const ids = [...new Set(validIds)].slice(0, recentMindspacesLimit);
    if (ids.length !== storedIds.length || ids.some((id, index) => id !== storedIds[index])) {
        accountStorage.setItem(recentMindspacesStorageKey, JSON.stringify(ids));
    }
    return ids;
}

function renderRecentMindspaces() {
    const mindspacesById = new Map(getMindspaces().map((mindspace) => [mindspace.id, mindspace]));
    const ids = getRecentMindspaceIds();
    recentMindspaceList.replaceChildren();
    recentMindspaces.hidden = ids.length === 0;

    ids.forEach((id) => {
        const mindspace = mindspacesById.get(id);
        if (!mindspace) return;
        const item = document.createElement("li");
        item.append(createMindspaceLink(mindspace));
        recentMindspaceList.append(item);
    });
    updateSidebarClipping();
}

function rememberOpenedMindspace(id) {
    const ids = getRecentMindspaceIds().filter((recentId) => recentId !== id);
    ids.unshift(id);
    accountStorage.setItem(
        recentMindspacesStorageKey,
        JSON.stringify(ids.slice(0, recentMindspacesLimit))
    );
    renderRecentMindspaces();
}

function removeMindspaceIdFromRecentIds(id) {
    const ids = getRecentMindspaceIds().filter((recentId) => recentId !== id);
    accountStorage.setItem(recentMindspacesStorageKey, JSON.stringify(ids));
}

function normalizeDocumentEditorRootLine(editor) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !selection.isCollapsed ||
        !editor.contains(selection.anchorNode)) return;

    const isInline = (node) => node && (node.nodeType === Node.TEXT_NODE ||
        (node.nodeType === Node.ELEMENT_NODE && !["BR", "DIV", "P", "OL", "UL"].includes(node.tagName)));
    const anchor = selection.anchorNode;
    const offset = selection.anchorOffset;
    let node = anchor;
    if (node === editor) {
        node = isInline(editor.childNodes[offset - 1])
            ? editor.childNodes[offset - 1]
            : editor.childNodes[offset];
    } else {
        while (node && node.parentNode !== editor) node = node.parentNode;
    }
    if (!isInline(node)) return;

    let first = node;
    while (isInline(first.previousSibling)) first = first.previousSibling;
    const nodes = [];
    for (let current = first; isInline(current); current = current.nextSibling) nodes.push(current);
    if (!/^\s*(?:-|\d+\.)/.test(nodes.map((child) => child.textContent).join(""))) return;

    const start = Array.prototype.indexOf.call(editor.childNodes, first);
    const line = document.createElement("div");
    editor.insertBefore(line, first);
    line.append(...nodes);
    if (line.nextSibling && line.nextSibling.nodeName === "BR") line.nextSibling.remove();
    selection.collapse(anchor === editor ? line : anchor, anchor === editor ? offset - start : offset);
}

function getDocumentEditorLine(editor) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !selection.isCollapsed ||
        !editor.contains(selection.anchorNode)) return null;

    const element = selection.anchorNode.nodeType === Node.ELEMENT_NODE
        ? selection.anchorNode
        : selection.anchorNode.parentElement;
    if (!element || element.closest("li")) return null;

    const line = element.closest("p, div");
    return line && line !== editor && editor.contains(line) ? line : null;
}

function getDocumentEditorListItem(editor) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !selection.isCollapsed ||
        !editor.contains(selection.anchorNode)) return null;

    const element = selection.anchorNode.nodeType === Node.ELEMENT_NODE
        ? selection.anchorNode
        : selection.anchorNode.parentElement;
    const item = element && element.closest("li");
    return item && editor.contains(item) ? item : null;
}

function placeDocumentEditorCaret(item) {
    const range = document.createRange();
    range.selectNodeContents(item);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
}

function replaceDocumentEditorNodeWithEmptyLine(node) {
    const line = document.createElement("div");
    line.append(document.createElement("br"));
    node.replaceWith(line);
    placeDocumentEditorCaret(line);
    return line;
}

function exitDocumentEditorList(item, editor) {
    let list = item.parentElement;
    let rootList = list;
    while (rootList.parentElement && rootList.parentElement.tagName === "LI") {
        rootList = rootList.parentElement.parentElement;
    }
    const rootParent = rootList.parentNode;
    const nextNode = rootList.nextSibling;
    const previousItem = item.previousElementSibling;
    const canNestBullet = list.tagName === "OL" && list.parentElement === editor &&
        previousItem && !item.nextElementSibling;
    let splitAt = item;
    let trailingList = null;

    while (list && (list.tagName === "OL" || list.tagName === "UL")) {
        const parentItem = list.parentElement;
        const trailingItems = Array.from(list.children).slice(
            Array.prototype.indexOf.call(list.children, splitAt) + 1
        );
        const nextList = list.cloneNode(false);
        if (list.tagName === "OL") {
            nextList.start = list.start + Array.prototype.indexOf.call(list.children, splitAt) +
                (trailingList || splitAt === item ? 0 : 1);
        }
        if (trailingList) {
            const continuation = splitAt.cloneNode(false);
            continuation.append(trailingList);
            nextList.append(continuation);
        }
        nextList.append(...trailingItems);
        trailingList = nextList.children.length ? nextList : null;

        if (splitAt === item) item.remove();
        if (!list.children.length) list.remove();

        if (!parentItem || parentItem.tagName !== "LI") break;
        splitAt = parentItem;
        list = parentItem.parentElement;
    }

    const line = document.createElement("div");
    line.append(document.createElement("br"));
    rootParent.insertBefore(line, nextNode);
    if (trailingList) line.after(trailingList);
    placeDocumentEditorCaret(line);
    return canNestBullet ? { line, parentItem: previousItem } : null;
}

function continueDocumentEditorOrderedList(item, editor) {
    const list = item.parentElement;
    const parentItem = list.parentElement;
    const orderedList = parentItem && parentItem.parentElement;
    if (list.tagName !== "UL" || !parentItem || parentItem.tagName !== "LI" ||
        !orderedList || orderedList.tagName !== "OL") return false;

    const nextItem = document.createElement("li");
    nextItem.append(document.createElement("br"));
    if (!item.nextElementSibling && list === parentItem.lastElementChild) {
        item.remove();
        if (!list.children.length) list.remove();
        parentItem.after(nextItem);
    } else {
        const nextNumber = orderedList.start +
            Array.prototype.indexOf.call(orderedList.children, parentItem) + 1;
        exitDocumentEditorList(item, editor);
        const line = getDocumentEditorLine(editor);
        const nextList = document.createElement("ol");
        nextList.start = nextNumber;
        nextList.append(nextItem);
        line.replaceWith(nextList);
    }
    placeDocumentEditorCaret(nextItem);
    return true;
}

function insertDocumentEditorIndent(editor, editorState) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !editor.contains(selection.anchorNode)) return;

    const range = selection.getRangeAt(0);
    range.deleteContents();
    const indentation = document.createTextNode("    ");
    range.insertNode(indentation);

    const caret = document.createRange();
    caret.setStart(indentation, indentation.length);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);

    editorState.tabIndentations.push(indentation);
}

function removeDocumentEditorIndent(editor, editorState) {
    const indentation = editorState.tabIndentations[editorState.tabIndentations.length - 1];
    const selection = window.getSelection();
    const parent = indentation && indentation.parentNode;
    if (!indentation || !selection || !editor.contains(indentation) ||
        !parent || indentation.textContent !== "    ") return false;

    const offset = Array.prototype.indexOf.call(parent.childNodes, indentation);
    indentation.remove();
    const caret = document.createRange();
    caret.setStart(parent, offset);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);
    editorState.tabIndentations.pop();
    return true;
}

function convertDocumentEditorLineToList(line, editorState) {
    const text = line.textContent;
    if (/[\r\n]/.test(text)) return;

    const nesting = editorState.listNesting;
    const nestedBullet = nesting && nesting.line === line &&
        nesting.parentItem.isConnected && line.previousElementSibling === nesting.parentItem.parentElement;
    if (/^\s*-\s*$/.test(text) && !nestedBullet) return;

    const bulletMatch = text.match(/^\s*-(?:\s+)?/);
    const orderedMatch = text.match(/^\s*(\d+)\.\s*/);
    const match = bulletMatch || orderedMatch;
    if (!match) return null;

    const selection = window.getSelection();
    const caretRange = document.createRange();
    caretRange.selectNodeContents(line);
    caretRange.setEnd(selection.anchorNode, selection.anchorOffset);
    const caretOffset = Math.max(0, caretRange.toString().length - match[0].length);
    const list = document.createElement(bulletMatch ? "ul" : "ol");
    if (orderedMatch) list.start = Number.parseInt(orderedMatch[1], 10);

    const item = document.createElement("li");
    const content = text.slice(match[0].length);
    if (content) {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        let remaining = match[0].length;
        let textNode = walker.nextNode();
        while (textNode && remaining) {
            const length = Math.min(remaining, textNode.length);
            textNode.deleteData(0, length);
            remaining -= length;
            textNode = walker.nextNode();
        }
        item.append(...line.childNodes);
    } else {
        item.append(document.createElement("br"));
        editorState.pendingListSpace = item;
    }

    list.append(item);
    if (bulletMatch && nestedBullet) {
        nesting.parentItem.append(list);
        line.remove();
    } else {
        line.replaceWith(list);
    }
    editorState.listNesting = null;
    if (content) {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        let remaining = caretOffset;
        let textNode = walker.nextNode();
        while (textNode && remaining > textNode.length) {
            remaining -= textNode.length;
            textNode = walker.nextNode();
        }
        if (textNode) selection.collapse(textNode, remaining);
    } else {
        placeDocumentEditorCaret(item);
    }
    return item;
}

function handleDocumentEditorKeydown(editor, event, editorState) {
    if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        insertDocumentEditorIndent(editor, editorState);
        return;
    }

    if (event.key === "Backspace") {
        if (removeDocumentEditorIndent(editor, editorState)) {
            event.preventDefault();
            return;
        }
    }

    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
        event.isComposing) return;
    handleDocumentEditorEnter(editor, event, editorState);
}

function handleDocumentEditorEnter(editor, event, editorState) {
    editorState.tabIndentations = [];

    normalizeDocumentEditorRootLine(editor);
    const listItem = getDocumentEditorListItem(editor);
    if (listItem && !listItem.textContent.trim()) {
        event.preventDefault();
        if (continueDocumentEditorOrderedList(listItem, editor)) {
            editorState.listNesting = null;
            editorState.pendingListSpace = null;
        } else {
            editorState.listNesting = exitDocumentEditorList(listItem, editor);
        }
        editor.dispatchEvent(new Event("input", { bubbles: true }));
        return;
    }

    const line = getDocumentEditorLine(editor);
    if (!line || !/^\s*(?:-|\d+\.)\s*$/.test(line.textContent)) return;

    event.preventDefault();
    replaceDocumentEditorNodeWithEmptyLine(line);
    editorState.listNesting = null;
    editor.dispatchEvent(new Event("input", { bubbles: true }));
}

function handleDocumentEditorInput(editor, editorState) {
    normalizeDocumentEditorRootLine(editor);
    const line = getDocumentEditorLine(editor);
    if (editorState.pendingListSpace && editorState.pendingListSpace.textContent) {
        editorState.pendingListSpace = null;
    }
    if (editorState.listNesting && (editorState.listNesting.line !== line ||
        !/^\s*(?:-|$)/.test(line.textContent))) {
        editorState.listNesting = null;
    }
    if (line) convertDocumentEditorLineToList(line, editorState);
}

function confirmMindspaceDeletion() {
    return new Promise((resolve) => {
        deleteConfirmation.addEventListener("close", () => {
            resolve(deleteConfirmation.returnValue === "yes");
        }, { once: true });
        deleteConfirmation.returnValue = "no";
        showMindspaceModal(deleteConfirmation);
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });
}

function describeConflictFavorite(mindspace) {
    const icon = favoriteIconChoices.find((choice) => choice.id === (mindspace.favoriteIcon || "star"));
    return `Favorite: ${mindspace.favorite ? "On" : "Off"} · Icon: ${icon.label}`;
}

function renderConflictVersions() {
    Object.entries(conflictVersions).forEach(([key, elements]) => {
        const version = conflictState.versions[key];
        if (elements.section) {
            elements.section.hidden = version === undefined;
            if (version === undefined) return;
        }
        elements.name.textContent = version ? version.name : "Deleted";
        elements.favorite.textContent = version ? describeConflictFavorite(version) : "";
        elements.content.hidden = version === null;
        elements.content.innerHTML = version ? sanitizeMindspaceContent(version.content || "") : "";
        elements.button.textContent = version ? "Use as starting version" : "Accept deletion";
        elements.button.setAttribute("aria-pressed", String(key === conflictState.selected));
    });
}

function removeSavedConflictDrafts() {
    Object.keys(conflictVersions).filter((key) => key.startsWith("savedDraft")).forEach((key) => {
        conflictVersions[key].section.remove();
        delete conflictVersions[key];
    });
}

function addSavedConflictDraft(mindspace, index) {
    const key = `savedDraft${index}`;
    const section = document.createElement("section");
    section.className = "conflict-version";
    section.id = `conflict-saved-draft-${index}`;
    const title = document.createElement("h3");
    title.id = `${section.id}-title`;
    title.textContent = "Earlier draft";
    section.setAttribute("aria-labelledby", title.id);
    const name = document.createElement("p");
    const favorite = document.createElement("p");
    favorite.className = "conflict-favorite";
    const content = document.createElement("div");
    content.className = "conflict-content";
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-controls", "conflict-result");
    button.addEventListener("click", () => selectConflictVersion(key));
    section.append(title, name, favorite, content, button);
    conflictDialog.querySelector(".conflict-versions").append(section);
    conflictVersions[key] = { section, name, favorite, content, button };
    conflictState.versions[key] = mindspace;
}

function collectConflictDrafts(state, current) {
    const drafts = [];
    for (const [source, version] of Object.entries(state.versions)) {
        if (source === state.selected || !version) continue;
        const draft = state.drafts[source];
        let value = source === "draft" || source.startsWith("savedDraft") ? version : null;
        if (draft) {
            const edited = { ...version, name: draft.name };
            if (draft.contentChanged) edited.content = draft.content;
            if (JSON.stringify(edited) !== JSON.stringify(version) || value) value = edited;
        }
        if (value && JSON.stringify(value) !== JSON.stringify(current) &&
            !drafts.some((item) => JSON.stringify(item) === JSON.stringify(value))) drafts.push(value);
    }
    return drafts;
}

function selectConflictVersion(source) {
    if (!conflictState) throw new Error("No MindSpace conflict is open.");
    if (conflictState.selected && conflictState.selectedVersion) {
        conflictState.drafts[conflictState.selected] = {
            name: conflictResultName.value,
            content: sanitizeMindspaceContent(conflictResultContent.innerHTML),
            contentChanged: conflictState.contentChanged
        };
    }

    const version = conflictState.versions[source];
    const draft = conflictState.drafts[source];
    conflictState.selected = source;
    conflictState.selectedVersion = version;
    conflictResultName.disabled = version === null;
    Object.entries(conflictVersions).forEach(([key, elements]) => {
        elements.button.setAttribute("aria-pressed", String(key === source));
    });
    conflictError.hidden = true;
    conflictConfirm.disabled = false;
    if (version === null) {
        conflictResult.hidden = true;
        return;
    }
    conflictState.contentChanged = draft ? draft.contentChanged : false;
    conflictEditorState = { tabIndentations: [], listNesting: null, pendingListSpace: null };
    conflictResultName.value = draft ? draft.name : version.name;
    conflictResultContent.innerHTML = draft ? draft.content : sanitizeMindspaceContent(version.content || "");
    conflictResultFavorite.textContent = describeConflictFavorite(version);
    const sourceLabels = {
        local: "This device", account: "Account",
        previousLocal: "Earlier device version", previousAccount: "Earlier account version", draft: "Your draft"
    };
    document.getElementById("conflict-result-title").textContent =
        `Result · Starting version: ${sourceLabels[source] || "Earlier draft"}`;
    conflictResult.hidden = false;
    conflictResult.scrollIntoView({ block: "nearest" });
}

export function requestMindspaceConflictResolution({ local, account, previousLocal, previousAccount, onConfirm = null }) {
    if (conflictDialog.open) throw new Error("A MindSpace conflict is already open.");
    const versions = [local, account, previousLocal, previousAccount];
    const present = versions.filter((version) => version !== null && version !== undefined);
    if (present.length === 0 || local === undefined || account === undefined ||
        present.some((version) => !isValidMindspace(version) || version.private !== false || !version.id) ||
        present.some((version) => version.id !== present[0].id)) {
        throw new TypeError("A conflict requires public versions or a deletion of the same MindSpace.");
    }

    conflictState = {
        versions: Object.fromEntries(Object.entries({ local, account, previousLocal, previousAccount, draft: undefined })
            .map(([key, version]) => [key, version ? { ...version } : version])),
        drafts: {},
        selected: null,
        selectedVersion: null,
        contentChanged: false,
        resolution: null,
        onConfirm,
        busy: false
    };
    renderConflictVersions();
    conflictResult.hidden = true;
    conflictResultName.disabled = false;
    conflictConfirm.disabled = true;
    conflictError.hidden = true;
    conflictInstructions.textContent = local && account
        ? "Choose a starting version. You can edit its name and text before confirming."
        : "One version was deleted. Choose whether to keep the other version or accept the deletion.";
    conflictDialog.returnValue = "cancel";
    conflictDialog.scrollTop = 0;

    return new Promise((resolve, reject) => {
        const onClose = () => {
            const resolution = conflictState.resolution;
            conflictState = null;
            conflictEditorState = null;
            Object.values(conflictVersions).forEach((elements) => {
                elements.button.disabled = false;
                elements.name.textContent = "";
                elements.favorite.textContent = "";
                elements.content.replaceChildren();
            });
            removeSavedConflictDrafts();
            conflictResultName.value = "";
            conflictResultContent.contentEditable = "true";
            conflictCancel.textContent = "Cancel";
            conflictResultFavorite.textContent = "";
            conflictResultContent.replaceChildren();
            resolve(resolution);
        };
        conflictDialog.addEventListener("close", onClose, { once: true });
        try {
            showMindspaceModal(conflictDialog);
        } catch (error) {
            conflictDialog.removeEventListener("close", onClose);
            conflictState = null;
            reject(error);
        }
    });
}

Object.entries(conflictVersions).forEach(([source, elements]) => {
    elements.button.addEventListener("click", () => selectConflictVersion(source));
});

conflictResultContent.addEventListener("input", () => {
    conflictState.contentChanged = true;
    conflictEditorState.tabIndentations = [];
    handleDocumentEditorInput(conflictResultContent, conflictEditorState);
});
conflictResultContent.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") handleDocumentEditorKeydown(conflictResultContent, event, conflictEditorState);
});
conflictResultContent.addEventListener("beforeinput", (event) => {
    if (conflictEditorState.pendingListSpace && event.inputType === "insertText") {
        const skipSpace = event.data === " " &&
            getDocumentEditorListItem(conflictResultContent) === conflictEditorState.pendingListSpace;
        conflictEditorState.pendingListSpace = null;
        if (skipSpace) {
            event.preventDefault();
            return;
        }
    }
    if (event.inputType === "insertParagraph" && !event.isComposing) {
        handleDocumentEditorEnter(conflictResultContent, event, conflictEditorState);
    }
});

conflictForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (event.submitter?.value !== "confirm") {
        closeMindspaceModal(conflictDialog, "cancel");
        return;
    }
    const state = conflictState;
    if (!state || state.busy || !state.selected) return;
    const selected = state.selectedVersion;
    if (selected !== null && !conflictResultName.value.trim()) {
        conflictError.textContent = "Enter a name for the result.";
        conflictError.hidden = false;
        conflictResultName.focus();
        return;
    }
    const mindspace = selected === null ? null : { ...selected, name: conflictResultName.value };
    if (mindspace && state.contentChanged) {
        mindspace.content = sanitizeMindspaceContent(conflictResultContent.innerHTML);
    }
    const resolution = { mindspace };
    state.busy = true;
    conflictCancel.textContent = "Close";
    conflictConfirm.disabled = true;
    conflictResultName.disabled = true;
    conflictResultContent.contentEditable = "false";
    Object.values(conflictVersions).forEach((elements) => { elements.button.disabled = true; });
    try {
        const result = state.onConfirm ? await state.onConfirm(resolution) : { status: "resolved" };
        if (conflictState !== state || !conflictDialog.open || closingDialogs.has(conflictDialog)) return;
        if (result.status === "resolved") {
            state.resolution = resolution;
            closeMindspaceModal(conflictDialog, "confirm");
            return;
        }
        if (result.status === "changed") {
            const savedDrafts = collectConflictDrafts(state, mindspace);
            removeSavedConflictDrafts();
            state.versions = { ...result.versions, draft: mindspace };
            state.drafts = {};
            state.selected = "draft";
            state.selectedVersion = mindspace;
            savedDrafts.forEach((item, index) => addSavedConflictDraft(item, index));
            renderConflictVersions();
            if (mindspace) {
                document.getElementById("conflict-result-title").textContent = "Result · Starting version: Your draft";
            }
        }
        conflictError.textContent = result.message;
        conflictError.hidden = false;
    } catch (error) {
        console.error("Could not save the MindSpace conflict decision.", error);
        if (conflictState === state && conflictDialog.open && !closingDialogs.has(conflictDialog)) {
            conflictError.textContent = "Could not save your choice. Your draft is still here; try again.";
            conflictError.hidden = false;
        }
    } finally {
        if (conflictState === state && conflictDialog.open && !closingDialogs.has(conflictDialog)) {
            state.busy = false;
            conflictCancel.textContent = "Cancel";
            conflictConfirm.disabled = false;
            conflictResultName.disabled = state.selectedVersion === null;
            conflictResultContent.contentEditable = "true";
            Object.values(conflictVersions).forEach((elements) => { elements.button.disabled = false; });
        }
    }
});

function conflictDialogVersions(versions) {
    if (versions.status !== "available" || !versions.account) return null;
    const savedLocal = versions.saved.local;
    const savedAccount = versions.saved.account.mindspace;
    const account = versions.account.mindspace;
    return {
        local: versions.local,
        account,
        previousLocal: JSON.stringify(savedLocal) === JSON.stringify(versions.local) ? undefined : savedLocal,
        previousAccount: JSON.stringify(savedAccount) === JSON.stringify(account) ? undefined : savedAccount
    };
}

accountSyncReview.addEventListener("click", async () => {
    const controller = websiteSync;
    const conflict = websiteSyncConflicts.find((item) => item.type === "edit" || item.type === "deletion");
    if (!controller || !conflict || conflictDialog.open) return;
    if (mindspaceId === conflict.id) {
        accountSyncStatus.textContent = "Close this MindSpace before reviewing its versions.";
        return;
    }

    accountSyncReview.disabled = true;
    try {
        let reviewed = await controller.inspectConflict(conflict);
        if (websiteSync !== controller) return;
        const versions = conflictDialogVersions(reviewed);
        if (!versions) {
            accountSyncStatus.textContent = "Could not check these versions. Your MindSpace is unchanged.";
            return;
        }
        await requestMindspaceConflictResolution({
            ...versions,
            async onConfirm({ mindspace }) {
                const result = await controller.resolveConflict(conflict, mindspace, reviewed);
                if (websiteSync !== controller) throw new Error("The MindSpace account session changed.");
                if (result.status === "resolved") {
                    websiteSyncConflicts = websiteSyncConflicts.filter((item) => item.id !== conflict.id);
                    accountSyncReview.hidden = !websiteSyncConflicts.some((item) =>
                        item.scope !== "private" && (item.type === "edit" || item.type === "deletion"));
                    accountSyncStatus.textContent = websiteSyncConflicts.some((item) => item.scope === "private")
                        ? "Your choice was saved. Conflicting private versions are preserved securely; review support is still in progress."
                        : websiteSyncConflicts.length
                            ? "More MindSpaces need attention before they can sync."
                            : "Your choice was saved.";
                    try {
                        if (mindspaceId === null && !renamingMindspaceId && !mindspaceEditMode) renderMindspaces();
                        renderRecentMindspaces();
                    } catch (error) {
                        console.error("Could not refresh the MindSpace list after resolving a conflict.", error);
                        accountSyncStatus.textContent = "Your choice was saved. Reload to update the list.";
                    }
                    return { status: "resolved" };
                }
                if (result.status === "editor-open") {
                    return {
                        status: "blocked",
                        message: "Close this MindSpace in all tabs before confirming. Your draft is still here."
                    };
                }
                if (result.status === "local-changed" || result.status === "account-changed") {
                    const latest = await controller.inspectConflict(conflict);
                    if (websiteSync !== controller) throw new Error("The MindSpace account session changed.");
                    const updated = conflictDialogVersions(latest);
                    if (updated) {
                        reviewed = latest;
                        return {
                            status: "changed",
                            versions: updated,
                            message: "A version changed. Review the updated versions before confirming again."
                        };
                    }
                }
                return {
                    status: "blocked",
                    message: "These versions could not be checked. Your draft is still here."
                };
            }
        });
    } catch (error) {
        console.error("Could not review the MindSpace conflict.", error);
        if (websiteSync === controller) {
            accountSyncStatus.textContent = "Could not check these versions. Your MindSpace is unchanged.";
        }
    } finally {
        accountSyncReview.disabled = false;
    }
});

function requestPrivateVaultDialog({ mode, title, message, recoveryKey = "", validator = null }) {
    return new Promise((resolve) => {
        privateVaultDialogMode = mode;
        privateVaultDialogValidator = validator;
        privateVaultDialogResult = null;
        privateVaultDialogResolve = resolve;
        privateVaultTitle.textContent = title;
        privateVaultMessage.textContent = message;
        privateVaultKeyLabel.textContent = recoveryKey;
        privateVaultKeyDisplay.hidden = mode !== "setup";
        privateVaultRecoveryLabel.hidden = mode !== "recovery";
        privateVaultConfirmLabel.hidden = mode !== "setup";
        privateVaultSavedCheckbox.checked = false;
        privateVaultRecoveryKeyInput.value = "";
        privateVaultError.textContent = "";
        privateVaultError.hidden = true;
        privateVaultSubmit.disabled = mode === "setup";
        privateVaultDialog.returnValue = "cancel";
        privateVaultDialog.addEventListener("close", () => {
            const result = privateVaultDialogResult;
            privateVaultDialogResult = null;
            privateVaultDialogMode = null;
            privateVaultDialogValidator = null;
            privateVaultKeyLabel.textContent = "";
            privateVaultRecoveryKeyInput.value = "";
            privateVaultSavedCheckbox.checked = false;
            privateVaultError.textContent = "";
            privateVaultError.hidden = true;
            const finish = privateVaultDialogResolve;
            privateVaultDialogResolve = null;
            finish(result);
        }, { once: true });
        showMindspaceModal(privateVaultDialog);
        if (mode === "recovery") privateVaultRecoveryKeyInput.focus();
        else privateVaultSavedCheckbox.focus();
    });
}

privateVaultSavedCheckbox.addEventListener("change", () => {
    privateVaultSubmit.disabled = privateVaultDialogMode === "setup" && !privateVaultSavedCheckbox.checked;
});

privateVaultForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (event.submitter && event.submitter.value === "cancel") {
        privateVaultDialogResult = null;
        await closeMindspaceModal(privateVaultDialog, "cancel");
        return;
    }

    if (privateVaultDialogMode === "setup") {
        if (!privateVaultSavedCheckbox.checked) {
            privateVaultError.textContent = "Save the recovery key before continuing.";
            privateVaultError.hidden = false;
            return;
        }
        privateVaultDialogResult = true;
        await closeMindspaceModal(privateVaultDialog, "confirm");
        return;
    }

    if (privateVaultDialogMode !== "recovery" || !privateVaultDialogValidator) return;
    const recoveryKey = privateVaultRecoveryKeyInput.value.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(recoveryKey)) {
        privateVaultError.textContent = "Enter the 43-character recovery key.";
        privateVaultError.hidden = false;
        privateVaultRecoveryKeyInput.select();
        return;
    }
    privateVaultSubmit.disabled = true;
    try {
        const result = await privateVaultDialogValidator(recoveryKey);
        if (!result) {
            privateVaultError.textContent = "The recovery key could not unlock this vault.";
            privateVaultError.hidden = false;
            privateVaultRecoveryKeyInput.select();
            return;
        }
        privateVaultDialogResult = result;
        await closeMindspaceModal(privateVaultDialog, "confirm");
    } catch (error) {
        console.error("Could not unlock the private vault with the recovery key.", error);
        privateVaultError.textContent = "The recovery key could not unlock this vault.";
        privateVaultError.hidden = false;
        privateVaultRecoveryKeyInput.select();
    } finally {
        privateVaultSubmit.disabled = false;
    }
});

async function authenticateForPrivateVault(prfSalt) {
    const accountAuth = await getAccountAuth();
    return accountAuth.authenticateForPrivateVault(prfSalt);
}

async function createPrivateVault() {
    const prfSalt = createPrfSalt();
    const authentication = await authenticateForPrivateVault(prfSalt);
    try {
        if (authentication.uid !== activeAccountUid) {
            throw new Error("The verified account session changed.");
        }
        const key = await createVaultKey();
        const recoveryKey = createRecoveryKey();
        const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, recoveryKey);
        let passkeyWrappers = [];
        if (authentication.prfOutput) {
            passkeyWrappers = [await wrapVaultKeyWithPasskey(
                key,
                authentication.prfOutput,
                authentication.credentialId,
                prfSalt
            )];
        }
        const vault = {
            version: 1,
            accountUid: authentication.uid,
            prfSalt,
            passkeyWrappers,
            recoveryWrapper
        };
        const setupConfirmed = await requestPrivateVaultDialog({
            mode: "setup",
            title: "Save your recovery key",
            message: authentication.prfOutput
                ? "Private MindSpaces use your passkey for device authentication. Keep this recovery key safe: it is the only way to unlock the vault if all usable passkeys are lost."
                : "This authenticator did not provide WebAuthn PRF support. You can continue, but each private-space unlock will require both account sign-in and this recovery key.",
            recoveryKey
        });
        if (!setupConfirmed) return null;
        if (websiteSyncEnabled) {
            const recoveryRepository = await createPrivateVaultRecoveryRepository(authentication.uid);
            const result = await recoveryRepository.compareAndSet(null, vault);
            if (result.status !== "saved") {
                throw new Error("A private vault is already registered for this account. Restore it with its recovery key.");
            }
        }
        privateVaultRepository.save(vault);
        return { key, vault };
    } finally {
        authentication.prfOutput?.fill(0);
    }
}

async function requestVaultRecoveryKey(vault) {
    return requestPrivateVaultDialog({
        mode: "recovery",
        title: "Unlock with recovery key",
        message: "This passkey cannot unlock the private vault on this device. Enter the recovery key you saved when setting up private MindSpaces.",
        validator: async (recoveryKey) => {
            try {
                return await unwrapVaultKeyWithRecoveryKey(vault.recoveryWrapper, recoveryKey);
            } catch (error) {
                if (error && error.name === "OperationError") return null;
                throw error;
            }
        }
    });
}

async function unlockPrivateVault(vault) {
    if (!vault) throw new Error("No private vault is set up for this MindSpace.");
    const authentication = await authenticateForPrivateVault(vault.prfSalt);
    try {
        if (authentication.uid !== activeAccountUid) {
            throw new Error("The verified account session changed.");
        }
        const wrapper = authentication.uid === vault.accountUid
            ? vault.passkeyWrappers.find((item) => item.credentialId === authentication.credentialId)
            : null;
        let key = null;

        if (wrapper && authentication.prfOutput) {
            try {
                key = await unwrapVaultKeyWithPasskey(wrapper, authentication.prfOutput, vault.prfSalt);
            } catch (error) {
                if (!error || error.name !== "OperationError") throw error;
            }
        }

        if (!key) {
            key = await requestVaultRecoveryKey(vault);
            if (!key) return null;
            if (authentication.prfOutput) {
                const newWrapper = await wrapVaultKeyWithPasskey(
                    key,
                    authentication.prfOutput,
                    authentication.credentialId,
                    vault.prfSalt
                );
                vault.passkeyWrappers = [
                    ...vault.passkeyWrappers.filter((item) => item.credentialId !== authentication.credentialId),
                    newWrapper
                ];
                vault.accountUid = authentication.uid;
                privateVaultRepository.save(vault);
            }
        }

        return { key, vault };
    } finally {
        authentication.prfOutput?.fill(0);
    }
}

async function getPrivateVaultKey(createIfMissing = false) {
    try {
        let vault = privateVaultRepository.get();
        if (!vault && websiteSyncEnabled) {
            const recoveryRepository = await createPrivateVaultRecoveryRepository(activeAccountUid);
            const recoveryRecord = await recoveryRepository.get();
            if (recoveryRecord) {
                vault = createPrivateVaultFromRecoveryRecord(recoveryRecord, activeAccountUid);
                const recoveredVault = await unlockPrivateVault(vault);
                if (!recoveredVault) return null;
                privateVaultRepository.save(vault);
                return recoveredVault.key;
            }
        }
        if (!vault && !createIfMissing) {
            throw new Error("The private vault data is missing. This MindSpace cannot be unlocked safely.");
        }
        const unlockedVault = vault
            ? await unlockPrivateVault(vault)
            : await createPrivateVault();
        return unlockedVault ? unlockedVault.key : null;
    } catch (error) {
        console.error("Could not unlock the private vault.", error);
        accountSyncStatus.textContent = error instanceof Error
            ? error.message
            : "Private MindSpace access could not be completed.";
        return null;
    }
}

async function replacePrivateVaultRecoveryKey() {
    try {
        const vault = privateVaultRepository.get();
        if (!vault) {
            const key = await getPrivateVaultKey(true);
            if (key) accountSyncStatus.textContent = "Recovery key set up. Store it safely.";
            return;
        }

        const key = await getPrivateVaultKey();
        if (!key) return;
        const recoveryRepository = websiteSyncEnabled
            ? await createPrivateVaultRecoveryRepository(activeAccountUid)
            : null;
        const currentRecoveryRecord = recoveryRepository
            ? await recoveryRepository.get()
            : null;
        if (currentRecoveryRecord && currentRecoveryRecord.prfSalt !== vault.prfSalt) {
            throw new Error("The private vault changed on another device. Reload before replacing its recovery key.");
        }
        const recoveryKey = createRecoveryKey();
        const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, recoveryKey);
        const confirmed = await requestPrivateVaultDialog({
            mode: "setup",
            title: "Replace recovery key",
            message: "This replaces the current recovery key. MindSpace backups made earlier may still contain the previous wrapped key.",
            recoveryKey
        });
        if (!confirmed) return;

        if (recoveryRepository) {
            const result = await recoveryRepository.compareAndSet(
                currentRecoveryRecord ? currentRecoveryRecord.revision : null,
                { ...vault, recoveryWrapper }
            );
            if (result.status !== "saved") {
                throw new Error("The private vault changed on another device. No recovery key was replaced; reload and try again.");
            }
        }
        vault.recoveryWrapper = recoveryWrapper;
        privateVaultRepository.save(vault);
        accountSyncStatus.textContent = "Recovery key replaced. Store the new key safely.";
    } catch (error) {
        console.error("Could not replace the private-vault recovery key.", error);
        accountSyncStatus.textContent = error instanceof Error
            ? error.message
            : "The recovery key could not be replaced.";
    }
}

async function promptToUnlockMindspace(mindspace, { persistHydration = true } = {}) {
    try {
        const key = await getPrivateVaultKey();
        if (!key) return null;
        const unlocked = mindspace.privateSyncPayload
            ? await decryptPrivateMindspaceEnvelope(mindspace.privateSyncPayload, key, mindspace.id)
            : null;
        const content = unlocked
            ? unlocked.content
            : await decryptVaultContent(mindspace.privateContent, key, mindspace.id);
        const mindspaces = getMindspaces();
        const storedMindspace = mindspaces.find((item) => item.id === mindspace.id);
        if (!storedMindspace || !storedMindspace.private ||
            JSON.stringify(storedMindspace.privateSyncPayload) !== JSON.stringify(mindspace.privateSyncPayload)) {
            throw new Error("This private MindSpace changed while it was being unlocked. Please try again.");
        }

        const needsLocalHydration = !storedMindspace.privateContent ||
            !storedMindspace.privateSyncPayload ||
            (unlocked && (storedMindspace.name !== unlocked.name ||
                storedMindspace.favorite !== unlocked.favorite ||
                storedMindspace.favoriteIcon !== unlocked.favoriteIcon));
        if (unlocked) {
            storedMindspace.name = unlocked.name;
            storedMindspace.favorite = unlocked.favorite;
            if (unlocked.favoriteIcon === undefined) delete storedMindspace.favoriteIcon;
            else storedMindspace.favoriteIcon = unlocked.favoriteIcon;
            storedMindspace.privateSyncPayload = mindspace.privateSyncPayload;
        } else {
            storedMindspace.privateSyncPayload = await encryptPrivateMindspaceEnvelope({
                id: storedMindspace.id,
                name: storedMindspace.name,
                favorite: storedMindspace.favorite,
                favoriteIcon: storedMindspace.favoriteIcon,
                content: sanitizeMindspaceContent(content)
            }, key);
        }
        if (needsLocalHydration || !unlocked) {
            storedMindspace.privateContent = await encryptPrivateVaultMindspaceContent(content, key, mindspace.id);
            if (persistHydration) {
                await saveMindspaces(mindspaces, { skipPrivateSyncPayloadRefresh: true });
            }
        }
        Object.assign(mindspace, storedMindspace);
        return { key, content };
    } catch (error) {
        console.error("Could not unlock the private MindSpace.", error);
        accountSyncStatus.textContent = error instanceof Error
            ? error.message
            : "Private MindSpace access could not be completed.";
        return null;
    }
}

function getCurrentMindspaceContent(mindspace) {
    const state = mindspaceDocumentStates.get(mindspace.id);
    if (state) return sanitizeMindspaceContent(state.editor.innerHTML);
    return mindspace.content || "";
}

async function setMindspacePrivate(mindspace) {
    if (mindspace.private) {
        const documentState = mindspaceDocumentStates.get(mindspace.id);
        const existingKey = unlockedMindspaceKeys.get(mindspace.id);
        let content;
        if (documentState && existingKey) {
            content = getCurrentMindspaceContent(mindspace);
        } else {
            const unlocked = await promptToUnlockMindspace(mindspace, { persistHydration: false });
            if (!unlocked) return false;
            content = unlocked.content;
        }

        mindspace.private = false;
        mindspace.content = content;
        delete mindspace.privateContent;
        delete mindspace.privateSyncPayload;
        clearMindspaceIdleTimer();
        unlockedMindspaceKeys.delete(mindspace.id);
        return true;
    }

    const key = await getPrivateVaultKey(true);
    if (!key) return false;
    const content = getCurrentMindspaceContent(mindspace);
    const privateContent = await encryptPrivateVaultMindspaceContent(content, key, mindspace.id);
    const privateSyncPayload = await encryptPrivateMindspaceEnvelope({
        id: mindspace.id,
        name: mindspace.name,
        favorite: mindspace.favorite,
        favoriteIcon: mindspace.favoriteIcon,
        content
    }, key);
    mindspace.private = true;
    mindspace.privateContent = privateContent;
    mindspace.privateSyncPayload = privateSyncPayload;
    delete mindspace.content;
    if (mindspaceDocumentStates.has(mindspace.id)) {
        unlockedMindspaceKeys.set(mindspace.id, key);
    }
    return true;
}

async function verifyMindspaceAccess(mindspace) {
    if (!mindspace.private) return true;

    const unlocked = await promptToUnlockMindspace(mindspace);
    if (!unlocked) return false;
    privateMetadataAccessKeys.set(mindspace.id, unlocked.key);
    return true;
}

async function persistMindspaceDocument(mindspaceId, state) {
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) throw new Error("The MindSpace no longer exists; its unsaved text has been retained.");

    const content = sanitizeMindspaceContent(state.editor.innerHTML);
    if (mindspace.private) {
        const key = unlockedMindspaceKeys.get(mindspace.id);
        if (!key || !mindspace.privateContent) {
            throw new Error("The private MindSpace is locked and cannot be saved.");
        }
        if (mindspace.privateContent.version !== 3) {
            throw new Error("This private MindSpace format is not supported.");
        }
        mindspace.privateContent = await encryptPrivateVaultMindspaceContent(content, key, mindspace.id);
        mindspace.privateSyncPayload = await encryptPrivateMindspaceEnvelope({
            id: mindspace.id,
            name: mindspace.name,
            favorite: mindspace.favorite,
            favoriteIcon: mindspace.favoriteIcon,
            content
        }, key);
        delete mindspace.content;
    } else {
        mindspace.content = content;
    }

    await saveMindspaces(mindspaces, { skipPrivateSyncPayloadRefresh: true });
}

function enqueueMindspaceDocumentSave(mindspaceId, state) {
    state.saveQueue = state.saveQueue.then(() => {
        state.saveError = null;
        const savingVersion = state.editVersion;
        const status = document.getElementById("document-save-status");
        if (status) status.textContent = "Saving…";
        return persistMindspaceDocument(mindspaceId, state).then(() => {
            state.savedVersion = savingVersion;
            if (status && state.savedVersion === state.editVersion) status.textContent = "Saved on this device";
        });
    }).catch((error) => {
        state.saveError = error;
        console.error("Could not save the MindSpace document.", error);
        mindspaceEditStatus.textContent = "Could not save MindSpace changes.";
        const status = document.getElementById("document-save-status");
        if (status) status.textContent = "Could not save changes";
    });
}

function scheduleMindspaceDocumentSave(mindspaceId, state) {
    const status = document.getElementById("document-save-status");
    if (status) status.textContent = "Unsaved changes";
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(() => {
        state.saveTimer = null;
        enqueueMindspaceDocumentSave(mindspaceId, state);
    }, 250);
}

async function flushMindspaceDocumentSave(mindspaceId) {
    const state = mindspaceDocumentStates.get(mindspaceId);
    if (!state) return;

    if (state.saveTimer !== null) {
        window.clearTimeout(state.saveTimer);
        state.saveTimer = null;
        enqueueMindspaceDocumentSave(mindspaceId, state);
    } else if (state.saveError) {
        enqueueMindspaceDocumentSave(mindspaceId, state);
    }
    await state.saveQueue;
    if (state.saveError) throw state.saveError;
}

async function flushAllMindspaceDocumentSaves() {
    for (const id of mindspaceDocumentStates.keys()) {
        await flushMindspaceDocumentSave(id);
    }
}

function clearMindspaceIdleTimer() {
    window.clearTimeout(mindspaceIdleTimer);
    mindspaceIdleTimer = null;
    idleMindspaceId = null;
    lastMindspaceActivityAt = 0;
}

function scheduleMindspaceIdleLock() {
    window.clearTimeout(mindspaceIdleTimer);
    mindspaceIdleTimer = null;

    if (!idleMindspaceId || !unlockedMindspaceKeys.has(idleMindspaceId) ||
        mindspaceTransitionInProgress || !lastMindspaceActivityAt) return;

    const mindspaceId = idleMindspaceId;
    const elapsed = Date.now() - lastMindspaceActivityAt;
    const remaining = Math.max(0, mindspaceIdleLockDelay - elapsed);
    mindspaceIdleTimer = window.setTimeout(() => {
        mindspaceIdleTimer = null;
        if (Date.now() - lastMindspaceActivityAt < mindspaceIdleLockDelay) {
            scheduleMindspaceIdleLock();
        } else {
            lockOpenedMindspace(mindspaceId);
        }
    }, remaining);
}

function startMindspaceIdleTimer(mindspaceId) {
    idleMindspaceId = mindspaceId;
    lastMindspaceActivityAt = Date.now();
    scheduleMindspaceIdleLock();
}

function resetMindspaceIdleTimer() {
    if (!idleMindspaceId || !unlockedMindspaceKeys.has(idleMindspaceId) ||
        mindspaceTransitionInProgress) return;

    lastMindspaceActivityAt = Date.now();
    scheduleMindspaceIdleLock();
}

async function lockOpenedMindspace(mindspaceId) {
    if (routeTransitionInProgress || mindspaceTransitionInProgress) return;
    clearMindspaceIdleTimer();
    const mindspace = getMindspaces().find((item) => item.id === mindspaceId);
    if (!mindspace || !mindspace.private || !unlockedMindspaceKeys.has(mindspaceId)) return;

    mindspaceTransitionInProgress = true;
    pageLayout.inert = true;
    let editorHidden = false;
    try {
        await flushMindspaceDocumentSave(mindspaceId);
        const state = mindspaceDocumentStates.get(mindspaceId);
        const latestMindspace = getMindspaces().find((item) => item.id === mindspaceId);
        if (!state || !latestMindspace) return;

        setMindspaceEditMode(null);
        editorHidden = true;
        await animateMindspaceTextTransition(
            latestMindspace,
            state.editor.innerHTML,
            latestMindspace.privateContent.preview,
            "ltr"
        );
        unlockedMindspaceKeys.delete(mindspaceId);
        mindspaceDocumentStates.delete(mindspaceId);
        showLockedMindspaceDocument(latestMindspace);
    } catch (error) {
        console.error("Could not lock the MindSpace.", error);
        mindspaceEditStatus.textContent = "Could not lock this MindSpace; it remains unlocked.";
        const state = mindspaceDocumentStates.get(mindspaceId);
        const latestMindspace = getMindspaces().find((item) => item.id === mindspaceId);
        if (editorHidden && state && latestMindspace) {
            mindspaceEditWrapper.hidden = false;
            showMindspaceDocument(latestMindspace, state.editor.innerHTML);
        }
    } finally {
        pageLayout.inert = false;
        mindspaceTransitionInProgress = false;
        if (unlockedMindspaceKeys.has(mindspaceId)) startMindspaceIdleTimer(mindspaceId);
    }
}

function showMindspaceDocument(mindspaceOrName, content = "") {
    const title = document.createElement("h1");
    title.className = "document-title";
    const mindspace = typeof mindspaceOrName === "string" ? null : mindspaceOrName;
    const name = mindspace ? mindspace.name : mindspaceOrName;
    if (mindspace) {
        updateOpenedMindspaceTitle(title, mindspace);
    } else {
        title.textContent = name;
    }

    const editor = document.createElement("div");
    editor.className = "document-editor";
    editor.contentEditable = "true";
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-multiline", "true");
    editor.setAttribute("aria-label", `Textdokument für ${name}`);
    const editorState = { tabIndentations: [], listNesting: null, pendingListSpace: null };
    if (content) {
        editor.innerHTML = sanitizeMindspaceContent(content);
    } else {
        const initialLine = document.createElement("div");
        initialLine.append(document.createElement("br"));
        editor.append(initialLine);
    }
    if (mindspace) {
        mindspaceDocumentStates.set(mindspace.id, {
            editor,
            saveTimer: null,
            saveQueue: Promise.resolve(),
            saveError: null,
            editVersion: 0,
            savedVersion: 0
        });
    }

    const saveStatus = document.createElement("p");
    saveStatus.id = "document-save-status";
    saveStatus.className = "document-save-status";
    saveStatus.setAttribute("role", "status");
    saveStatus.setAttribute("aria-live", "polite");
    saveStatus.textContent = mindspace ? "Saved on this device" : "";

    editor.addEventListener("input", () => {
        editorState.tabIndentations = [];
        handleDocumentEditorInput(editor, editorState);
        if (mindspace) {
            const state = mindspaceDocumentStates.get(mindspace.id);
            state.editVersion += 1;
            scheduleMindspaceDocumentSave(mindspace.id, state);
        }
    });
    editor.addEventListener("keydown", (event) => handleDocumentEditorKeydown(editor, event, editorState));
    editor.addEventListener("beforeinput", (event) => {
        if (editorState.pendingListSpace && event.inputType === "insertText") {
            const skipSpace = event.data === " " &&
                getDocumentEditorListItem(editor) === editorState.pendingListSpace;
            editorState.pendingListSpace = null;
            if (skipSpace) {
                event.preventDefault();
                return;
            }
        }
        if (event.inputType !== "insertParagraph" || event.isComposing) return;
        handleDocumentEditorEnter(editor, event, editorState);
    });

    document.body.classList.add("document-open");
    main.classList.add("document-view");
    const titleRow = document.createElement("div");
    titleRow.className = "document-title-row";
    titleRow.append(title);
    main.replaceChildren(accountSyncStatus, accountSyncReview, titleRow, saveStatus, editor);
    updateMindspaceEditPlacement();
    document.title = `${name} - MindSpace`;
}

function showLockedMindspaceDocument(mindspace) {
    const title = document.createElement("h1");
    title.className = "document-title";
    updateOpenedMindspaceTitle(title, mindspace);

    const encryptedText = document.createElement("div");
    encryptedText.className = "document-editor encrypted-preview";
    encryptedText.setAttribute("role", "note");
    encryptedText.setAttribute("aria-label", "Encrypted MindSpace text");
    encryptedText.innerHTML = sanitizeMindspaceContent(mindspace.privateContent?.preview || "");

    document.body.classList.add("document-open");
    main.classList.add("document-view");
    const titleRow = document.createElement("div");
    titleRow.className = "document-title-row";
    titleRow.append(title);
    main.replaceChildren(accountSyncStatus, accountSyncReview, titleRow, encryptedText);
    updateMindspaceEditPlacement();
    document.title = `${mindspace.name} - MindSpace`;
}

let routeTransitionInProgress = false;

function animateMainViewEntrance() {
    return getMotionAnimation(main, [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" }
    ], motionStandardDuration);
}

async function transitionMainView(renderView) {
    await getMotionAnimation(main, [
        { opacity: 1, transform: "translateY(0)" },
        { opacity: 0, transform: "translateY(-6px)" }
    ], motionMicroDuration);
    renderView();
    await animateMainViewEntrance();
}

function showMindspaceHome() {
    mindspaceId = null;
    document.body.classList.remove("document-open");
    main.classList.remove("document-view");
    main.replaceChildren(accountSyncStatus, accountSyncReview, addControl);
    renderMindspaces();
    document.title = "MindSpace";
}

async function navigateToHome({ updateHistory = true } = {}) {
    if (mindspaceId === null || routeTransitionInProgress || mindspaceTransitionInProgress) return;

    routeTransitionInProgress = true;
    pageLayout.inert = true;
    try {
        const leavingMindspaceId = mindspaceId;
        const generation = accountSessionGeneration;
        await flushMindspaceDocumentSave(leavingMindspaceId);
        if (generation !== accountSessionGeneration || sessionTransitionPending) return;
        await transitionMainView(() => {
            if (generation !== accountSessionGeneration || sessionTransitionPending) return;
            showMindspaceHome();
            mindspaceDocumentStates.delete(leavingMindspaceId);
            unlockedMindspaceKeys.delete(leavingMindspaceId);
            releaseEditorAccess(openedMindspaceAccess);
            openedMindspaceAccess = null;
            clearMindspaceIdleTimer();
            setMindspaceEditMode(null);
            if (updateHistory) {
                const homeUrl = new URL(window.location.href);
                homeUrl.searchParams.delete("mindspaceId");
                homeUrl.searchParams.delete("mindspace");
                window.history.pushState({}, "", homeUrl);
            }
        });
    } catch (error) {
        reportNavigationError(error);
    } finally {
        if (!updateHistory && mindspaceId !== null && !sessionTransitionPending) restoreCurrentRoute();
        pageLayout.inert = false;
        routeTransitionInProgress = false;
        scheduleMindspaceIdleLock();
    }
}

async function navigateToMindspace(id, { updateHistory = true } = {}) {
    if (routeTransitionInProgress || mindspaceTransitionInProgress ||
        (id === mindspaceId && document.body.classList.contains("document-open"))) return;

    routeTransitionInProgress = true;
    pageLayout.inert = true;
    let access = null;
    try {
        const generation = accountSessionGeneration;
        const previousMindspaceId = mindspaceId;
        if (previousMindspaceId !== null) await flushMindspaceDocumentSave(previousMindspaceId);
        access = await acquireMindspaceEditorAccess(mindspaceRepository, id, {
            preserveId: mindspaceDocumentStates.has(previousMindspaceId) ? previousMindspaceId : null,
            useLocks: Boolean(navigator.locks)
        });
        if (generation !== accountSessionGeneration || sessionTransitionPending) return;
        getMindspaces();
        const mindspace = access.mindspace;
        if (!mindspace) throw new Error("This MindSpace is no longer available.");

        let content = mindspace.content || "";
        let unlocked = null;
        if (mindspace.private) {
            unlocked = await promptToUnlockMindspace(mindspace);
            if (!unlocked || generation !== accountSessionGeneration || sessionTransitionPending) return;
            content = unlocked.content;
        }
        rememberOpenedMindspace(mindspace.id);
        await transitionMainView(() => {
            if (generation !== accountSessionGeneration || sessionTransitionPending) return;
            if (unlocked) unlockedMindspaceKeys.set(mindspace.id, unlocked.key);
            showMindspaceDocument(mindspace, content);
            mindspaceId = mindspace.id;
            if (previousMindspaceId !== null && previousMindspaceId !== mindspace.id) {
                mindspaceDocumentStates.delete(previousMindspaceId);
                unlockedMindspaceKeys.delete(previousMindspaceId);
            }
            releaseEditorAccess(openedMindspaceAccess);
            openedMindspaceAccess = access;
            access = null;
            clearMindspaceIdleTimer();
            mindspaceEditWrapper.hidden = false;
            if (updateHistory) {
                const documentUrl = new URL(window.location.href);
                documentUrl.searchParams.set("mindspaceId", mindspace.id);
                documentUrl.searchParams.delete("mindspace");
                window.history.pushState({}, "", documentUrl);
            }
        });
        if (access === null && mindspace.private) startMindspaceIdleTimer(mindspace.id);
    } catch (error) {
        reportNavigationError(error);
    } finally {
        releaseEditorAccess(access);
        if (!updateHistory && mindspaceId !== id && !sessionTransitionPending) restoreCurrentRoute();
        pageLayout.inert = false;
        routeTransitionInProgress = false;
        scheduleMindspaceIdleLock();
    }
}

function reportNavigationError(error) {
    console.error("Could not open or leave the MindSpace.", error);
    accountSyncStatus.textContent = error instanceof Error ? error.message : "Could not open or leave this MindSpace.";
}

function restoreCurrentRoute() {
    const url = new URL(window.location.href);
    if (mindspaceId === null) url.searchParams.delete("mindspaceId");
    else url.searchParams.set("mindspaceId", mindspaceId);
    url.searchParams.delete("mindspace");
    window.history.replaceState({}, "", url);
}

function animateMindspaceTextTransition(mindspace, fromContent, toContent, direction) {
    const title = document.createElement("h1");
    title.className = "document-title";
    updateOpenedMindspaceTitle(title, mindspace);

    const animation = document.createElement("div");
    animation.className = "document-editor character-animation";
    animation.setAttribute("aria-label", "MindSpace text transition");
    const targetContent = sanitizeMindspaceContent(toContent);
    animation.innerHTML = targetContent;

    document.body.classList.add("document-open");
    main.classList.add("document-view");
    const titleRow = document.createElement("div");
    titleRow.className = "document-title-row";
    titleRow.append(title);
    main.replaceChildren(accountSyncStatus, accountSyncReview, titleRow, animation);
    updateMindspaceEditPlacement();
    document.title = `${mindspace.name} - MindSpace`;

    if (!motionEngine || reducedMindspaceMotion.matches) return Promise.resolve();

    const sourceContainer = document.createElement("div");
    sourceContainer.innerHTML = sanitizeMindspaceContent(fromContent);
    const sourceWalker = document.createTreeWalker(sourceContainer, NodeFilter.SHOW_TEXT);
    const targetWalker = document.createTreeWalker(animation, NodeFilter.SHOW_TEXT);
    const sourceNodes = [];
    const targetNodes = [];
    let node = sourceWalker.nextNode();
    while (node) {
        sourceNodes.push(node);
        node = sourceWalker.nextNode();
    }
    node = targetWalker.nextNode();
    while (node) {
        targetNodes.push(node);
        node = targetWalker.nextNode();
    }

    const toggle = title.querySelector(".mindspace-private-toggle");
    if (toggle) toggle.disabled = true;

    const transitions = targetNodes.map((targetNode, nodeIndex) => {
        const sourceCharacters = Array.from(sourceNodes[nodeIndex] ? sourceNodes[nodeIndex].textContent : "");
        const targetCharacters = Array.from(targetNode.textContent);
        return {
            targetNode,
            sourceCharacters,
            targetCharacters,
            length: Math.max(sourceCharacters.length, targetCharacters.length),
            runs: []
        };
    });
    const operationCount = transitions.reduce((count, transition) => count + transition.length, 0);
    const chunkSize = operationCount > 1500 ? 16 : 1;
    transitions.forEach((transition) => {
        const fragment = document.createDocumentFragment();
        for (let offset = 0; offset < transition.length; offset += chunkSize) {
            const length = Math.min(chunkSize, transition.length - offset);
            const run = document.createElement("span");
            run.className = "mindspace-transition-character";
            run.textContent = transition.sourceCharacters.slice(offset, offset + length).join("");
            fragment.append(run);
            transition.runs.push({ element: run, transition, offset, length, changedCount: 0 });
        }
        transition.targetNode.replaceWith(fragment);
    });

    const operations = [];
    const nodeIndexes = direction === "rtl"
        ? Array.from({ length: transitions.length }, (_, index) => transitions.length - index - 1)
        : Array.from({ length: transitions.length }, (_, index) => index);
    nodeIndexes.forEach((nodeIndex) => {
        const transition = transitions[nodeIndex];
        const runs = direction === "rtl" ? transition.runs.slice().reverse() : transition.runs;
        runs.forEach((run) => {
            for (let index = 0; index < run.length; index++) operations.push(run);
        });
    });

    if (operationCount === 0) {
        animation.innerHTML = targetContent;
        return Promise.resolve();
    }

    const duration = Math.min(1400, Math.max(200, operationCount * 12));
    const highlightDuration = 0.35;
    const animationProgress = { value: 0 };
    const highlightColor = getComputedStyle(animation)
        .getPropertyValue("--character-highlight-color")
        .trim();

    return new Promise((resolve) => {
        let changedCount = 0;

        const timeline = motionEngine.timeline({
            onComplete: () => {
                animation.innerHTML = targetContent;
                resolve();
            },
            onInterrupt: resolve
        });
        timeline.to(animationProgress, {
            value: operationCount,
            duration: duration / 1000,
            ease: "none",
            onUpdate: () => {
                const targetCount = Math.ceil(animationProgress.value);
                const changedRuns = new Set();
                const newlyChangedRuns = new Set();
                while (changedCount < targetCount) {
                    const run = operations[changedCount];
                    if (run.changedCount === 0) newlyChangedRuns.add(run);
                    run.changedCount++;
                    changedRuns.add(run);
                    changedCount++;
                }
                changedRuns.forEach((run) => {
                    const transition = run.transition;
                    const updatedCharacters = [];
                    for (let index = 0; index < run.length; index++) {
                        const characterIndex = run.offset + index;
                        const isChanged = direction === "rtl"
                            ? index >= run.length - run.changedCount
                            : index < run.changedCount;
                        updatedCharacters.push(isChanged
                            ? transition.targetCharacters[characterIndex] || ""
                            : transition.sourceCharacters[characterIndex] || "");
                    }
                    run.element.textContent = updatedCharacters.join("");
                });
                newlyChangedRuns.forEach((run) => {
                    run.element.classList.add("character-changed");
                    const textColor = getComputedStyle(run.element).color;
                    motionEngine.fromTo(run.element, {
                        color: highlightColor,
                        opacity: 0.9,
                        y: 3
                    }, {
                        color: textColor,
                        opacity: 1,
                        y: 0,
                        duration: highlightDuration,
                        ease: "power1.inOut",
                        overwrite: "auto",
                        clearProps: "color,opacity,transform"
                    });
                });
            }
        });
        timeline.to({}, { duration: highlightDuration });
    });
}

function updateOpenedMindspaceTitle(title, mindspace) {
    const name = document.createElement("span");
    name.textContent = mindspace.name;
    title.replaceChildren(name);

    if (mindspace.favorite) {
        title.prepend(createFavoriteIcon(mindspace));
    }
    if (mindspace.private) {
        const isUnlocked = unlockedMindspaceKeys.has(mindspace.id);
        const privateToggle = document.createElement("button");
        privateToggle.type = "button";
        privateToggle.className = "mindspace-private-toggle";
        privateToggle.dataset.mindspaceId = mindspace.id;
        privateToggle.setAttribute("aria-label", isUnlocked ? "MindSpace sperren" : "MindSpace entsperren");
        privateToggle.title = isUnlocked ? "MindSpace sperren" : "MindSpace entsperren";
        const privateIcon = document.createElement("i");
        privateIcon.className = `bi ${isUnlocked ? "bi-eye" : "bi-eye-slash"} mindspace-private-icon function-icon`;
        privateIcon.setAttribute("aria-hidden", "true");
        privateToggle.append(privateIcon);
        title.append(privateToggle);
    }
}

const mindspaceSearchParams = new URLSearchParams(window.location.search);
let mindspaceId = mindspaceSearchParams.get("mindspaceId");
const legacyMindspaceName = mindspaceSearchParams.get("mindspace");

async function initializeMindspaces() {
    await mindspaceRepository.initialize();
    getMindspaces();
    renderRecentMindspaces();

    let openedMindspace = mindspaceId === null
        ? null
        : getMindspaces().find((item) => item.id === mindspaceId);
    if (mindspaceId === null && legacyMindspaceName !== null) {
        const matchingMindspaces = getMindspaces().filter((item) => item.name === legacyMindspaceName);
        if (matchingMindspaces.length === 1) {
            [openedMindspace] = matchingMindspaces;
            mindspaceId = openedMindspace.id;
        } else if (matchingMindspaces.length > 1) {
            renderMindspaces();
            return;
        }
    }

    if (mindspaceId === null && legacyMindspaceName === null) {
        renderMindspaces();
        return;
    }

    if (!openedMindspace && mindspaceId !== null) {
        const homeUrl = new URL(window.location.href);
        homeUrl.searchParams.delete("mindspaceId");
        window.history.replaceState({}, "", homeUrl);
        mindspaceId = null;
        renderMindspaces();
        return;
    }

    if (openedMindspace && openedMindspace.private) {
        const homeUrl = new URL(window.location.href);
        homeUrl.searchParams.delete("mindspaceId");
        homeUrl.searchParams.delete("mindspace");
        window.history.replaceState({}, "", homeUrl);
        mindspaceId = null;
        accountSyncStatus.textContent = "Open this private MindSpace from the list to authenticate with your device.";
        renderMindspaces();
        return;
    }

    if (openedMindspace) {
        const generation = accountSessionGeneration;
        let access = await acquireMindspaceEditorAccess(mindspaceRepository, openedMindspace.id, {
            useLocks: Boolean(navigator.locks)
        });
        try {
            if (generation !== accountSessionGeneration || sessionTransitionPending) return;
            getMindspaces();
            openedMindspace = access.mindspace;
            if (!openedMindspace || openedMindspace.private) {
                const homeUrl = new URL(window.location.href);
                homeUrl.searchParams.delete("mindspaceId");
                homeUrl.searchParams.delete("mindspace");
                window.history.replaceState({}, "", homeUrl);
                mindspaceId = null;
                if (openedMindspace) {
                    accountSyncStatus.textContent = "Open this private MindSpace from the list to authenticate with your device.";
                } else {
                    accountSyncStatus.textContent = "This MindSpace is no longer available.";
                }
                renderMindspaces();
                return;
            }
            rememberOpenedMindspace(openedMindspace.id);
            showMindspaceDocument(openedMindspace, openedMindspace.content || "");
            openedMindspaceAccess = access;
            access = null;
        } finally {
            releaseEditorAccess(access);
        }
    } else {
        showMindspaceDocument(legacyMindspaceName);
    }
}

mindspaceEditToggle.addEventListener("click", () => {
    if (mindspaceEditMode) {
        setMindspaceEditMode(null);
        return;
    }

    const isOpen = mindspaceEditToggle.getAttribute("aria-expanded") === "true";
    closeMindspaceActionMenus();
    if (mindspaceEditWrapper.closest(".document-title-row")) {
        if (isOpen) {
            closeMindspaceEditMenu();
            return;
        }

        const closeTimer = mindspaceActionCloseTimers.get(mindspaceEditMenu);
        if (closeTimer !== undefined) {
            window.clearTimeout(closeTimer);
            mindspaceActionCloseTimers.delete(mindspaceEditMenu);
        }
        mindspaceEditToggle.setAttribute("aria-expanded", "true");
        mindspaceEditMenu.hidden = false;
        openMindspacePopupBackdrop();
        window.requestAnimationFrame(() => {
            if (mindspaceEditToggle.getAttribute("aria-expanded") === "true") {
                mindspaceEditMenu.classList.add("is-open");
            }
        });
        mindspaceEditMenu.querySelector("button:not([hidden])")?.focus();
        return;
    }

    setSidebarDropdownOpen(mindspaceEditToggle, mindspaceEditMenu, !isOpen);
});

window.addEventListener("resize", () => {
    closeMindspaceActionMenus();
    updateNavigationLayout();
    updateMindspaceEditPlacement();
    updateSidebarClipping();
});

mindspaceEditMenu.addEventListener("click", (event) => {
    const modeButton = event.target.closest("[data-edit-mode]");
    if (modeButton) {
        setMindspaceEditMode(modeButton.dataset.editMode);
        if (mindspaceId !== null) handleOpenedMindspaceEdit(modeButton.dataset.editMode);
    }
});

function cancelInlineRename() {
    if (renamingMindspaceId) privateMetadataAccessKeys.delete(renamingMindspaceId);
    renamingMindspaceId = null;
    renamingLink = null;
    renderMindspaces();
}

function startInlineRename(link, mindspace) {
    if (renamingLink) cancelInlineRename();

    renamingMindspaceId = mindspace.id;
    renamingLink = link;
    link.classList.add("is-renaming");
    link.setAttribute("aria-label", "MindSpace umbenennen");

    const input = document.createElement("input");
    input.type = "text";
    input.className = "mindspace-rename-input";
    input.placeholder = "Rename MindSpace";
    input.setAttribute("aria-label", "MindSpace umbenennen");
    input.setAttribute("enterkeyhint", "done");
    link.replaceChildren(input);

    input.addEventListener("input", () => {
        input.style.width = `${Math.max(input.placeholder.length, input.value.length) + 1}ch`;
    });
    input.addEventListener("keydown", async (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            const mindspaces = getMindspaces();
            const selectedMindspace = mindspaces.find((item) => item.id === renamingMindspaceId);
            const newName = input.value.trim();
            if (selectedMindspace && newName) selectedMindspace.name = newName;
            if (selectedMindspace) await saveMindspaces(mindspaces);
            if (!newName && selectedMindspace) privateMetadataAccessKeys.delete(selectedMindspace.id);

            renamingMindspaceId = null;
            renamingLink = null;
            renderMindspacesWithMotion(selectedMindspace ? selectedMindspace.id : null);
            setMindspaceEditMode(null);
        } else if (event.key === "Escape") {
            event.preventDefault();
            cancelInlineRename();
        }
    });

    input.focus();
}

function getOpenedMindspace() {
    return getMindspaces().find((mindspace) => mindspace.id === mindspaceId);
}

async function handleOpenedMindspaceEdit(mode) {
    let mindspaces = getMindspaces();
    let mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) return;

    await flushMindspaceDocumentSave(mindspace.id);
    if ((mode === "delete" || mode === "rename") && mindspace.private) {
        if (!(await verifyMindspaceAccess(mindspace))) {
            setMindspaceEditMode(null);
            return;
        }
        mindspaces = getMindspaces();
        mindspace = mindspaces.find((item) => item.id === mindspaceId);
        if (!mindspace) {
            setMindspaceEditMode(null);
            return;
        }
    }

    if (mode === "favorite") {
        mindspace.favorite = !mindspace.favorite;
        await saveMindspaces(mindspaces);
        const title = main.querySelector(".document-title");
        if (title) updateOpenedMindspaceTitle(title, mindspace);
        setMindspaceEditMode(null);
    } else if (mode === "private") {
        if (!(await setMindspacePrivate(mindspace))) {
            setMindspaceEditMode(null);
            return;
        }
        await saveMindspaces(mindspaces);
        const title = main.querySelector(".document-title");
        if (title) updateOpenedMindspaceTitle(title, mindspace);
        setMindspaceEditMode(null);
        if (mindspace.private) startMindspaceIdleTimer(mindspace.id);
        else clearMindspaceIdleTimer();
    } else if (mode === "delete") {
        if (!(await confirmMindspaceDeletion())) {
            privateMetadataAccessKeys.delete(mindspace.id);
            setMindspaceEditMode(null);
            return;
        }
        mindspaces.splice(mindspaces.indexOf(mindspace), 1);
        await saveMindspaces(mindspaces);
        removeMindspaceIdFromRecentIds(mindspace.id);
        clearMindspaceIdleTimer();
        await navigateToHome();
    } else if (mode === "rename") {
        startOpenedMindspaceRename(mindspace);
    }
}

function startOpenedMindspaceRename(mindspace) {
    const title = main.querySelector(".document-title");
    if (!title) {
        privateMetadataAccessKeys.delete(mindspace.id);
        return;
    }

    const input = document.createElement("input");
    input.type = "text";
    input.className = "document-title document-title-input";
    input.placeholder = "Rename MindSpace";
    input.setAttribute("aria-label", "MindSpace umbenennen");
    input.setAttribute("enterkeyhint", "done");
    title.replaceWith(input);
    input.focus();

    input.addEventListener("keydown", async (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            const newName = input.value.trim();
            if (newName) {
                const mindspaces = getMindspaces();
                const selectedMindspace = mindspaces.find((item) => item.id === mindspace.id);
                if (selectedMindspace) {
                    selectedMindspace.name = newName;
                    await saveMindspaces(mindspaces);
                    const documentUrl = new URL(window.location.href);
                    documentUrl.searchParams.set("mindspaceId", selectedMindspace.id);
                    documentUrl.searchParams.delete("mindspace");
                    window.history.replaceState({}, "", documentUrl);
                    document.title = `${newName} - MindSpace`;
                    setMindspaceEditMode(null);
                }
            } else {
                setMindspaceEditMode(null);
                const restoredTitle = document.createElement("h1");
                restoredTitle.className = "document-title";
                restoredTitle.textContent = mindspace.name;
                input.replaceWith(restoredTitle);
            }
        } else if (event.key === "Escape") {
            event.preventDefault();
            privateMetadataAccessKeys.delete(mindspace.id);
            setMindspaceEditMode(null);
            const restoredTitle = document.createElement("h1");
            restoredTitle.className = "document-title";
            restoredTitle.textContent = mindspace.name;
            input.replaceWith(restoredTitle);
        }
    });
}

function openFavoriteIconDialog(mindspace) {
    favoriteIconMindspaceId = mindspace.id;
    favoriteIconError.hidden = true;
    favoriteIconError.textContent = "";
    favoriteIconOptions.replaceChildren();
    favoriteIconChoices.forEach(({ id, label }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.favoriteIcon = id;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(id === (mindspace.favoriteIcon || "star")));
        button.title = label;
        const icon = document.createElement("i");
        icon.className = `bi bi-${id} function-icon`;
        icon.setAttribute("aria-hidden", "true");
        button.append(icon);
        favoriteIconOptions.append(button);
    });
    showMindspaceModal(favoriteIconDialog);
    favoriteIconOptions.querySelector('[aria-pressed="true"]').focus();
}

favoriteIconOptions.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-favorite-icon]");
    if (!button) return;

    try {
        const mindspaces = getMindspaces();
        const mindspace = mindspaces.find((item) => item.id === favoriteIconMindspaceId);
        if (!mindspace || !mindspace.favorite ||
            !favoriteIconChoices.some((icon) => icon.id === button.dataset.favoriteIcon)) {
            throw new Error("The favorite or selected icon is no longer available.");
        }
        mindspace.favoriteIcon = button.dataset.favoriteIcon;
        await saveMindspaces(mindspaces);
        await renderMindspacesWithMotion(mindspace.id);
        renderRecentMindspaces();
        closeMindspaceModal(favoriteIconDialog, "cancel");
    } catch (error) {
        console.error("Could not update the favorite icon.", error);
        favoriteIconError.textContent = "Could not update the icon. Please try again.";
        favoriteIconError.hidden = false;
    }
});

favoriteIconDialog.addEventListener("close", () => {
    if (favoriteIconMindspaceId) privateMetadataAccessKeys.delete(favoriteIconMindspaceId);
    const card = Array.from(main.querySelectorAll(".mindspace-card")).find((item) =>
        item.querySelector(".mindspace").dataset.mindspaceId === favoriteIconMindspaceId
    );
    favoriteIconMindspaceId = null;
    if (card) card.querySelector(".mindspace-actions-toggle").focus();
});

async function applyMindspaceCardAction(action, mindspaceId, link) {
    let mindspaces = getMindspaces();
    let mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) return;

    await flushMindspaceDocumentSave(mindspace.id);
    if (mindspace.private && ["favorite", "change-icon", "rename", "delete"].includes(action)) {
        if (!(await verifyMindspaceAccess(mindspace))) return;
        mindspaces = getMindspaces();
        mindspace = mindspaces.find((item) => item.id === mindspaceId);
        if (!mindspace) return;
    }

    if (action === "favorite") {
        mindspace.favorite = !mindspace.favorite;
    } else if (action === "change-icon" && mindspace.favorite) {
        openFavoriteIconDialog(mindspace);
        return;
    } else if (action === "private") {
        if (!(await setMindspacePrivate(mindspace))) return;
    } else if (action === "rename") {
        startInlineRename(link, mindspace);
        return;
    } else if (action === "delete") {
        if (!(await confirmMindspaceDeletion())) {
            privateMetadataAccessKeys.delete(mindspace.id);
            return;
        }
        mindspaces.splice(mindspaces.indexOf(mindspace), 1);
        removeMindspaceIdFromRecentIds(mindspace.id);
    } else {
        return;
    }

    await saveMindspaces(mindspaces);
    await renderMindspacesWithMotion(mindspaceId, { removed: action === "delete" });
    renderRecentMindspaces();
}

main.addEventListener("click", async (event) => {
    const actionsToggle = event.target.closest(".mindspace-actions-toggle");
    const actionButton = event.target.closest("[data-mindspace-action]");
    if (actionsToggle) {
        event.preventDefault();
        const isOpen = actionsToggle.getAttribute("aria-expanded") === "true";
        closeMindspaceActionMenus();
        if (!isOpen) {
            const menu = actionsToggle.nextElementSibling;
            actionsToggle.setAttribute("aria-expanded", "true");
            menu.hidden = false;
            const closeTimer = mindspaceActionCloseTimers.get(menu);
            if (closeTimer !== undefined) {
                window.clearTimeout(closeTimer);
                mindspaceActionCloseTimers.delete(menu);
            }
            openMindspacePopupBackdrop();
            window.requestAnimationFrame(() => {
                if (actionsToggle.getAttribute("aria-expanded") === "true") {
                    menu.classList.add("is-open");
                }
            });

            const buttonRect = actionsToggle.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const margin = 12;
            const left = Math.max(
                margin,
                Math.min(buttonRect.right - menuRect.width, window.innerWidth - menuRect.width - margin)
            );
            const belowTop = buttonRect.bottom + 6;
            const top = belowTop + menuRect.height <= window.innerHeight - margin
                ? belowTop
                : Math.max(margin, buttonRect.top - menuRect.height - 6);
            menu.style.left = `${left}px`;
            menu.style.top = `${top}px`;
        }
        return;
    }

    closeMindspaceActionMenus();
    if (actionButton) {
        event.preventDefault();
        const card = actionButton.closest(".mindspace-card");
        const link = card.querySelector(".mindspace");
        mindspaceEditStatus.textContent = "";
        try {
            await applyMindspaceCardAction(
                actionButton.dataset.mindspaceAction,
                actionButton.dataset.mindspaceId,
                link
            );
        } catch (error) {
            console.error("Could not update the MindSpace.", error);
            mindspaceEditStatus.textContent = "Could not update this MindSpace. Try again.";
        }
        return;
    }

    const privateToggle = event.target.closest(".mindspace-private-toggle");
    if (privateToggle) {
        event.preventDefault();
        if (mindspaceTransitionInProgress || routeTransitionInProgress) return;
        const mindspace = getMindspaces().find((item) => item.id === privateToggle.dataset.mindspaceId);
        if (!mindspace || !mindspace.private) return;

        if (unlockedMindspaceKeys.has(mindspace.id)) {
            await lockOpenedMindspace(mindspace.id);
        } else {
            mindspaceTransitionInProgress = true;
            try {
                const generation = accountSessionGeneration;
                const unlocked = await promptToUnlockMindspace(mindspace);
                if (!unlocked || generation !== accountSessionGeneration || sessionTransitionPending) return;
                showLockedMindspaceDocument(mindspace);
                await animateMindspaceTextTransition(
                    mindspace,
                    mindspace.privateContent.preview,
                    unlocked.content,
                    "ltr"
                );
                if (generation !== accountSessionGeneration || sessionTransitionPending) return;
                unlockedMindspaceKeys.set(mindspace.id, unlocked.key);
                showMindspaceDocument(mindspace, unlocked.content);
            } finally {
                mindspaceTransitionInProgress = false;
            }
            startMindspaceIdleTimer(mindspace.id);
        }
        return;
    }

    const link = event.target.closest(".mindspace");
    if (!link) return;

    let mindspaces = getMindspaces();
    let selectedMindspace = mindspaces.find((mindspace) => mindspace.id === link.dataset.mindspaceId);
    if (!selectedMindspace) return;

    if (!mindspaceEditMode) {
        event.preventDefault();
        await navigateToMindspace(selectedMindspace.id);
        return;
    }
    event.preventDefault();
    if (selectedMindspace.private &&
        ["favorite", "rename", "delete"].includes(mindspaceEditMode)) {
        if (!(await verifyMindspaceAccess(selectedMindspace))) return;
        mindspaces = getMindspaces();
        selectedMindspace = mindspaces.find((mindspace) => mindspace.id === link.dataset.mindspaceId);
        if (!selectedMindspace) return;
    }
    await flushMindspaceDocumentSave(selectedMindspace.id);

    if (mindspaceEditMode === "favorite") {
        selectedMindspace.favorite = !selectedMindspace.favorite;
    } else if (mindspaceEditMode === "private") {
        if (!(await setMindspacePrivate(selectedMindspace))) return;
    } else if (mindspaceEditMode === "rename") {
        startInlineRename(link, selectedMindspace);
        return;
    } else if (mindspaceEditMode === "delete") {
        if (!(await confirmMindspaceDeletion())) {
            privateMetadataAccessKeys.delete(selectedMindspace.id);
            return;
        }
        mindspaces.splice(mindspaces.indexOf(selectedMindspace), 1);
        removeMindspaceIdFromRecentIds(selectedMindspace.id);
    }

    await saveMindspaces(mindspaces);
    if (mindspaceEditMode === "favorite" || mindspaceEditMode === "private") {
        setMindspaceEditMode(null);
    }
    await renderMindspacesWithMotion(selectedMindspace.id, { removed: mindspaceEditMode === "delete" });
    renderRecentMindspaces();
});

function openMindspaceInput() {
    addControl.classList.add("expanded");
    addButton.hidden = true;
    nameInput.hidden = false;
    updateMindspaceInputWidth();
    nameInput.focus();
}

addButton.addEventListener("click", openMindspaceInput);

function updateMindspaceInputWidth() {
    const styles = getComputedStyle(nameInput);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    context.font = styles.font;
    const text = nameInput.value || nameInput.placeholder;
    const width = Math.ceil(context.measureText(text).width + 36);
    addControl.style.setProperty("--mindspace-width", `${width}px`);
}

function resetMindspaceInput() {
    nameInput.value = "";
    nameInput.hidden = true;
    addButton.hidden = false;
    addControl.classList.remove("expanded");
    addControl.style.removeProperty("--mindspace-width");
    nameInput.placeholder = "New MindSpace";
    nameInput.setAttribute("aria-label", "Name");
}

function dismissEscapeModes(restoreFocus = false) {
    const wasSearchOpen = mindspaceSearchToggle.getAttribute("aria-expanded") === "true";
    const wasBackupOpen = mindspaceBackupToggle.getAttribute("aria-expanded") === "true";
    const wasSettingsOpen = !sidebarSettingsPage.hidden;
    const wasFriendsOpen = !sidebarFriendsPage.hidden;
    const wasNotificationsOpen = !sidebarNotificationsPage.hidden;
    const wasRecentOpen = !sidebarRecentPage.hidden;
    if (mindspaceEditMode) setMindspaceEditMode(null);
    if (!nameInput.hidden) resetMindspaceInput();

    closeMindspaceSearch();
    setSidebarDropdownOpen(mindspaceBackupToggle, mindspaceBackupMenu, false);
    closeMindspaceEditMenu();
    if (wasSettingsOpen) closeSidebarSettings(false);
    if (wasFriendsOpen) closeSidebarFriends(false);
    if (wasNotificationsOpen) closeSidebarNotifications(false);
    if (wasRecentOpen) closeSidebarRecent(false);
    if (restoreFocus && mindspaceId === null && document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
    }
    if (restoreFocus && wasSearchOpen) mindspaceSearchToggle.focus();
    if (restoreFocus && wasBackupOpen) mindspaceBackupToggle.focus();
    if (restoreFocus && wasSettingsOpen) sidebarSettingsToggle.focus();
    if (restoreFocus && wasFriendsOpen) sidebarFriendsToggle.focus();
    if (restoreFocus && wasNotificationsOpen) sidebarNotificationsToggle.focus();
    if (restoreFocus && wasRecentOpen) recentMindspacesToggle.focus();
    restoreSidebarAfterFunction();
}

nameInput.addEventListener("input", updateMindspaceInputWidth);

nameInput.addEventListener("keydown", async (event) => {
    if (event.key === "Enter") {
        const name = nameInput.value.trim();
        const isRenaming = Boolean(renamingMindspaceId);
        if (!name && !isRenaming) return;

        const mindspaces = getMindspaces();
        let changedMindspaceId = renamingMindspaceId;
        if (isRenaming) {
            const selectedMindspace = mindspaces.find((mindspace) => mindspace.id === renamingMindspaceId);
            if (selectedMindspace && name) selectedMindspace.name = name;
        } else {
            const newMindspace = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name,
                favorite: false,
                private: false
            };
            mindspaces.push(newMindspace);
            changedMindspaceId = newMindspace.id;
            collapsedMindspaceSections.delete("other");
        }
        await saveMindspaces(mindspaces);
        await renderMindspacesWithMotion(changedMindspaceId);
        resetMindspaceInput();
        if (isRenaming) setMindspaceEditMode(null);
    } else if (event.key === "Escape") {
        event.stopPropagation();
        resetMindspaceInput();
        if (mindspaceEditMode) setMindspaceEditMode(null);
    }
});

document.body.classList.toggle("dark-mode", isDarkModeOnLoad);
themeIcon.className = isDarkModeOnLoad ? "bi bi-moon-stars function-icon" : "bi bi-sun function-icon";
themeToggle.setAttribute("aria-label", isDarkModeOnLoad ? "White mode aktivieren" : "Dark mode aktivieren");
themeToggle.setAttribute("aria-pressed", String(isDarkModeOnLoad));

themeToggle.addEventListener("click", () => {
    const isDarkMode = document.body.classList.toggle("dark-mode");
    localStorage.setItem("theme", isDarkMode ? "dark" : "light");
    themeIcon.className = isDarkMode ? "bi bi-moon-stars function-icon" : "bi bi-sun function-icon";
    themeToggle.setAttribute("aria-label", isDarkMode ? "White mode aktivieren" : "Dark mode aktivieren");
    themeToggle.setAttribute("aria-pressed", String(isDarkMode));
});

const mainNav = document.getElementById("main-nav");
const sidebarResizeHandle = document.getElementById("sidebar-resize-handle");
const pageLayout = document.querySelector(".page-layout");
const sidebarResizeThreshold = 40;
const sidebarSnapCloseThreshold = 180;
const sidebarSnapOpenThreshold = 80;
const sidebarSubpageBackThreshold = 60;
const sidebarClipRowSelector = ".sidebar-action-button, .sidebar-dropdown-toggle, a";
let sidebarResizeState = null;
let sidebarSnapbackTimer = null;
let sidebarSubpageSnapFrame = null;
let previousNavigationMode = null;
let sidebarExpandedForFunction = false;

function isWideNavigation() {
    return window.matchMedia("(min-width: 900px)").matches;
}

function getSidebarWidth() {
    return Number.parseFloat(
        getComputedStyle(pageLayout).getPropertyValue("--mindspace-sidebar-width")
    );
}

function getRenderedSidebarWidth() {
    if (!isWideNavigation()) return Number.parseFloat(getComputedStyle(mainNav).width);
    return Number.parseFloat(getComputedStyle(pageLayout).gridTemplateColumns);
}

function updateSidebarClipping() {
    const sidebarWidth = getSidebarWidth();
    document.body.classList.toggle("sidebar-narrow", sidebarWidth < 219.5);

    pageLayout.style.removeProperty("--mindspace-mobile-icon-offset");

    mainNav.querySelectorAll(sidebarClipRowSelector).forEach((row) => {
        const textIsClipped = Array.from(row.children).some((child) =>
            child.tagName === "SPAN" && child.scrollWidth > child.clientWidth + 1
        );
        row.classList.toggle("is-clipped", row.scrollWidth > row.clientWidth + 1 || textIsClipped);
    });
}

mainNav.addEventListener("transitionend", (event) => {
    if (
        event.target === mainNav &&
        event.propertyName === "width" &&
        pageLayout.classList.contains("sidebar-snapback")
    ) {
        updateSidebarClipping();
    }
});

function clearSidebarSnapback() {
    if (sidebarSnapbackTimer !== null) {
        window.clearTimeout(sidebarSnapbackTimer);
        sidebarSnapbackTimer = null;
    }
    if (sidebarSubpageSnapFrame !== null) {
        window.cancelAnimationFrame(sidebarSubpageSnapFrame);
        sidebarSubpageSnapFrame = null;
        closeSidebarSubpageAtThreshold();
    }
    pageLayout.classList.remove("sidebar-snapback", "sidebar-resize-snapback");
}

function closeSidebarSubpageAtThreshold() {
    if (
        sidebarPageTarget === "navigation" ||
        mainNav.getBoundingClientRect().width > sidebarSubpageBackThreshold
    ) return;

    const backTargets = {
        settings: sidebarSettingsToggle,
        friends: sidebarFriendsToggle,
        notifications: sidebarNotificationsToggle,
        recent: recentMindspacesToggle
    };
    sidebarExpandedForFunction = false;
    if (sidebarPageTarget === "settings") {
        setSidebarDropdownOpen(mindspaceBackupToggle, mindspaceBackupMenu, false);
    }
    queueSidebarPageTransition("navigation", backTargets[sidebarPageTarget]);
}

function watchSidebarSubpageSnap() {
    sidebarSubpageSnapFrame = null;
    closeSidebarSubpageAtThreshold();
    if (sidebarPageTarget !== "navigation" && pageLayout.classList.contains("sidebar-snapback")) {
        sidebarSubpageSnapFrame = window.requestAnimationFrame(watchSidebarSubpageSnap);
    }
}

function isSidebarFunctionOpen() {
    return sidebarPageTarget !== "navigation" ||
        Boolean(mindspaceEditMode) ||
        !sidebarSettingsPage.hidden ||
        !sidebarFriendsPage.hidden ||
        !sidebarNotificationsPage.hidden ||
        !sidebarRecentPage.hidden ||
        mindspaceSearchToggle.getAttribute("aria-expanded") === "true" ||
        mindspaceEditToggle.getAttribute("aria-expanded") === "true" ||
        mindspaceBackupToggle.getAttribute("aria-expanded") === "true";
}

function restoreSidebarAfterFunction() {
    if (!sidebarExpandedForFunction || isSidebarFunctionOpen()) return;

    sidebarExpandedForFunction = false;
    clearSidebarSnapback();
    pageLayout.classList.add("sidebar-snapback");
    document.body.classList.add("sidebar-collapsed");
    updateSidebarClipping();
    sidebarSnapbackTimer = window.setTimeout(clearSidebarSnapback, 220);
}

function expandSidebarForAction() {
    if (!document.body.classList.contains("sidebar-collapsed")) return;

    sidebarExpandedForFunction = true;
    clearSidebarSnapback();
    pageLayout.classList.add("sidebar-snapback");
    document.body.classList.remove("sidebar-collapsed");
    updateSidebarClipping();
    sidebarSnapbackTimer = window.setTimeout(clearSidebarSnapback, 220);
}

function finishSidebarResize(shouldCommit) {
    if (!sidebarResizeState) return;

    const { pointerId, startCollapsed, width } = sidebarResizeState;
    const renderedWidth = mainNav.getBoundingClientRect().width;
    const targetCollapsed = shouldCommit
        ? startCollapsed
            ? renderedWidth < sidebarSnapOpenThreshold
            : renderedWidth <= sidebarSnapCloseThreshold
        : startCollapsed;
    const targetWidth = targetCollapsed ? 40 : 220;
    const shouldAnimate = Math.abs(width - targetWidth) > 1;
    sidebarResizeState = null;

    clearSidebarSnapback();
    if (shouldAnimate) {
        pageLayout.classList.add("sidebar-snapback", "sidebar-resize-snapback");
    }

    pageLayout.style.removeProperty("--mindspace-sidebar-width");

    document.body.classList.toggle("sidebar-collapsed", targetCollapsed);
    updateSidebarClipping();

    if (shouldAnimate) {
        sidebarSnapbackTimer = window.setTimeout(clearSidebarSnapback, 220);
    }

    if (shouldCommit && targetCollapsed && sidebarPageTarget !== "navigation") {
        watchSidebarSubpageSnap();
    }

    if (sidebarResizeHandle.hasPointerCapture(pointerId)) {
        sidebarResizeHandle.releasePointerCapture(pointerId);
    }
}

sidebarResizeHandle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;

    const startWidth = pageLayout.classList.contains("sidebar-snapback")
        ? getRenderedSidebarWidth()
        : getSidebarWidth();
    clearSidebarSnapback();
    event.preventDefault();
    const startCollapsed = document.body.classList.contains("sidebar-collapsed");
    sidebarResizeState = {
        pointerId: event.pointerId,
        startCollapsed,
        startWidth,
        startX: event.clientX,
        width: startWidth
    };
    sidebarResizeHandle.setPointerCapture(event.pointerId);
});

sidebarResizeHandle.addEventListener("pointermove", (event) => {
    if (!sidebarResizeState || event.pointerId !== sidebarResizeState.pointerId) return;

    const currentWidth = Math.max(
        40,
        Math.min(220, sidebarResizeState.startWidth + event.clientX - sidebarResizeState.startX)
    );

    if (currentWidth < sidebarResizeState.width && mindspaceSearchWrapper.classList.contains("is-open")) {
        sidebarExpandedForFunction = false;
        closeMindspaceSearch();
    }

    pageLayout.style.setProperty("--mindspace-sidebar-width", `${currentWidth}px`);
    document.body.classList.toggle("sidebar-collapsed", currentWidth <= sidebarResizeThreshold);
    sidebarResizeState.width = currentWidth;
    updateSidebarClipping();

    closeSidebarSubpageAtThreshold();
});

sidebarResizeHandle.addEventListener("pointerup", (event) => {
    if (sidebarResizeState && event.pointerId === sidebarResizeState.pointerId) {
        finishSidebarResize(true);
    }
});

sidebarResizeHandle.addEventListener("pointercancel", () => finishSidebarResize(false));

function setSidebarDropdownOpen(toggle, menu, isOpen) {
    const closeTimer = sidebarDropdownCloseTimers.get(menu);
    if (closeTimer !== undefined) {
        window.clearTimeout(closeTimer);
        sidebarDropdownCloseTimers.delete(menu);
    }

    toggle.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
        menu.hidden = false;

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            menu.classList.add("is-open");
        } else {
            window.requestAnimationFrame(() => {
                if (toggle.getAttribute("aria-expanded") === "true") {
                    menu.classList.add("is-open");
                }
            });
        }
        return;
    }

    menu.classList.remove("is-open");
    if (menu.hidden) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        menu.hidden = true;
        return;
    }

    const timer = window.setTimeout(() => {
        if (toggle.getAttribute("aria-expanded") === "false") menu.hidden = true;
        sidebarDropdownCloseTimers.delete(menu);
    }, sidebarDropdownAnimationDuration);
    sidebarDropdownCloseTimers.set(menu, timer);
}

function updateNavigationLayout() {
    const isWide = isWideNavigation();
    if (previousNavigationMode !== isWide) {
        if (sidebarResizeState) finishSidebarResize(false);
        document.body.classList.toggle("sidebar-collapsed", !isWide);
        previousNavigationMode = isWide;
    }
}

updateNavigationLayout();
updateMindspaceEditPlacement();
updateSidebarClipping();

mainNav.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("button, a")) {
        expandSidebarForAction();
    }
}, true);

mainNav.addEventListener("click", async (event) => {
    const link = event.target.closest("a.mindspace");
    if (!link) return;
    event.preventDefault();
    await navigateToMindspace(link.dataset.mindspaceId);
    if (!sidebarRecentPage.hidden) {
        await closeSidebarRecent(false);
        restoreSidebarAfterFunction();
    }
});

document.getElementById("logo").addEventListener("click", async (event) => {
    event.preventDefault();
    await navigateToHome();
    restoreSidebarAfterFunction();
});

sidebarSettingsToggle.addEventListener("click", openSidebarSettings);
sidebarSettingsBack.addEventListener("click", () => {
    closeSidebarSettings();
    restoreSidebarAfterFunction();
});
accountPasskeyAction.addEventListener("click", openAccountAuth);
accountRecoverySetupPreview.addEventListener("click", replacePrivateVaultRecoveryKey);
accountRecoveryRestorePreview.addEventListener("click", () => openAccountPrototypeDialog("recoveryRestore"));
accountPrfPreview.addEventListener("click", () => {
    const showLimitation = accountPrfPreview.getAttribute("aria-pressed") !== "true";
    accountPrfPreview.setAttribute("aria-pressed", String(showLimitation));
    accountPrfPreviewLabel.textContent = showLimitation
        ? "Reset preview"
        : "Device limit";
    accountSyncStatus.classList.toggle("is-prf-limitation", showLimitation);
    accountSyncStatus.textContent = showLimitation
        ? "Preview: Private MindSpaces would remain unavailable on a device without secure vault unlocking. Account sign-in does not enable cloud sync."
        : "Not synced. Your MindSpaces remain on this device until cloud sync is connected.";
});
sidebarFriendsToggle.addEventListener("click", openSidebarFriends);
sidebarFriendsBack.addEventListener("click", () => {
    closeSidebarFriends();
    restoreSidebarAfterFunction();
});
sidebarNotificationsToggle.addEventListener("click", openSidebarNotifications);
sidebarNotificationsBack.addEventListener("click", () => {
    closeSidebarNotifications();
    restoreSidebarAfterFunction();
});
recentMindspacesToggle.addEventListener("click", openSidebarRecent);
sidebarRecentBack.addEventListener("click", () => {
    closeSidebarRecent();
    restoreSidebarAfterFunction();
});

sidebarFriendsList.addEventListener("click", (event) => {
    const removeButton = event.target.closest(".sidebar-friend-remove");
    if (!removeButton) return;
    friends = friends.filter((friend) => friend.id !== removeButton.dataset.friendId);
    renderFriends();
});

sidebarNotificationsList.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-notification-id]");
    if (!actionButton) return;

    const notification = notifications.find(
        (item) => item.id === actionButton.dataset.notificationId
    );
    if (!notification) return;

    if (actionButton.classList.contains("sidebar-notification-accept") && notification.friend) {
        if (!friends.some((friend) => friend.id === notification.friend.id)) {
            friends = [...friends, notification.friend];
        }
    }
    notifications = notifications.filter((item) => item.id !== notification.id);
    renderNotifications();
});

mindspaceBackupToggle.addEventListener("click", () => {
    const isOpen = mindspaceBackupToggle.getAttribute("aria-expanded") === "true";
    setSidebarDropdownOpen(mindspaceBackupToggle, mindspaceBackupMenu, !isOpen);
});

mindspaceBackupExport.addEventListener("click", exportMindspaceBackup);
mindspaceBackupImport.addEventListener("click", () => mindspaceBackupFile.click());
mindspaceBackupFile.addEventListener("change", () => {
    const [file] = mindspaceBackupFile.files;
    mindspaceBackupFile.value = "";
    if (file) restoreMindspaceBackup(file);
});

mindspaceSearchToggle.addEventListener("click", () => {
    const isOpen = mindspaceSearchToggle.getAttribute("aria-expanded") === "true";
    mindspaceSearchWrapper.classList.toggle("is-open", !isOpen);
    setSidebarDropdownOpen(mindspaceSearchToggle, mindspaceSearchPanel, !isOpen);
    if (!isOpen) {
        renderMindspaceSearchResults();
        mindspaceSearchInput.focus();
    } else {
        mindspaceSearchClear.hidden = true;
    }
});

mindspaceSearchInput.addEventListener("input", renderMindspaceSearchResults);
mindspaceSearchClear.addEventListener("click", () => {
    mindspaceSearchInput.value = "";
    renderMindspaceSearchResults();
    mindspaceSearchInput.focus();
});

mindspaceSearchInput.addEventListener("keydown", (event) => {
    const firstResult = mindspaceSearchResults.querySelector("a.mindspace");
    if (event.key === "Enter" && firstResult) {
        event.preventDefault();
        firstResult.click();
    } else if (event.key === "ArrowDown" && firstResult) {
        event.preventDefault();
        firstResult.focus();
    }
});

deleteConfirmation.addEventListener("click", (event) => {
    if (event.target !== deleteConfirmation) return;
    closeMindspaceModal(deleteConfirmation, "no");
    dismissEscapeModes();
});

[deleteConfirmation, backupConfirmation, conflictDialog, accountAuthDialog, accountPrototypeDialog, privateVaultDialog, favoriteIconDialog].forEach((dialog) => {
    dialog.addEventListener("close", unlockPageScrollForModal);
});

window.addEventListener("resize", updateModalViewport);
if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", updateModalViewport);
    window.visualViewport.addEventListener("scroll", updateModalViewport);
}
if (navigator.virtualKeyboard) {
    navigator.virtualKeyboard.addEventListener("geometrychange", updateModalViewport);
}

privateVaultDialog.addEventListener("click", (event) => {
    if (event.target !== privateVaultDialog) return;
    closeMindspaceModal(privateVaultDialog, "cancel");
    dismissEscapeModes();
});

backupConfirmation.addEventListener("click", (event) => {
    if (event.target !== backupConfirmation) return;
    closeMindspaceModal(backupConfirmation, "no");
    dismissEscapeModes();
});

conflictDialog.addEventListener("click", (event) => {
    event.stopPropagation();
    if (event.target === conflictDialog) closeMindspaceModal(conflictDialog, "cancel");
});

favoriteIconDialog.addEventListener("click", (event) => {
    if (event.target === favoriteIconDialog) closeMindspaceModal(favoriteIconDialog, "cancel");
});

accountPrototypeDialog.addEventListener("click", (event) => {
    if (event.target === accountPrototypeDialog) closeMindspaceModal(accountPrototypeDialog, "close");
});

accountAuthDialog.addEventListener("click", (event) => {
    if (event.target === accountAuthDialog) closeMindspaceModal(accountAuthDialog, "close");
});

document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const eventPath = event.composedPath();
    const occurredWithin = (selector) => eventPath.some((element) =>
        element instanceof Element && element.matches(selector)
    );

    if (occurredWithin("#sidebar-resize-handle")) return;
    if (occurredWithin("#account-auth-dialog, #account-prototype-dialog")) return;

    if (!occurredWithin(".mindspace-card")) closeMindspaceActionMenus();
    if (!occurredWithin(".mindspace-edit-wrapper")) closeMindspaceEditMenu();
    if (!occurredWithin("#mindspace-search-wrapper")) closeMindspaceSearch();
    if (!occurredWithin("#mindspace-backup-wrapper")) {
        setSidebarDropdownOpen(mindspaceBackupToggle, mindspaceBackupMenu, false);
    }
    if (!sidebarSettingsPage.hidden &&
        !occurredWithin("#sidebar-settings-page, #sidebar-settings-toggle")) {
        closeSidebarSettings(false);
    }
    if (!sidebarFriendsPage.hidden &&
        !occurredWithin("#sidebar-friends-page, #sidebar-friends-toggle")) {
        closeSidebarFriends(false);
    }
    if (!sidebarNotificationsPage.hidden &&
        !occurredWithin("#sidebar-notifications-page, #sidebar-notifications-toggle")) {
        closeSidebarNotifications(false);
    }
    if (!sidebarRecentPage.hidden &&
        !occurredWithin("#sidebar-recent-page, #recent-mindspaces-toggle")) {
        closeSidebarRecent(false);
    }

    if (mindspaceEditMode &&
        !occurredWithin(".mindspace-edit-wrapper, .mindspace, .document-title-input, #delete-confirmation")) {
        dismissEscapeModes();
    }
    if (!nameInput.hidden && !occurredWithin(".add-control")) {
        resetMindspaceInput();
        if (mindspaceEditMode) setMindspaceEditMode(null);
    }
    restoreSidebarAfterFunction();
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && deleteConfirmation.open) {
        event.preventDefault();
        return;
    }

    if (event.key === "Tab") {
        if (!conflictDialog.open && mindspaceEditToggle.getAttribute("aria-expanded") === "true" &&
            mindspaceEditWrapper.closest(".document-title-row")) {
            event.preventDefault();
            const buttons = Array.from(mindspaceEditMenu.querySelectorAll("button:not([hidden])"));
            const currentIndex = buttons.indexOf(document.activeElement);
            const nextIndex = event.shiftKey
                ? (currentIndex <= 0 ? buttons.length - 1 : currentIndex - 1)
                : (currentIndex + 1) % buttons.length;
            buttons[nextIndex]?.focus();
            return;
        }
        const modalIsOpen = deleteConfirmation.open || backupConfirmation.open || conflictDialog.open ||
            accountAuthDialog.open || accountPrototypeDialog.open ||
            privateVaultDialog.open || favoriteIconDialog.open;
        if (accountGate.hidden && !document.body.classList.contains("document-open") && !modalIsOpen) event.preventDefault();
    }

    if (event.key === "Enter" && mindspaceEditMode) {
        const target = event.target;
        const isInteractiveTarget = target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement ||
            target instanceof HTMLButtonElement ||
            target instanceof HTMLSelectElement ||
            (target instanceof HTMLElement && target.isContentEditable);
        if (!isInteractiveTarget) {
            event.preventDefault();
            setMindspaceEditMode(null);
            return;
        }
    }

    if (event.key === "Escape") {
        if (conflictDialog.open) {
            event.preventDefault();
            closeMindspaceModal(conflictDialog, "cancel");
            return;
        }
        if (accountAuthDialog.open) {
            event.preventDefault();
            closeMindspaceModal(accountAuthDialog, "close");
            return;
        }
        if (accountPrototypeDialog.open) {
            event.preventDefault();
            closeMindspaceModal(accountPrototypeDialog, "close");
            return;
        }
        if (favoriteIconDialog.open) {
            event.preventDefault();
            closeMindspaceModal(favoriteIconDialog, "cancel");
            return;
        }
        const openMindspaceActions = main.querySelector(".mindspace-actions-toggle[aria-expanded='true']");
        if (openMindspaceActions) {
            event.preventDefault();
            closeMindspaceActionMenus();
            openMindspaceActions.focus();
            return;
        }
        dismissEscapeModes(true);
    }
});

["pointerdown", "pointermove", "keydown", "click", "input", "change", "wheel", "touchstart", "touchmove", "focusin"]
    .forEach((eventName) => {
        document.addEventListener(eventName, resetMindspaceIdleTimer, { passive: true });
    });

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleMindspaceIdleLock();
});

window.addEventListener("beforeunload", (event) => {
    if ([...mindspaceDocumentStates.values()].some((state) => state.editVersion !== state.savedVersion)) {
        event.preventDefault();
        event.returnValue = "";
    }
});

window.addEventListener("popstate", async () => {
    if (!activeAccountUid || pageLayout.hidden) return;
    if (routeTransitionInProgress || mindspaceTransitionInProgress) {
        restoreCurrentRoute();
        return;
    }
    const url = new URL(window.location.href);
    const nextMindspaceId = url.searchParams.get("mindspaceId");
    if (nextMindspaceId) await navigateToMindspace(nextMindspaceId, { updateHistory: false });
    else await navigateToHome({ updateHistory: false });
});

window.addEventListener("storage", (event) => {
    if (!accountStorage || event.storageArea !== localStorage ||
        event.key !== accountStorage.storageKey("mindspaces")) return;
    accountSyncStatus.textContent = "MindSpaces changed in another tab. Preserve any unsaved text, then reload before making changes.";
    requestWebsiteSync();
});

window.addEventListener("online", requestWebsiteSync);

async function handleAccountSessionChange(uid) {
    if (sessionTransitionPending) return;
    if (activeAccountUid && uid !== activeAccountUid) {
        accountSessionGeneration += 1;
        websiteSync?.stop();
        websiteSync = null;
        websiteSyncConflicts = [];
        accountSyncReview.hidden = true;
        sessionTransitionPending = true;
        pageLayout.hidden = true;
        mindspaceActionsBackdrop.hidden = true;
        accountGate.hidden = false;
        accountGateSignIn.hidden = true;
        accountGateRetry.hidden = true;
        accountGateStatus.textContent = "Account changed. Saving any pending edits…";
        document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close("cancel"));
        try {
            await flushAllMindspaceDocumentSaves();
            window.location.reload();
        } catch (error) {
            console.error("Could not save changes before switching accounts.", error);
            sessionTransitionPending = false;
            accountGateStatus.textContent = "Could not save pending edits. Do not close this tab; check storage and try again.";
            accountGateRetry.hidden = false;
            accountGateRetry.onclick = () => handleAccountSessionChange(uid);
        }
        return;
    }

    if (!uid) {
        accountGateStatus.textContent = "Sign in to create and open your MindSpaces.";
        accountGateSignIn.hidden = false;
        accountGateRetry.hidden = true;
        return;
    }
    if (activeAccountUid) return;

    const generation = ++accountSessionGeneration;
    activeAccountUid = uid;
    accountStorage = createAccountLocalStorage(localStorage, uid);
    mindspaceRepository = createLocalMindspaceRepository(accountStorage, {
        locks: navigator.locks || null,
        preserveSnapshotId: () => mindspaceDocumentStates.has(mindspaceId) ? mindspaceId : null
    });
    privateVaultRepository = createPrivateVaultRepository(accountStorage);
    let initialized = false;
    try {
        await initializeMindspaces();
        initialized = true;
    } catch (error) {
        console.error("Could not initialize MindSpaces.", error);
        const message = document.createElement("p");
        message.textContent = error instanceof Error
            ? error.message
            : "MindSpaces could not be loaded. Check the saved data or browser support, then try again.";
        main.replaceChildren(accountSyncStatus, accountSyncReview, message);
    }
    if (generation !== accountSessionGeneration || sessionTransitionPending) return;
    if (initialized) {
        websiteSync = prepareWebsiteSync(uid, generation);
        requestWebsiteSync();
    }
    accountGate.hidden = true;
    pageLayout.hidden = false;
    updateNavigationLayout();
    updateMindspaceEditPlacement();
    updateSidebarClipping();
}

function handleAccountSessionError(error) {
    console.error("Could not verify the account session.", error);
    accountSessionGeneration += 1;
    websiteSync?.stop();
    websiteSync = null;
    websiteSyncConflicts = [];
    accountSyncReview.hidden = true;
    pageLayout.hidden = true;
    mindspaceActionsBackdrop.hidden = true;
    accountGate.hidden = false;
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close("cancel"));
    accountGateSignIn.hidden = true;
    accountGateRetry.hidden = false;
    accountGateStatus.textContent = "Account status could not be loaded. Try again.";
    accountGateRetry.onclick = async () => {
        try {
            await flushAllMindspaceDocumentSaves();
            window.location.reload();
        } catch (saveError) {
            console.error("Could not save changes before retrying.", saveError);
            accountGateStatus.textContent = "Could not save pending edits. Do not close this tab; check storage and try again.";
        }
    };
}

accountGateSignIn.addEventListener("click", openAccountAuth);
getAccountAuth().catch((error) => {
    accountAuthPromise = null;
    handleAccountSessionError(error);
});

const emailLinkParameters = new URLSearchParams(window.location.search);
if (emailLinkParameters.get("mode") === "signIn" && emailLinkParameters.has("oobCode")) {
    openAccountAuth();
}

if (import.meta.env?.DEV && ["conflict", "conflict-deletion", "conflict-changed"].includes(emailLinkParameters.get("preview"))) {
    conflictPreview.hidden = false;
    const local = {
        id: "preview-conflict",
        name: "Ideas",
        favorite: true,
        favoriteIcon: "star",
        private: false,
        content: "<p>Apples</p>"
    };
    const account = {
        ...local,
        name: "Shopping",
        favorite: false,
        content: "<p>Bread</p>"
    };
    const preview = emailLinkParameters.get("preview");
    requestMindspaceConflictResolution({
        local,
        account: preview === "conflict-deletion" ? null : account,
        previousLocal: preview === "conflict-changed" ? { ...local, name: "Earlier ideas" } : undefined,
        previousAccount: preview === "conflict-changed" ? { ...account, name: "Earlier shopping" } : undefined
    }).catch((error) => {
        console.error("Could not open the conflict preview.", error);
    });
}