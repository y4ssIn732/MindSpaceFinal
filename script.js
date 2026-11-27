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
const mindspaceEditMenu = document.getElementById("mindspace-edit-menu");
const mindspaceEditStatus = document.getElementById("mindspace-edit-status");
const endMindspaceEdit = document.getElementById("end-mindspace-edit");
const mindspaceEditWrapper = document.querySelector(".mindspace-edit-wrapper");
let mindspaceEditMode = null;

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
    link.append(name);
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
    mindspaceEditMode = mode;
    const modeNames = {
        favorite: "Favourisieren",
        rename: "Umbenennen",
        delete: "Löschen"
    };
    mindspaceEditStatus.textContent = mode ? `${modeNames[mode]}: MindSpace auswählen.` : "";
    endMindspaceEdit.hidden = !mode;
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
    title.textContent = name;

    const editor = document.createElement("textarea");
    editor.className = "document-editor";
    editor.setAttribute("aria-label", `Textdokument für ${name}`);

    main.classList.add("document-view");
    main.replaceChildren(title, editor);
    mindspaceEditWrapper.hidden = true;
    document.title = `${name} - MindSpace`;
}

const mindspaceName = new URLSearchParams(window.location.search).get("mindspace");
if (mindspaceName !== null) {
    rememberOpenedMindspace(mindspaceName);
    showMindspaceDocument(mindspaceName);
}
renderRecentMindspaces();
if (mindspaceName === null) renderMindspaces();

mindspaceEditToggle.addEventListener("click", () => {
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
    }
});

endMindspaceEdit.addEventListener("click", () => setMindspaceEditMode(null));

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
        const newName = window.prompt("Neuer Name für den MindSpace:", selectedMindspace.name);
        if (newName === null || !newName.trim()) return;
        selectedMindspace.name = newName.trim();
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
}

nameInput.addEventListener("input", updateMindspaceInputWidth);

nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        const name = nameInput.value.trim();
        if (!name) return;

        const mindspaces = getMindspaces();
        mindspaces.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name,
            favorite: false
        });
        saveMindspaces(mindspaces);
        renderMindspaces();
        resetMindspaceInput();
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
    if (event.key === "Escape") {
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Navigation öffnen");
        mainNav.hidden = true;
        menuToggle.focus();
        closeMindspaceEditMenu();
    }
});