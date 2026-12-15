export function createAccountLocalStorage(storage, uid) {
    if (typeof uid !== "string" || uid.length === 0) {
        throw new TypeError("An account ID is required for local storage.");
    }

    const prefix = `mindspace-account:${encodeURIComponent(uid)}:`;
    return {
        getItem: (key) => storage.getItem(prefix + key),
        setItem: (key, value) => storage.setItem(prefix + key, value),
        removeItem: (key) => storage.removeItem(prefix + key),
        storageKey: (key) => prefix + key
    };
}
