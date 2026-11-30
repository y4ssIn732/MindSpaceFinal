const themeToggle = document.getElementById("theme-toggle");
const themeIcon = themeToggle.querySelector("i");
const isDarkModeOnLoad = localStorage.getItem("theme") === "dark";
const addControl = document.querySelector(".add-control");
const addButton = document.getElementById("add-button");
const nameInput = document.getElementById("name-input");
const main = document.querySelector("main");
const recentMindspaces = document.getElementById("recent-mindspaces");
const recentMindspaceList = recentMindspaces.querySelector("ul");
const deleteConfirmation = document.getElementById("delete-confirmation");
const privatePasswordDialog = document.getElementById("private-password-dialog");
const privatePasswordForm = document.getElementById("private-password-form");
const privatePasswordConfirmButton = privatePasswordForm.querySelector('button[value="confirm"]');
const privatePasswordInputs = Array.from(privatePasswordForm.querySelectorAll(".private-password-input"));
const privatePasswordMessage = document.getElementById("private-password-message");
const privatePasswordError = document.getElementById("private-password-error");
const recentMindspacesStorageKey = "recentMindspaces";
const mindspacesStorageKey = "mindspaces";
const mindspaceUnlockStorageKey = "mindspaceUnlock";
const mindspaceEditToggle = document.getElementById("mindspace-edit-toggle");
const mindspaceEditLabel = document.getElementById("mindspace-edit-label");
const mindspaceEditIcon = document.getElementById("mindspace-edit-icon");
const mindspaceEditMenu = document.getElementById("mindspace-edit-menu");
const mindspaceEditStatus = document.getElementById("mindspace-edit-status");
const mindspaceEditWrapper = document.querySelector(".mindspace-edit-wrapper");
let mindspaceEditMode = null;
let renamingMindspaceId = null;
let renamingLink = null;
let privatePasswordExpected = null;

function getMindspaces() {
    const storedMindspaces = localStorage.getItem(mindspacesStorageKey);
    if (!storedMindspaces) return [];

    const mindspaces = JSON.parse(storedMindspaces);
    if (!Array.isArray(mindspaces) || mindspaces.some((mindspace) =>
        !mindspace || typeof mindspace.id !== "string" ||
        typeof mindspace.name !== "string" || typeof mindspace.favorite !== "boolean" ||
        (mindspace.private !== undefined && typeof mindspace.private !== "boolean") ||
        (mindspace.privatePassword !== undefined &&
            (typeof mindspace.privatePassword !== "string" || !/^\d{4}$/.test(mindspace.privatePassword)))
    )) {
        throw new Error("Stored MindSpaces must be an array of valid MindSpaces.");
    }

    mindspaces.forEach((mindspace) => {
        if (mindspace.private === undefined) mindspace.private = false;
    });
    return mindspaces;
}

function saveMindspaces(mindspaces) {
    localStorage.setItem(mindspacesStorageKey, JSON.stringify(mindspaces));
}

function createMindspaceLink(mindspace) {
    const documentUrl = new URL(window.location.href);
    documentUrl.searchParams.set("mindspace", mindspace.name);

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
        const favoriteIcon = document.createElement("i");
        favoriteIcon.className = "bi bi-star-fill mindspace-favorite-icon";
        favoriteIcon.setAttribute("aria-hidden", "true");
        link.append(favoriteIcon);
    }
    link.append(name);
    if (mindspace.private) {
        const privateIcon = document.createElement("i");
        privateIcon.className = "fas fa-eye-slash mindspace-private-icon";
        privateIcon.setAttribute("aria-hidden", "true");
        link.append(privateIcon);
    }
    return link;
}

function renderMindspaces() {
    const mindspaces = getMindspaces();
    main.querySelectorAll(".mindspace").forEach((link) => link.remove());
    const sortedMindspaces = mindspaces
        .map((mindspace, index) => ({ mindspace, index }))
        .sort((a, b) => Number(b.mindspace.favorite) - Number(a.mindspace.favorite) || a.index - b.index)
        .map(({ mindspace }) => mindspace);

    sortedMindspaces.forEach((mindspace) => {
        main.insertBefore(createMindspaceLink(mindspace), addControl);
    });
}

function closeMindspaceEditMenu() {
    mindspaceEditMenu.hidden = true;
    mindspaceEditToggle.setAttribute("aria-expanded", "false");
}

function positionMindspaceEditMenu() {
    const buttonBounds = mindspaceEditToggle.getBoundingClientRect();
    mindspaceEditMenu.style.top = `${buttonBounds.bottom + 8}px`;
    mindspaceEditMenu.style.right = `${window.innerWidth - buttonBounds.right}px`;
}

function setMindspaceEditMode(mode) {
    if (renamingMindspaceId) cancelInlineRename();
    if (!mode && mindspaceName !== null) {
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
    mindspaceEditLabel.hidden = !mode;
    mindspaceEditIcon.className = mode ? "bi bi-x-lg" : "bi bi-pencil-square";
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
}

function getRecentMindspaceNames() {
    const storedNames = localStorage.getItem(recentMindspacesStorageKey);
    if (!storedNames) return [];

    const names = JSON.parse(storedNames);
    if (!Array.isArray(names) || names.some((name) => typeof name !== "string")) {
        throw new Error("Stored recent MindSpaces must be an array of names.");
    }

    return names;
}

function renderRecentMindspaces() {
    const existingNames = new Set(getMindspaces().map((mindspace) => mindspace.name));
    const storedNames = getRecentMindspaceNames();
    const names = storedNames.filter((name) => existingNames.has(name));
    if (names.length !== storedNames.length) {
        localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(names));
    }
    recentMindspaceList.replaceChildren();
    recentMindspaces.hidden = names.length === 0;

    names.forEach((name) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        const documentUrl = new URL(window.location.href);
        documentUrl.searchParams.set("mindspace", name);
        link.href = documentUrl.toString();
        link.textContent = name;
        item.append(link);
        recentMindspaceList.append(item);
    });
}

function rememberOpenedMindspace(name) {
    const names = getRecentMindspaceNames().filter((recentName) => recentName !== name);
    names.unshift(name);
    localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(names.slice(0, 3)));
}

function removeMindspaceNameFromRecentNames(name) {
    const names = getRecentMindspaceNames().filter((recentName) => recentName !== name);
    localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(names));
}

function getDocumentEditorLine(editor) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !selection.isCollapsed ||
        !editor.contains(selection.anchorNode)) return null;

    let element = selection.anchorNode.nodeType === Node.ELEMENT_NODE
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

function convertDocumentEditorLineToList(line) {
    const text = line.textContent;
    if (/[\r\n]/.test(text)) return;

    if (/^\s*(?:-|\d+\.)\s*$/.test(text)) return;

    const bulletMatch = text.match(/^\s*-(?:\s+)?/);
    const orderedMatch = text.match(/^\s*(\d+)\.\s*/);
    const match = bulletMatch || orderedMatch;
    if (!match) return null;

    const list = document.createElement(bulletMatch ? "ul" : "ol");
    if (orderedMatch) list.start = Number.parseInt(orderedMatch[1], 10);

    const item = document.createElement("li");
    const content = text.slice(match[0].length);
    if (content) {
        item.textContent = content;
    } else {
        return null;
    }

    list.append(item);
    line.replaceWith(list);
    placeDocumentEditorCaret(item);
    return item;
}

function handleDocumentEditorKeydown(editor, event, editorState) {
    if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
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

    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    editorState.tabIndentations = [];

    const listItem = getDocumentEditorListItem(editor);
    if (listItem && !listItem.textContent.trim()) {
        const list = listItem.parentElement;
        const items = list && Array.from(list.children);
        if (items && items.every((item) => item.tagName === "LI" && !item.textContent.trim())) {
            event.preventDefault();
            replaceDocumentEditorNodeWithEmptyLine(list);
            return;
        }
    }

    const line = getDocumentEditorLine(editor);
    if (!line || !/^\s*(?:-|\d+\.)\s*$/.test(line.textContent)) return;

    event.preventDefault();
    replaceDocumentEditorNodeWithEmptyLine(line);
}

function handleDocumentEditorInput(editor) {
    const line = getDocumentEditorLine(editor);
    if (line) convertDocumentEditorLineToList(line);
}

function confirmMindspaceDeletion() {
    return new Promise((resolve) => {
        deleteConfirmation.addEventListener("close", () => {
            resolve(deleteConfirmation.returnValue === "yes");
        }, { once: true });
        deleteConfirmation.returnValue = "no";
        deleteConfirmation.showModal();
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });
}

function requestPrivatePassword(message, expectedPassword = null) {
    return new Promise((resolve) => {
        privatePasswordInputs.forEach((input) => {
            input.value = "";
            input.classList.remove("is-invalid");
        });
        privatePasswordMessage.textContent = message;
        privatePasswordError.hidden = true;
        privatePasswordExpected = expectedPassword;
        privatePasswordConfirmButton.hidden = expectedPassword !== null;
        privatePasswordDialog.returnValue = "cancel";

        privatePasswordDialog.addEventListener("close", () => {
            const password = privatePasswordInputs.map((input) => input.value).join("");
            resolve(privatePasswordDialog.returnValue === "confirm" ? password : null);
            privatePasswordForm.reset();
            privatePasswordExpected = null;
            privatePasswordMessage.textContent = "Please enter a password for this MindSpace.";
            privatePasswordError.hidden = true;
            privatePasswordInputs.forEach((input) => input.classList.remove("is-invalid"));
        }, { once: true });

        privatePasswordDialog.showModal();
        privatePasswordInputs[0].focus();
    });
}

async function setMindspacePrivate(mindspace, requirePassword = false) {
    if (mindspace.private) {
        if (requirePassword) {
            const password = await requestPrivatePassword(
                "Please enter the password for this MindSpace.",
                mindspace.privatePassword
            );
            if (password !== mindspace.privatePassword) return false;
        }

        mindspace.private = false;
        delete mindspace.privatePassword;
        return true;
    }

    const password = await requestPrivatePassword("Please enter a password for this MindSpace.");
    if (password === null) return false;

    mindspace.private = true;
    mindspace.privatePassword = password;
    return true;
}

async function verifyMindspacePassword(mindspace) {
    if (!mindspace.private) return true;

    const password = await requestPrivatePassword(
        "Please enter the password for this MindSpace.",
        mindspace.privatePassword
    );
    return password !== null && password === mindspace.privatePassword;
}

privatePasswordForm.addEventListener("submit", (event) => {
    const submitter = event.submitter;
    if (submitter && submitter.value === "cancel") return;

    const password = privatePasswordInputs.map((input) => input.value).join("");
    if (/^\d{4}$/.test(password) && (privatePasswordExpected === null || password === privatePasswordExpected)) {
        if (!submitter) {
            event.preventDefault();
            privatePasswordDialog.close("confirm");
        }
        return;
    }

    event.preventDefault();
    if (/^\d{4}$/.test(password)) privatePasswordError.hidden = false;
    privatePasswordInputs.forEach((input) => {
        input.classList.add("is-invalid");
        window.setTimeout(() => input.classList.remove("is-invalid"), 650);
        if (/^\d{4}$/.test(password)) input.value = "";
    });
    if (/^\d{4}$/.test(password)) privatePasswordInputs[0].focus();
});

privatePasswordInputs.forEach((input, index) => {
    input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(0, 1);
        input.classList.remove("is-invalid");
        privatePasswordError.hidden = true;
        if (input.value && privatePasswordInputs[index + 1]) {
            privatePasswordInputs[index + 1].focus();
        } else if (input.value && index === privatePasswordInputs.length - 1 && privatePasswordExpected !== null) {
            privatePasswordForm.requestSubmit();
        }
    });
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            privatePasswordForm.requestSubmit();
        } else if (event.key === "Backspace" && !input.value && privatePasswordInputs[index - 1]) {
            privatePasswordInputs[index - 1].focus();
        }
    });
});

function showMindspaceDocument(name) {
    const title = document.createElement("h1");
    title.className = "document-title";
    const mindspace = getMindspaces().find((item) => item.name === name);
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
    const editorState = { tabIndentations: [] };
    const initialLine = document.createElement("div");
    initialLine.append(document.createElement("br"));
    editor.append(initialLine);
    editor.addEventListener("input", () => {
        editorState.tabIndentations = [];
        handleDocumentEditorInput(editor);
    });
    editor.addEventListener("keydown", (event) => handleDocumentEditorKeydown(editor, event, editorState));

    main.classList.add("document-view");
    main.replaceChildren(title, editor);
    document.title = `${name} - MindSpace`;
}

function updateOpenedMindspaceTitle(title, mindspace) {
    const name = document.createElement("span");
    name.textContent = mindspace.name;
    title.replaceChildren(name);

    if (mindspace.favorite) {
        const favoriteIcon = document.createElement("i");
        favoriteIcon.className = "bi bi-star-fill mindspace-favorite-icon";
        favoriteIcon.setAttribute("aria-hidden", "true");
        title.prepend(favoriteIcon);
    }
    if (mindspace.private) {
        const privateIcon = document.createElement("i");
        privateIcon.className = "fas fa-eye-slash mindspace-private-icon";
        privateIcon.setAttribute("aria-hidden", "true");
        title.append(privateIcon);
    }
}

const mindspaceName = new URLSearchParams(window.location.search).get("mindspace");
if (mindspaceName !== null) {
    const openedMindspace = getMindspaces().find((item) => item.name === mindspaceName);
    const hasOneTimeUnlock = openedMindspace &&
        sessionStorage.getItem(mindspaceUnlockStorageKey) === openedMindspace.id;
    if (hasOneTimeUnlock) sessionStorage.removeItem(mindspaceUnlockStorageKey);

    if (openedMindspace && openedMindspace.private && !hasOneTimeUnlock) {
        main.replaceChildren();
        mindspaceEditWrapper.hidden = true;
        requestPrivatePassword(
            "Please enter the password for this MindSpace.",
            openedMindspace.privatePassword
        ).then((password) => {
            if (password !== openedMindspace.privatePassword) {
                window.location.replace(new URL("index.html", window.location.href).toString());
                return;
            }

            mindspaceEditWrapper.hidden = false;
            rememberOpenedMindspace(mindspaceName);
            showMindspaceDocument(mindspaceName);
        });
    } else {
        rememberOpenedMindspace(mindspaceName);
        showMindspaceDocument(mindspaceName);
    }
}
renderRecentMindspaces();
if (mindspaceName === null) renderMindspaces();

mindspaceEditToggle.addEventListener("click", () => {
    if (mindspaceEditMode) {
        setMindspaceEditMode(null);
        return;
    }

    const isOpen = mindspaceEditToggle.getAttribute("aria-expanded") === "true";
    if (isOpen) {
        closeMindspaceEditMenu();
    } else {
        positionMindspaceEditMenu();
        mindspaceEditMenu.hidden = false;
        mindspaceEditToggle.setAttribute("aria-expanded", "true");
    }
});

window.addEventListener("resize", () => {
    if (!mindspaceEditMenu.hidden) positionMindspaceEditMenu();
});
window.addEventListener("scroll", () => {
    if (!mindspaceEditMenu.hidden) positionMindspaceEditMenu();
}, true);

mindspaceEditMenu.addEventListener("click", (event) => {
    const modeButton = event.target.closest("[data-edit-mode]");
    if (modeButton) {
        setMindspaceEditMode(modeButton.dataset.editMode);
        if (mindspaceName !== null) handleOpenedMindspaceEdit(modeButton.dataset.editMode);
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
    link.replaceChildren(input);

    input.addEventListener("input", () => {
        input.style.width = `${Math.max(input.placeholder.length, input.value.length) + 1}ch`;
    });
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            const mindspaces = getMindspaces();
            const selectedMindspace = mindspaces.find((item) => item.id === renamingMindspaceId);
            const newName = input.value.trim();
            if (selectedMindspace && newName) selectedMindspace.name = newName;
            if (selectedMindspace) saveMindspaces(mindspaces);

            renamingMindspaceId = null;
            renamingLink = null;
            renderMindspaces();
            setMindspaceEditMode(null);
        } else if (event.key === "Escape") {
            event.preventDefault();
            cancelInlineRename();
        }
    });

    input.focus();
}

function getOpenedMindspace() {
    return getMindspaces().find((mindspace) => mindspace.name === mindspaceName);
}

function replaceMindspaceNameInRecentNames(oldName, newName) {
    const names = getRecentMindspaceNames().map((name) => name === oldName ? newName : name);
    localStorage.setItem(recentMindspacesStorageKey, JSON.stringify(names.slice(0, 3)));
}

async function handleOpenedMindspaceEdit(mode) {
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.name === mindspaceName);
    if (!mindspace) return;

    if ((mode === "delete" || mode === "rename") && !(await verifyMindspacePassword(mindspace))) {
        setMindspaceEditMode(null);
        return;
    }

    if (mode === "favorite") {
        mindspace.favorite = !mindspace.favorite;
        saveMindspaces(mindspaces);
        const title = main.querySelector(".document-title");
        if (title) updateOpenedMindspaceTitle(title, mindspace);
        setMindspaceEditMode(null);
    } else if (mode === "private") {
        if (!(await setMindspacePrivate(mindspace))) {
            setMindspaceEditMode(null);
            return;
        }
        saveMindspaces(mindspaces);
        const title = main.querySelector(".document-title");
        if (title) updateOpenedMindspaceTitle(title, mindspace);
        setMindspaceEditMode(null);
    } else if (mode === "delete") {
        if (!(await confirmMindspaceDeletion())) {
            setMindspaceEditMode(null);
            return;
        }
        mindspaces.splice(mindspaces.indexOf(mindspace), 1);
        saveMindspaces(mindspaces);
        removeMindspaceNameFromRecentNames(mindspace.name);
        window.location.href = "index.html";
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
    title.replaceWith(input);
    input.focus();

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            const newName = input.value.trim();
            if (newName) {
                const oldName = mindspaceName;
                const mindspaces = getMindspaces();
                const selectedMindspace = mindspaces.find((item) => item.id === mindspace.id);
                if (selectedMindspace) {
                    selectedMindspace.name = newName;
                    saveMindspaces(mindspaces);
                    replaceMindspaceNameInRecentNames(oldName, newName);
                    const documentUrl = new URL(window.location.href);
                    documentUrl.searchParams.set("mindspace", newName);
                    window.history.replaceState({}, "", documentUrl);
                    setMindspaceEditMode(null);
                    window.location.reload();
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

main.addEventListener("click", async (event) => {
    const link = event.target.closest(".mindspace");
    if (!link) return;

    const mindspaces = getMindspaces();
    const selectedMindspace = mindspaces.find((mindspace) => mindspace.id === link.dataset.mindspaceId);
    if (!selectedMindspace) return;

    if (!mindspaceEditMode) {
        if (!selectedMindspace.private) return;
        event.preventDefault();
        const password = await requestPrivatePassword(
            "Please enter the password for this MindSpace.",
            selectedMindspace.privatePassword
        );
        if (password === selectedMindspace.privatePassword) {
            sessionStorage.setItem(mindspaceUnlockStorageKey, selectedMindspace.id);
            window.location.href = link.href;
        }
        return;
    }

    event.preventDefault();
    if ((mindspaceEditMode === "rename" || mindspaceEditMode === "delete") &&
        !(await verifyMindspacePassword(selectedMindspace))) return;

    if (mindspaceEditMode === "favorite") {
        selectedMindspace.favorite = !selectedMindspace.favorite;
    } else if (mindspaceEditMode === "private") {
        if (!(await setMindspacePrivate(selectedMindspace, true))) return;
    } else if (mindspaceEditMode === "rename") {
        startInlineRename(link, selectedMindspace);
        return;
    } else if (mindspaceEditMode === "delete") {
        if (!(await confirmMindspaceDeletion())) return;
        mindspaces.splice(mindspaces.indexOf(selectedMindspace), 1);
        removeMindspaceNameFromRecentNames(selectedMindspace.name);
    }

    saveMindspaces(mindspaces);
    renderMindspaces();
    renderRecentMindspaces();
});

addButton.addEventListener("click", () => {
    addControl.classList.add("expanded");
    addButton.hidden = true;
    nameInput.hidden = false;
    updateMindspaceInputWidth();
    nameInput.focus();
});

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

nameInput.addEventListener("input", updateMindspaceInputWidth);

nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        const name = nameInput.value.trim();
        const isRenaming = Boolean(renamingMindspaceId);
        if (!name && !isRenaming) return;

        const mindspaces = getMindspaces();
        if (isRenaming) {
            const selectedMindspace = mindspaces.find((mindspace) => mindspace.id === renamingMindspaceId);
            if (selectedMindspace && name) selectedMindspace.name = name;
        } else {
            mindspaces.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name,
                favorite: false,
                private: false
            });
        }
        saveMindspaces(mindspaces);
        renderMindspaces();
        resetMindspaceInput();
        if (isRenaming) setMindspaceEditMode(null);
    } else if (event.key === "Escape") {
        event.stopPropagation();
        resetMindspaceInput();
        if (mindspaceEditMode) setMindspaceEditMode(null);
    }
});

document.body.classList.toggle("dark-mode", isDarkModeOnLoad);
themeIcon.className = isDarkModeOnLoad ? "bi bi-moon-stars" : "bi bi-sun";
themeToggle.setAttribute("aria-label", isDarkModeOnLoad ? "White mode aktivieren" : "Dark mode aktivieren");
themeToggle.setAttribute("aria-pressed", String(isDarkModeOnLoad));

themeToggle.addEventListener("click", () => {
    const isDarkMode = document.body.classList.toggle("dark-mode");
    localStorage.setItem("theme", isDarkMode ? "dark" : "light");
    themeIcon.className = isDarkMode ? "bi bi-moon-stars" : "bi bi-sun";
    themeToggle.setAttribute("aria-label", isDarkMode ? "White mode aktivieren" : "Dark mode aktivieren");
    themeToggle.setAttribute("aria-pressed", String(isDarkMode));
});

const menuToggle = document.getElementById("menu-toggle");
const mainNav = document.getElementById("main-nav");

menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Navigation öffnen" : "Navigation schließen");
    mainNav.hidden = isOpen;
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".menu-wrapper")) {
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Navigation öffnen");
        mainNav.hidden = true;
    }
    if (!event.target.closest(".mindspace-edit-wrapper")) closeMindspaceEditMenu();
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && deleteConfirmation.open) {
        event.preventDefault();
        return;
    }

    if (event.key === "Tab") {
        const editor = main.querySelector(".document-editor");
        const isDocumentEditorTarget = event.target instanceof Node &&
            editor && editor.contains(event.target);
        if (!isDocumentEditorTarget) {
            event.preventDefault();
            return;
        }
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
        if (mindspaceEditMode) setMindspaceEditMode(null);
        const wasNavOpen = !mainNav.hidden;
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Navigation öffnen");
        mainNav.hidden = true;
        if (wasNavOpen) menuToggle.focus();
        closeMindspaceEditMenu();
        if (mindspaceName === null && document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
        }
    }
});