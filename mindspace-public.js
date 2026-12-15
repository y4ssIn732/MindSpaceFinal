const favoriteIconIds = new Set([
    "star",
    "heart",
    "lightning",
    "sun",
    "moon-stars",
    "flower1",
    "bookmark",
    "gem"
]);
const supportedFields = new Set([
    "id",
    "name",
    "favorite",
    "private",
    "favoriteIcon",
    "content"
]);

export function copyPublicMindspace(mindspace) {
    if (!mindspace || typeof mindspace !== "object" || Array.isArray(mindspace)) {
        throw new TypeError("A MindSpace must be an object.");
    }

    if (Object.keys(mindspace).some((field) => !supportedFields.has(field))) {
        throw new TypeError("A MindSpace contains fields that cannot be synchronized.");
    }

    if (typeof mindspace.id !== "string" || mindspace.id.length === 0 || mindspace.id.includes("/")) {
        throw new TypeError("A MindSpace must have a non-empty ID without slashes.");
    }
    if (typeof mindspace.name !== "string" || typeof mindspace.favorite !== "boolean") {
        throw new TypeError("A MindSpace must have a string name and boolean favorite flag.");
    }
    if (mindspace.private !== false) {
        throw new TypeError("Only public MindSpaces can be synchronized.");
    }

    const copiedMindspace = {
        id: mindspace.id,
        name: mindspace.name,
        favorite: mindspace.favorite,
        private: false
    };

    if (Object.prototype.hasOwnProperty.call(mindspace, "favoriteIcon")) {
        if (!favoriteIconIds.has(mindspace.favoriteIcon)) {
            throw new TypeError("A MindSpace has an unsupported favorite icon.");
        }
        copiedMindspace.favoriteIcon = mindspace.favoriteIcon;
    }

    if (Object.prototype.hasOwnProperty.call(mindspace, "content")) {
        if (typeof mindspace.content !== "string") {
            throw new TypeError("MindSpace content must be a string.");
        }
        copiedMindspace.content = mindspace.content;
    }

    return copiedMindspace;
}
