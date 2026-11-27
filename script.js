const themeToggle = document.getElementById("theme-toggle");
const themeIcon = themeToggle.querySelector("i");
const isDarkModeOnLoad = localStorage.getItem("theme") === "dark";
const addControl = document.querySelector(".add-control");
const addButton = document.getElementById("add-button");
const nameInput = document.getElementById("name-input");
const main = document.querySelector("main");
const recentMindspaces = document.getElementById("recent-mindspaces");
const recentMindspaceList = recentMindspaces.querySelector("ul");
const recentMindspacesStorageKey = "recentMindspaces";
const mindspacesStorageKey = "mindspaces";
const mindspaceEditToggle = document.getElementById("mindspace-edit-toggle");
const mindspaceEditLabel = document.getElementById("mindspace-edit-label");
const mindspaceEditIcon = document.getElementById("mindspace-edit-icon");
const mindspaceEditMenu = document.getElementById("mindspace-edit-menu");
const mindspaceEditStatus = document.getElementById("mindspace-edit-status");
const mindspaceEditWrapper = document.querySelector(".mindspace-edit-wrapper");
let mindspaceEditMode = null;
let renamingMindspaceId = null;
let renamingLink = null;

function getMindspaces() {
    const storedMindspaces = localStorage.getItem(mindspacesStorageKey);
    if (!storedMindspaces) return [];

    const mindspaces = JSON.parse(storedMindspaces);
    if (!Array.isArray(mindspaces) || mindspaces.some((mindspace) =>
        !mindspace || typeof mindspace.id !== "string" ||
        typeof mindspace.name !== "string" || typeof mindspace.favorite !== "boolean"
    )) {
        throw new Error("Stored MindSpaces must be an array of valid MindSpaces.");
    }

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
    link.setAttribute("aria-label", mindspace.favorite
        ? `${mindspace.name}, favorisiert`
        : mindspace.name);
    if (mindspace.favorite) {
        link.classList.add("favorite");
        const favoriteIcon = document.createElement("i");
        favoriteIcon.className = "bi bi-star-fill mindspace-favorite-icon";
        favoriteIcon.setAttribute("aria-hidden", "true");
        link.append(favoriteIcon);
    }
    link.append(name);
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
    const names = getRecentMindspaceNames();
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

function showMindspaceDocument(name) {
    const title = document.createElement("h1");
    title.className = "document-title";
    const mindspace = getMindspaces().find((item) => item.name === name);
    if (mindspace) {
        updateOpenedMindspaceTitle(title, mindspace);
    } else {
        title.textContent = name;
    }

    const editor = document.createElement("textarea");
    editor.className = "document-editor";
    editor.setAttribute("aria-label", `Textdokument für ${name}`);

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
}

const mindspaceName = new URLSearchParams(window.location.search).get("mindspace");
if (mindspaceName !== null) {
    rememberOpenedMindspace(mindspaceName);
    showMindspaceDocument(mindspaceName);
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

function handleOpenedMindspaceEdit(mode) {
    const mindspaces = getMindspaces();
    const mindspace = mindspaces.find((item) => item.name === mindspaceName);
    if (!mindspace) return;

    if (mode === "favorite") {
        mindspace.favorite = !mindspace.favorite;
        saveMindspaces(mindspaces);
        const title = main.querySelector(".document-title");
        if (title) updateOpenedMindspaceTitle(title, mindspace);
        setMindspaceEditMode(null);
    } else if (mode === "delete") {
        if (!window.confirm(`MindSpace "${mindspace.name}" wirklich löschen?`)) {
            setMindspaceEditMode(null);
            return;
        }
        mindspaces.splice(mindspaces.indexOf(mindspace), 1);
        saveMindspaces(mindspaces);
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

main.addEventListener("click", (event) => {
    if (!mindspaceEditMode) return;
    const link = event.target.closest(".mindspace");
    if (!link) return;

    event.preventDefault();
    const mindspaces = getMindspaces();
    const selectedMindspace = mindspaces.find((mindspace) => mindspace.id === link.dataset.mindspaceId);
    if (!selectedMindspace) return;

    if (mindspaceEditMode === "favorite") {
        selectedMindspace.favorite = !selectedMindspace.favorite;
    } else if (mindspaceEditMode === "rename") {
        startInlineRename(link, selectedMindspace);
        return;
    } else if (mindspaceEditMode === "delete") {
        if (!window.confirm(`MindSpace "${selectedMindspace.name}" wirklich löschen?`)) return;
        mindspaces.splice(mindspaces.indexOf(selectedMindspace), 1);
    }

    saveMindspaces(mindspaces);
    renderMindspaces();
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
                favorite: false
            });
        }
        saveMindspaces(mindspaces);
        renderMindspaces();
        resetMindspaceInput();
        if (isRenaming) setMindspaceEditMode(null);
    } else if (event.key === "Escape") {
        event.stopPropagation();
        resetMindspaceInput();
        addButton.focus();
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
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Navigation öffnen");
        mainNav.hidden = true;
        menuToggle.focus();
        closeMindspaceEditMenu();
    }
});