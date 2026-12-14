import { createLocalMindspaceRepository, LocalMindspacesChangedError } from "./mindspace-repository.js";
import {
    createPrfSalt,
    createPrivateVaultRepository,
    createRecoveryKey,
    createVaultKey,
    decryptLegacyMindspaceContent,
    decryptVaultContent,
    deriveLegacyMindspaceKey,
    encryptVaultContent,
    isValidPrivateVault,
    unwrapVaultKeyWithPasskey,
    unwrapVaultKeyWithRecoveryKey,
    wrapVaultKeyWithPasskey,
    wrapVaultKeyWithRecoveryKey
} from "./private-vault.js";

const themeToggle = document.getElementById("theme-toggle");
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
const importConfirmation = document.getElementById("import-confirmation");
const importConfirmationPreview = document.getElementById("import-confirmation-preview");
const importConfirmationMessage = document.getElementById("import-confirmation-message");
const importConfirmationAccount = document.getElementById("import-confirmation-account");
const conflictDialog = document.getElementById("conflict-dialog");
const conflictForm = document.getElementById("conflict-form");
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
const privatePasswordDialog = document.getElementById("private-password-dialog");
const privatePasswordForm = document.getElementById("private-password-form");
const privatePasswordConfirmButton = privatePasswordForm.querySelector('button[value="confirm"]');
const privatePasswordInput = privatePasswordForm.querySelector(".private-password-input");
const privatePasswordSlots = Array.from(privatePasswordForm.querySelectorAll(".private-password-slot"));
const privatePasswordMessage = document.getElementById("private-password-message");
const privatePasswordError = document.getElementById("private-password-error");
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
const mindspaceRepository = createLocalMindspaceRepository(localStorage, { locks: navigator.locks || null });
const mindspaceSnapshotBaselines = new WeakMap();
const privateVaultRepository = createPrivateVaultRepository(localStorage);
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
let privatePasswordValidator = null;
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
    if (deleteConfirmation.open || backupConfirmation.open || importConfirmation.open || conflictDialog.open || accountAuthDialog.open || accountPrototypeDialog.open ||
        privatePasswordDialog.open || privateVaultDialog.open || favoriteIconDialog.open) return;

    document.documentElement.classList.remove("modal-open");
    document.body.classList.remove("modal-open");
    document.documentElement.style.removeProperty("--mindspace-page-scroll-top");
    document.documentElement.style.removeProperty("--mindspace-dialog-viewport-height");
    document.documentElement.style.removeProperty("--mindspace-dialog-center-y");
    window.scrollTo(0, modalPageScrollY);
}

function updateModalViewport() {
    if (!deleteConfirmation.open && !backupConfirmation.open && !importConfirmation.open && !conflictDialog.open && !accountAuthDialog.open && !accountPrototypeDialog.open &&
        !privatePasswordDialog.open && !privateVaultDialog.open && !favoriteIconDialog.open) return;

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
                copyLocalMindspaces: copyLocalMindspacesToAccount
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

[deleteConfirmation, backupConfirmation, importConfirmation, conflictDialog, accountAuthDialog, accountPrototypeDialog, privatePasswordDialog, privateVaultDialog, favoriteIconDialog].forEach((dialog) => {
    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        const returnValue = dialog === accountAuthDialog
            ? "close"
            : dialog === conflictDialog || dialog === privatePasswordDialog || dialog === privateVaultDialog || dialog === favoriteIconDialog
                ? "cancel"
                : "no";
        closeMindspaceModal(dialog, returnValue);
    });
});

[deleteConfirmation, backupConfirmation, importConfirmation, accountAuthDialog, accountPrototypeDialog, favoriteIconDialog].forEach((dialog) => {
    dialog.addEventListener("submit", (event) => {
        if (!(event.target instanceof HTMLFormElement) || event.target.method !== "dialog") return;
        event.preventDefault();
        closeMindspaceModal(dialog, event.submitter ? event.submitter.value : "cancel");
    });
});

function getMindspaces() {
    const mindspaces = mindspaceRepository.getSnapshot();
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
        (mindspace.privatePassword === undefined ||
            (typeof mindspace.privatePassword === "string" && /^\d{4}$/.test(mindspace.privatePassword))) &&
        (mindspace.content === undefined || typeof mindspace.content === "string") &&
        (mindspace.privateContent === undefined ||
            (mindspace.privateContent &&
                [1, 2, 3].includes(mindspace.privateContent.version) &&
                typeof mindspace.privateContent.iv === "string" &&
                typeof mindspace.privateContent.ciphertext === "string" &&
                (mindspace.privateContent.version === 3
                    ? typeof mindspace.privateContent.preview === "string"
                    : typeof mindspace.privateContent.salt === "string" &&
                        (mindspace.privateContent.version !== 2 ||
                            typeof mindspace.privateContent.preview === "string")))));
}

function bytesToBase64(bytes) {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
}

async function encryptMindspaceContent(content, key, salt) {
    const safeContent = sanitizeMindspaceContent(content);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        documentEncoder.encode(safeContent)
    );
    return {
        version: 2,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
        preview: await createMindspaceEncryptedPreview(safeContent, key)
    };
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

async function decryptMindspaceContent(mindspace, pin, vaultKey = null) {
    const encryptedContent = mindspace.privateContent;
    if (!encryptedContent) return null;

    if (encryptedContent.version === 3) {
        if (!vaultKey) throw new Error("The private vault must be unlocked before opening this MindSpace.");
        return {
            key: vaultKey,
            content: await decryptVaultContent(encryptedContent, vaultKey, mindspace.id)
        };
    }

    return decryptLegacyMindspaceContent(encryptedContent, pin);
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

async function saveMindspaces(mindspaces) {
    const expectedMindspaces = mindspaceSnapshotBaselines.get(mindspaces) || mindspaceRepository.getSnapshot();
    try {
        await mindspaceRepository.replaceAll(mindspaces, { expectedMindspaces });
    } catch (error) {
        if (error instanceof LocalMindspacesChangedError) {
            console.error("Could not save an outdated MindSpace snapshot.", error);
            accountSyncStatus.textContent = error.message;
            mindspaceEditStatus.textContent = error.message;
        }
        throw error;
    }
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
        localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(backup.recentMindspaceIds));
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
    return queueSidebarPageTransition("navigation", restoreFocus ? recentMindspacesToggle : null);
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
    if (!mode) restoreSidebarAfterFunction();
}

function getRecentMindspaceIds() {
    const storedIdsValue = localStorage.getItem(recentMindspacesStorageKey);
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
        localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(ids));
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
    localStorage.setItem(
        recentMindspacesStorageKey,
        JSON.stringify(ids.slice(0, recentMindspacesLimit))
    );
    renderRecentMindspaces();
}

function removeMindspaceIdFromRecentIds(id) {
    const ids = getRecentMindspaceIds().filter((recentId) => recentId !== id);
    localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(ids));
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

function confirmLocalMindspaceImport({ email = null, count = null } = {}) {
    importConfirmationMessage.textContent = count === null
        ? "Copy the non-private MindSpaces in this browser to your account?"
        : `Copy ${count} non-private MindSpace${count === 1 ? "" : "s"} from this browser to your account?`;
    importConfirmationAccount.hidden = email === null;
    importConfirmationAccount.textContent = email === null ? "" : `Account: ${email}`;
    return new Promise((resolve) => {
        importConfirmation.returnValue = "no";
        importConfirmation.addEventListener("close", () => {
            resolve(importConfirmation.returnValue === "yes");
        }, { once: true });
        showMindspaceModal(importConfirmation);
    });
}

async function copyLocalMindspacesToAccount(user, isCurrentAccount) {
    await closeMindspaceModal(accountAuthDialog, "close");
    try {
        if (mindspaceId !== null) {
            await navigateToHome();
            if (mindspaceId !== null) throw new Error("Return to Home before copying MindSpaces.");
        }

        const [{ createAccountMindspaceRepository }, { importLocalMindspaces }] = await Promise.all([
            import("./firebase-mindspace-client.js"),
            import("./mindspace-import.js")
        ]);
        const result = await importLocalMindspaces({
            localRepository: mindspaceRepository,
            accountRepository: createAccountMindspaceRepository(user.uid),
            isCurrentAccount,
            confirmImport: async (count) => {
                const confirmed = await confirmLocalMindspaceImport({ email: user.email, count });
                if (confirmed) accountSyncStatus.textContent = "Copying MindSpaces to your account…";
                return confirmed;
            },
            resolveConflict: requestMindspaceConflictResolution
        });
        if (mindspaceId === null) {
            renderMindspaces();
            renderRecentMindspaces();
        }

        const progress = `${result.imported} copied, ${result.unchanged} already present, ` +
            `${result.resolved} conflict${result.resolved === 1 ? "" : "s"} resolved.`;
        if (result.status === "empty") {
            accountSyncStatus.textContent = "There are no non-private MindSpaces in this browser to copy.";
        } else if (result.status === "cancelled") {
            accountSyncStatus.textContent = "Copy cancelled. No MindSpaces were copied.";
        } else if (result.status === "conflicts-cancelled") {
            accountSyncStatus.textContent = `Copy stopped with conflicts unresolved. ${progress} You can retry later.`;
        } else if (result.status === "account-changed" || result.status === "account-missing") {
            const reason = result.status === "account-changed" ? "changed" : "was deleted";
            accountSyncStatus.textContent = `The account version ${reason}. ${progress} The local version was kept; retry the copy if needed.`;
        } else if (result.status === "completed") {
            accountSyncStatus.textContent = `${progress} Further changes are not automatically synced.`;
        } else {
            throw new Error(`Unknown MindSpace import status: ${result.status}`);
        }
    } catch (error) {
        console.error("Could not complete the MindSpace copy.", error);
        if (mindspaceId === null) {
            renderMindspaces();
            renderRecentMindspaces();
        }
        const detail = error instanceof Error ? error.message : "An unexpected error occurred.";
        accountSyncStatus.textContent = `Copy stopped. Some MindSpaces may already have been copied. ${detail}`;
    }
}

function describeConflictFavorite(mindspace) {
    const icon = favoriteIconChoices.find((choice) => choice.id === (mindspace.favoriteIcon || "star"));
    return `Favorite: ${mindspace.favorite ? "On" : "Off"} · Icon: ${icon.label}`;
}

function selectConflictVersion(source) {
    if (!conflictState) throw new Error("No MindSpace conflict is open.");
    if (conflictState.selected) {
        conflictState.drafts[conflictState.selected] = {
            name: conflictResultName.value,
            content: sanitizeMindspaceContent(conflictResultContent.innerHTML),
            contentChanged: conflictState.contentChanged
        };
    }

    const version = conflictState.versions[source];
    const draft = conflictState.drafts[source];
    conflictState.selected = source;
    conflictState.contentChanged = draft ? draft.contentChanged : false;
    conflictEditorState = { tabIndentations: [], listNesting: null, pendingListSpace: null };
    conflictResultName.value = draft ? draft.name : version.name;
    conflictResultContent.innerHTML = draft ? draft.content : sanitizeMindspaceContent(version.content || "");
    conflictResultFavorite.textContent = describeConflictFavorite(version);
    document.getElementById("conflict-result-title").textContent =
        `Result · Starting version: ${source === "local" ? "This device" : "Account"}`;
    Object.entries(conflictVersions).forEach(([key, elements]) => {
        elements.button.setAttribute("aria-pressed", String(key === source));
    });
    conflictError.hidden = true;
    conflictResult.hidden = false;
    conflictConfirm.disabled = false;
    conflictResult.scrollIntoView({ block: "nearest" });
}

export function requestMindspaceConflictResolution({ local, account }) {
    if (conflictDialog.open) throw new Error("A MindSpace conflict is already open.");
    if (!isValidMindspace(local) || !isValidMindspace(account) ||
        local.private !== false || account.private !== false || !local.id || local.id !== account.id) {
        throw new TypeError("A conflict requires two non-private versions of the same MindSpace.");
    }

    conflictState = {
        versions: { local: { ...local }, account: { ...account } },
        drafts: {},
        selected: null,
        contentChanged: false,
        resolution: null
    };
    Object.entries(conflictVersions).forEach(([key, elements]) => {
        const version = conflictState.versions[key];
        elements.name.textContent = version.name;
        elements.favorite.textContent = describeConflictFavorite(version);
        elements.content.innerHTML = sanitizeMindspaceContent(version.content || "");
        elements.button.setAttribute("aria-pressed", "false");
    });
    conflictResult.hidden = true;
    conflictConfirm.disabled = true;
    conflictError.hidden = true;
    conflictDialog.returnValue = "cancel";
    conflictDialog.scrollTop = 0;

    return new Promise((resolve, reject) => {
        const onClose = () => {
            const resolution = conflictState.resolution;
            conflictState = null;
            conflictEditorState = null;
            Object.values(conflictVersions).forEach((elements) => {
                elements.name.textContent = "";
                elements.favorite.textContent = "";
                elements.content.replaceChildren();
            });
            conflictResultName.value = "";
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

conflictForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter?.value !== "confirm") {
        closeMindspaceModal(conflictDialog, "cancel");
        return;
    }
    if (!conflictResultName.value.trim()) {
        conflictError.textContent = "Enter a name for the result.";
        conflictError.hidden = false;
        conflictResultName.focus();
        return;
    }
    const selected = conflictState.versions[conflictState.selected];
    conflictState.resolution = { ...selected, name: conflictResultName.value };
    if (conflictState.contentChanged) {
        conflictState.resolution.content = sanitizeMindspaceContent(conflictResultContent.innerHTML);
    }
    closeMindspaceModal(conflictDialog, "confirm");
});

function requestPrivatePassword(message, validator = null) {
    return new Promise((resolve) => {
        privatePasswordInput.value = "";
        privatePasswordSlots.forEach((slot) => {
            slot.textContent = "";
            slot.classList.remove("is-invalid");
            slot.classList.remove("is-valid");
        });
        privatePasswordMessage.textContent = message;
        privatePasswordError.textContent = "Incorrect PIN. Please try again.";
        privatePasswordError.hidden = true;
        privatePasswordValidator = validator;
        privatePasswordConfirmButton.hidden = validator !== null;
        privatePasswordDialog.returnValue = "cancel";

        privatePasswordDialog.addEventListener("close", () => {
            const pin = privatePasswordInput.value;
            resolve(privatePasswordDialog.returnValue === "confirm" ? pin : null);
            privatePasswordForm.reset();
            privatePasswordValidator = null;
            privatePasswordMessage.textContent = "Enter the old PIN once to migrate this private MindSpace.";
            privatePasswordError.textContent = "Incorrect PIN. Please try again.";
            privatePasswordError.hidden = true;
            privatePasswordSlots.forEach((slot) => {
                slot.classList.remove("is-invalid");
                slot.classList.remove("is-valid");
            });
        }, { once: true });

        showMindspaceModal(privatePasswordDialog);
        privatePasswordInput.focus();
    });
}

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
    const key = await createVaultKey();
    const recoveryKey = createRecoveryKey();
    const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, recoveryKey);
    let passkeyWrappers = [];
    try {
        if (authentication.prfOutput) {
            passkeyWrappers = [await wrapVaultKeyWithPasskey(
                key,
                authentication.prfOutput,
                authentication.credentialId,
                prfSalt
            )];
        }
    } finally {
        authentication.prfOutput?.fill(0);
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
    privateVaultRepository.save(vault);
    return { key, vault };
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
        const vault = privateVaultRepository.get();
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
        const recoveryKey = createRecoveryKey();
        const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, recoveryKey);
        const confirmed = await requestPrivateVaultDialog({
            mode: "setup",
            title: "Replace recovery key",
            message: "This replaces the current recovery key. MindSpace backups made earlier may still contain the previous wrapped key.",
            recoveryKey
        });
        if (!confirmed) return;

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

async function promptToUnlockMindspace(mindspace) {
    try {
        if (mindspace.privateContent.version === 3) {
            const key = await getPrivateVaultKey();
            if (!key) return null;
            return await decryptMindspaceContent(mindspace, null, key);
        }

        let decryptedContent = null;
        const pin = await requestPrivatePassword(
            "Enter the old four-digit PIN once to migrate this private MindSpace.",
            async (legacyPin) => {
                decryptedContent = await decryptMindspaceContent(mindspace, legacyPin);
                return decryptedContent !== null;
            }
        );
        if (pin === null || !decryptedContent) return null;

        const key = await getPrivateVaultKey(true);
        if (!key) return null;
        const migratedContent = await encryptPrivateVaultMindspaceContent(
            decryptedContent.content,
            key,
            mindspace.id
        );
        const mindspaces = getMindspaces();
        const storedMindspace = mindspaces.find((item) => item.id === mindspace.id);
        if (!storedMindspace) {
            throw new Error("The MindSpace disappeared during private-content migration.");
        }
        storedMindspace.privateContent = migratedContent;
        await saveMindspaces(mindspaces);
        mindspace.privateContent = migratedContent;
        return { key, content: decryptedContent.content };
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
            const unlocked = await promptToUnlockMindspace(mindspace);
            if (!unlocked) return false;
            content = unlocked.content;
        }

        mindspace.private = false;
        mindspace.content = content;
        delete mindspace.privateContent;
        clearMindspaceIdleTimer();
        unlockedMindspaceKeys.delete(mindspace.id);
        return true;
    }

    const key = await getPrivateVaultKey(true);
    if (!key) return false;
    const content = getCurrentMindspaceContent(mindspace);
    const privateContent = await encryptPrivateVaultMindspaceContent(content, key, mindspace.id);
    mindspace.private = true;
    mindspace.privateContent = privateContent;
    delete mindspace.content;
    if (mindspaceDocumentStates.has(mindspace.id)) {
        unlockedMindspaceKeys.set(mindspace.id, key);
    }
    return true;
}

async function migrateLegacyPrivateMindspaces() {
    const mindspaces = getMindspaces();
    let changed = false;

    for (const mindspace of mindspaces) {
        if (!mindspace.private) continue;
        if (mindspace.privatePassword) {
            if (!mindspace.privateContent) {
                const salt = crypto.getRandomValues(new Uint8Array(16));
                const key = await deriveLegacyMindspaceKey(mindspace.privatePassword, salt);
                mindspace.privateContent = await encryptMindspaceContent(
                    sanitizeMindspaceContent(mindspace.content || ""),
                    key,
                    salt
                );
            }
            delete mindspace.privatePassword;
            delete mindspace.content;
            changed = true;
        }

        if (!mindspace.privateContent) {
            throw new Error(`Private MindSpace "${mindspace.name}" has no encrypted content or legacy PIN.`);
        }

        if (mindspace.content !== undefined) {
            throw new Error(`Private MindSpace "${mindspace.name}" still contains unencrypted content.`);
        }
    }

    if (changed) await saveMindspaces(mindspaces);
}

async function verifyMindspaceAccess(mindspace) {
    if (!mindspace.private) return true;

    return (await promptToUnlockMindspace(mindspace)) !== null;
}

async function persistMindspaceDocument(mindspaceId, state) {
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) return;

    const content = sanitizeMindspaceContent(state.editor.innerHTML);
    if (mindspace.private) {
        const key = unlockedMindspaceKeys.get(mindspace.id);
        if (!key || !mindspace.privateContent) {
            throw new Error("The private MindSpace is locked and cannot be saved.");
        }
        if (mindspace.privateContent.version !== 3) {
            throw new Error("The private MindSpace must be migrated before it can be saved.");
        }
        mindspace.privateContent = await encryptPrivateVaultMindspaceContent(content, key, mindspace.id);
        delete mindspace.content;
    } else {
        mindspace.content = content;
    }

    await saveMindspaces(mindspaces);
}

function enqueueMindspaceDocumentSave(mindspaceId, state) {
    state.saveQueue = state.saveQueue.then(() => {
        state.saveError = null;
        const status = document.getElementById("document-save-status");
        if (status) status.textContent = "Saving…";
        return persistMindspaceDocument(mindspaceId, state).then(() => {
            if (status) status.textContent = "Saved on this device";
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
    }
    await state.saveQueue;
    if (state.saveError) throw state.saveError;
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
    clearMindspaceIdleTimer();
    const mindspace = getMindspaces().find((item) => item.id === mindspaceId);
    if (!mindspace || !mindspace.private || !unlockedMindspaceKeys.has(mindspaceId)) return;

    mindspaceTransitionInProgress = true;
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
        mindspaceTransitionInProgress = false;
        if (unlockedMindspaceKeys.has(mindspaceId)) startMindspaceIdleTimer(mindspaceId);
    }
}

privatePasswordForm.addEventListener("submit", async (event) => {
    const submitter = event.submitter;
    if (submitter && submitter.value === "cancel") {
        event.preventDefault();
        closeMindspaceModal(privatePasswordDialog, "cancel");
        return;
    }

    const pin = privatePasswordInput.value;
    event.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
        privatePasswordSlots.forEach((slot) => {
            slot.classList.add("is-invalid");
            window.setTimeout(() => slot.classList.remove("is-invalid"), 650);
        });
        return;
    }

    if (privatePasswordValidator) {
        try {
            if (!(await privatePasswordValidator(pin))) {
                privatePasswordError.textContent = "Incorrect PIN. Please try again.";
                privatePasswordError.hidden = false;
                privatePasswordInput.value = "";
                privatePasswordSlots.forEach((slot) => {
                    slot.textContent = "";
                    slot.classList.add("is-invalid");
                    window.setTimeout(() => slot.classList.remove("is-invalid"), 650);
                });
                privatePasswordInput.focus();
                return;
            }
        } catch (error) {
            console.error("Could not verify the legacy MindSpace PIN.", error);
            privatePasswordError.textContent = "Could not migrate this private MindSpace. Please try again.";
            privatePasswordError.hidden = false;
            return;
        }
    }

    privatePasswordSlots.forEach((slot) => slot.classList.add("is-valid"));
    await new Promise((resolve) => window.setTimeout(resolve, 650));
    if (privatePasswordDialog.open) await closeMindspaceModal(privatePasswordDialog, "confirm");
});

privatePasswordInput.addEventListener("input", () => {
    const enteredValue = privatePasswordInput.value;
    const containsNonDigit = /\D/.test(enteredValue);
    privatePasswordInput.value = enteredValue.replace(/\D/g, "").slice(0, 4);
    privatePasswordSlots.forEach((slot, index) => {
        slot.textContent = privatePasswordInput.value[index] ? "•" : "";
        slot.classList.remove("is-invalid");
        slot.classList.remove("is-valid");
    });
    privatePasswordError.textContent = containsNonDigit
        ? "Only numbers are allowed."
        : "Incorrect PIN. Please try again.";
    privatePasswordError.hidden = !containsNonDigit;
    if (privatePasswordInput.value.length === 4 && privatePasswordValidator) {
        privatePasswordForm.requestSubmit();
    }
});

privatePasswordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        privatePasswordForm.requestSubmit();
    }
});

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
            saveError: null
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
        if (mindspace) scheduleMindspaceDocumentSave(mindspace.id, mindspaceDocumentStates.get(mindspace.id));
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
    main.replaceChildren(accountSyncStatus, titleRow, saveStatus, editor);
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
    if ([2, 3].includes(mindspace.privateContent.version)) {
        encryptedText.innerHTML = sanitizeMindspaceContent(mindspace.privateContent.preview);
    } else {
        encryptedText.textContent = mindspace.privateContent.ciphertext;
    }

    document.body.classList.add("document-open");
    main.classList.add("document-view");
    const titleRow = document.createElement("div");
    titleRow.className = "document-title-row";
    titleRow.append(title);
    main.replaceChildren(accountSyncStatus, titleRow, encryptedText);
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
    if (routeTransitionInProgress) return;

    routeTransitionInProgress = true;
    try {
        await getMotionAnimation(main, [
            { opacity: 1, transform: "translateY(0)" },
            { opacity: 0, transform: "translateY(-6px)" }
        ], motionMicroDuration);
        renderView();
        await animateMainViewEntrance();
    } finally {
        routeTransitionInProgress = false;
    }
}

function showMindspaceHome() {
    mindspaceId = null;
    document.body.classList.remove("document-open");
    main.classList.remove("document-view");
    main.replaceChildren(accountSyncStatus, addControl);
    renderMindspaces();
    document.title = "MindSpace";
}

async function navigateToHome({ updateHistory = true } = {}) {
    if (mindspaceId === null || routeTransitionInProgress) return;

    const leavingMindspaceId = mindspaceId;
    if (leavingMindspaceId !== null) await flushMindspaceDocumentSave(leavingMindspaceId);
    clearMindspaceIdleTimer();
    mindspaceDocumentStates.delete(leavingMindspaceId);
    unlockedMindspaceKeys.delete(leavingMindspaceId);
    setMindspaceEditMode(null);
    await transitionMainView(() => {
        showMindspaceHome();
        if (updateHistory) {
            const homeUrl = new URL(window.location.href);
            homeUrl.searchParams.delete("mindspaceId");
            homeUrl.searchParams.delete("mindspace");
            window.history.pushState({}, "", homeUrl);
        }
    });
}

async function navigateToMindspace(id, { updateHistory = true } = {}) {
    if (routeTransitionInProgress || (id === mindspaceId && document.body.classList.contains("document-open"))) return;

    const mindspace = getMindspaces().find((item) => item.id === id);
    if (!mindspace) return;
    if (mindspaceId !== null) await flushMindspaceDocumentSave(mindspaceId);

    const previousMindspaceId = mindspaceId;
    let content = mindspace.content || "";
    if (mindspace.private) {
        const unlocked = await promptToUnlockMindspace(mindspace);
        if (!unlocked) return;
        unlockedMindspaceKeys.set(mindspace.id, unlocked.key);
        content = unlocked.content;
    }

    clearMindspaceIdleTimer();
    if (previousMindspaceId !== null && previousMindspaceId !== mindspace.id) {
        mindspaceDocumentStates.delete(previousMindspaceId);
        unlockedMindspaceKeys.delete(previousMindspaceId);
    }
    mindspaceId = mindspace.id;
    rememberOpenedMindspace(mindspace.id);
    await transitionMainView(() => {
        showMindspaceDocument(mindspace, content);
        mindspaceEditWrapper.hidden = false;
        if (updateHistory) {
            const documentUrl = new URL(window.location.href);
            documentUrl.searchParams.set("mindspaceId", mindspace.id);
            documentUrl.searchParams.delete("mindspace");
            window.history.pushState({}, "", documentUrl);
        }
    });
    if (mindspace.private) startMindspaceIdleTimer(mindspace.id);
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
    main.replaceChildren(accountSyncStatus, titleRow, animation);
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
    await migrateLegacyPrivateMindspaces();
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
        rememberOpenedMindspace(openedMindspace.id);
        showMindspaceDocument(openedMindspace, openedMindspace.content || "");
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
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) return;

    await flushMindspaceDocumentSave(mindspace.id);
    if ((mode === "delete" || mode === "rename") && !(await verifyMindspaceAccess(mindspace))) {
        setMindspaceEditMode(null);
        return;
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
    if (!title) return;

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
    const card = Array.from(main.querySelectorAll(".mindspace-card")).find((item) =>
        item.querySelector(".mindspace").dataset.mindspaceId === favoriteIconMindspaceId
    );
    favoriteIconMindspaceId = null;
    if (card) card.querySelector(".mindspace-actions-toggle").focus();
});

async function applyMindspaceCardAction(action, mindspaceId, link) {
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.id === mindspaceId);
    if (!mindspace) return;

    await flushMindspaceDocumentSave(mindspace.id);
    if ((action === "rename" || action === "delete") &&
        !(await verifyMindspaceAccess(mindspace))) return;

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
        if (!(await confirmMindspaceDeletion())) return;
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
        if (mindspaceTransitionInProgress) return;
        const mindspace = getMindspaces().find((item) => item.id === privateToggle.dataset.mindspaceId);
        if (!mindspace || !mindspace.private) return;

        if (unlockedMindspaceKeys.has(mindspace.id)) {
            await lockOpenedMindspace(mindspace.id);
        } else {
            const unlocked = await promptToUnlockMindspace(mindspace);
            if (!unlocked) return;

            mindspaceTransitionInProgress = true;
            try {
                showLockedMindspaceDocument(mindspace);
                await animateMindspaceTextTransition(
                    mindspace,
                    mindspace.privateContent.preview,
                    unlocked.content,
                    "ltr"
                );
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

    const mindspaces = getMindspaces();
    const selectedMindspace = mindspaces.find((mindspace) => mindspace.id === link.dataset.mindspaceId);
    if (!selectedMindspace) return;

    if (!mindspaceEditMode) {
        event.preventDefault();
        await navigateToMindspace(selectedMindspace.id);
        return;
    }
    event.preventDefault();
    if ((mindspaceEditMode === "rename" || mindspaceEditMode === "delete") &&
        !(await verifyMindspaceAccess(selectedMindspace))) return;
    await flushMindspaceDocumentSave(selectedMindspace.id);

    if (mindspaceEditMode === "favorite") {
        selectedMindspace.favorite = !selectedMindspace.favorite;
    } else if (mindspaceEditMode === "private") {
        if (!(await setMindspacePrivate(selectedMindspace))) return;
    } else if (mindspaceEditMode === "rename") {
        startInlineRename(link, selectedMindspace);
        return;
    } else if (mindspaceEditMode === "delete") {
        if (!(await confirmMindspaceDeletion())) return;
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

[deleteConfirmation, backupConfirmation, importConfirmation, conflictDialog, accountAuthDialog, accountPrototypeDialog, privatePasswordDialog, privateVaultDialog, favoriteIconDialog].forEach((dialog) => {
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

privatePasswordDialog.addEventListener("click", (event) => {
    if (event.target !== privatePasswordDialog) return;
    closeMindspaceModal(privatePasswordDialog, "cancel");
    dismissEscapeModes();
});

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

importConfirmation.addEventListener("click", (event) => {
    event.stopPropagation();
    if (event.target !== importConfirmation) return;
    closeMindspaceModal(importConfirmation, "no");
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
        !occurredWithin(".mindspace-edit-wrapper, .mindspace, .document-title-input, #delete-confirmation, #private-password-dialog")) {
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
        if (!importConfirmation.open && !conflictDialog.open && mindspaceEditToggle.getAttribute("aria-expanded") === "true" &&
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
        const modalIsOpen = deleteConfirmation.open || backupConfirmation.open || importConfirmation.open || conflictDialog.open ||
            accountAuthDialog.open || accountPrototypeDialog.open ||
            privatePasswordDialog.open || privateVaultDialog.open || favoriteIconDialog.open;
        if (!document.body.classList.contains("document-open") && !modalIsOpen) event.preventDefault();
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
        if (importConfirmation.open) {
            event.preventDefault();
            closeMindspaceModal(importConfirmation, "no");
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

window.addEventListener("popstate", async () => {
    const url = new URL(window.location.href);
    const nextMindspaceId = url.searchParams.get("mindspaceId");
    if (nextMindspaceId) await navigateToMindspace(nextMindspaceId, { updateHistory: false });
    else await navigateToHome({ updateHistory: false });
});

window.addEventListener("storage", (event) => {
    if (event.storageArea !== localStorage || event.key !== "mindspaces") return;
    accountSyncStatus.textContent = "MindSpaces changed in another tab. Preserve any unsaved text, then reload before making changes.";
});

initializeMindspaces().catch((error) => {
    console.error("Could not initialize MindSpaces.", error);
    const message = document.createElement("p");
    message.textContent = "MindSpaces could not be loaded. Check the saved data or browser support, then try again.";
    main.replaceChildren(accountSyncStatus, message);
});

const emailLinkParameters = new URLSearchParams(window.location.search);
if (emailLinkParameters.get("mode") === "signIn" && emailLinkParameters.has("oobCode")) {
    openAccountAuth();
}

if (import.meta.env?.DEV && emailLinkParameters.get("preview") === "import-confirmation") {
    importConfirmationPreview.hidden = false;
    confirmLocalMindspaceImport().catch((error) => {
        console.error("Could not open the import confirmation preview.", error);
    });
}

if (import.meta.env?.DEV && emailLinkParameters.get("preview") === "conflict") {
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
    requestMindspaceConflictResolution({ local, account }).catch((error) => {
        console.error("Could not open the conflict preview.", error);
    });
}