const encoder = new TextEncoder();
const privateVaultStorageKey = "mindspacePrivateVault";
const vaultKeyLength = 32;
const prfOutputLength = 32;

function bytesToBase64Url(bytes) {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
        throw new Error("The stored private vault data is invalid.");
    }
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function isEncodedBytes(value, length) {
    try {
        return base64UrlToBytes(value).length === length;
    } catch {
        return false;
    }
}

function isEncodedBytesLongerThan(value, length) {
    try {
        return base64UrlToBytes(value).length > length;
    } catch {
        return false;
    }
}

function isWrappedKey(value) {
    return Boolean(value &&
        typeof value === "object" &&
        isEncodedBytes(value.iv, 12) &&
        isEncodedBytes(value.ciphertext, vaultKeyLength + 16));
}

export function isValidPrivateMindspaceEnvelope(envelope) {
    return Boolean(envelope &&
        typeof envelope === "object" &&
        !Array.isArray(envelope) &&
        Object.keys(envelope).sort().join(",") === "ciphertext,iv,version" &&
        envelope.version === 1 &&
        isEncodedBytes(envelope.iv, 12) &&
        isEncodedBytesLongerThan(envelope.ciphertext, 16));
}

function copyPrivateMindspacePayload(mindspace) {
    const allowedFields = ["id", "name", "favorite", "private", "favoriteIcon", "content"];
    if (!mindspace ||
        typeof mindspace !== "object" ||
        Array.isArray(mindspace) ||
        Object.keys(mindspace).some((field) => !allowedFields.includes(field)) ||
        typeof mindspace.id !== "string" ||
        mindspace.id.length === 0 ||
        mindspace.id.includes("/") ||
        typeof mindspace.name !== "string" ||
        typeof mindspace.favorite !== "boolean" ||
        mindspace.private !== true ||
        typeof mindspace.content !== "string" ||
        (mindspace.favoriteIcon !== undefined &&
            !["star", "heart", "lightning", "sun", "moon-stars", "flower1", "bookmark", "gem"]
                .includes(mindspace.favoriteIcon))) {
        throw new TypeError("The private MindSpace payload is invalid.");
    }

    return {
        id: mindspace.id,
        name: mindspace.name,
        favorite: mindspace.favorite,
        private: true,
        ...(mindspace.favoriteIcon === undefined ? {} : { favoriteIcon: mindspace.favoriteIcon }),
        content: mindspace.content
    };
}

export function isValidPrivateVault(vault) {
    return Boolean(vault &&
        typeof vault === "object" &&
        vault.version === 1 &&
        typeof vault.accountUid === "string" &&
        vault.accountUid.length > 0 &&
        isEncodedBytes(vault.prfSalt, 32) &&
        Array.isArray(vault.passkeyWrappers) &&
        vault.passkeyWrappers.every((wrapper) =>
            wrapper &&
            typeof wrapper.credentialId === "string" &&
            wrapper.credentialId.length > 0 &&
            isWrappedKey(wrapper)
        ) &&
        vault.recoveryWrapper &&
        vault.recoveryWrapper.version === 1 &&
        isEncodedBytes(vault.recoveryWrapper.salt, 32) &&
        isWrappedKey(vault.recoveryWrapper)
    );
}

export function isValidPrivateVaultRecoveryRecord(record) {
    const wrapper = record?.recoveryWrapper;
    return Boolean(record &&
        typeof record === "object" &&
        !Array.isArray(record) &&
        Object.keys(record).sort().join(",") === "prfSalt,recoveryWrapper,revision,version" &&
        record.version === 1 &&
        typeof record.revision === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(record.revision) &&
        isEncodedBytes(record.prfSalt, 32) &&
        wrapper &&
        typeof wrapper === "object" &&
        !Array.isArray(wrapper) &&
        Object.keys(wrapper).sort().join(",") === "ciphertext,iv,salt,version" &&
        wrapper.version === 1 &&
        isEncodedBytes(wrapper.salt, 32) &&
        isWrappedKey(wrapper));
}

export function copyPrivateVaultRecoveryData(vault) {
    if (!isValidPrivateVault(vault)) {
        throw new TypeError("The private vault recovery data is invalid.");
    }
    return {
        version: 1,
        prfSalt: vault.prfSalt,
        recoveryWrapper: {
            version: 1,
            salt: vault.recoveryWrapper.salt,
            iv: vault.recoveryWrapper.iv,
            ciphertext: vault.recoveryWrapper.ciphertext
        }
    };
}

export function createPrivateVaultFromRecoveryRecord(record, accountUid) {
    if (!isValidPrivateVaultRecoveryRecord(record) ||
        typeof accountUid !== "string" ||
        accountUid.length === 0) {
        throw new TypeError("The private vault recovery record is invalid.");
    }
    return {
        version: 1,
        accountUid,
        prfSalt: record.prfSalt,
        passkeyWrappers: [],
        recoveryWrapper: {
            version: 1,
            salt: record.recoveryWrapper.salt,
            iv: record.recoveryWrapper.iv,
            ciphertext: record.recoveryWrapper.ciphertext
        }
    };
}

export function createPrivateVaultRepository(storage) {
    return {
        get() {
            const serialized = storage.getItem(privateVaultStorageKey);
            if (serialized === null) return null;

            let vault;
            try {
                vault = JSON.parse(serialized);
            } catch (error) {
                throw new Error("The saved private vault data could not be read.", { cause: error });
            }
            if (!isValidPrivateVault(vault)) {
                throw new Error("The saved private vault data has an invalid format.");
            }
            return vault;
        },
        save(vault) {
            if (!isValidPrivateVault(vault)) {
                throw new Error("The private vault data is invalid and cannot be saved.");
            }
            storage.setItem(privateVaultStorageKey, JSON.stringify(vault));
        },
        clear() {
            storage.removeItem(privateVaultStorageKey);
        }
    };
}

export function createPrfSalt() {
    return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function createRecoveryKey() {
    return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function createVaultKey() {
    const rawKey = crypto.getRandomValues(new Uint8Array(vaultKeyLength));
    try {
        return await crypto.subtle.importKey(
            "raw",
            rawKey,
            { name: "AES-GCM" },
            true,
            ["encrypt", "decrypt"]
        );
    } finally {
        rawKey.fill(0);
    }
}

async function deriveWrappingKey(material, salt, info) {
    const hkdfKey = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt, info: encoder.encode(info) },
        hkdfKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

async function wrapVaultKey(key, wrappingKey, additionalData) {
    const rawKey = await crypto.subtle.exportKey("raw", key);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData },
        wrappingKey,
        rawKey
    );
    return {
        iv: bytesToBase64Url(iv),
        ciphertext: bytesToBase64Url(new Uint8Array(ciphertext))
    };
}

async function unwrapVaultKey(wrapper, wrappingKey, additionalData) {
    const rawKey = await crypto.subtle.decrypt(
        {
            name: "AES-GCM",
            iv: base64UrlToBytes(wrapper.iv),
            additionalData
        },
        wrappingKey,
        base64UrlToBytes(wrapper.ciphertext)
    );
    if (rawKey.byteLength !== vaultKeyLength) {
        throw new Error("The recovered private vault key has an invalid length.");
    }
    return crypto.subtle.importKey(
        "raw",
        rawKey,
        { name: "AES-GCM" },
        true,
        ["encrypt", "decrypt"]
    );
}

export async function wrapVaultKeyWithPasskey(key, prfOutput, credentialId, prfSalt) {
    if (!(prfOutput instanceof Uint8Array) || prfOutput.length !== prfOutputLength) {
        throw new Error("This passkey did not provide the required private-vault protection.");
    }
    if (typeof credentialId !== "string" || !credentialId) {
        throw new Error("The passkey credential identifier is missing.");
    }
    const salt = base64UrlToBytes(prfSalt);
    const wrappingKey = await deriveWrappingKey(
        prfOutput,
        salt,
        `mindspace:vault-passkey:v1:${credentialId}`
    );
    return {
        credentialId,
        ...(await wrapVaultKey(
            key,
            wrappingKey,
            encoder.encode(`mindspace:vault-passkey-wrapper:v1:${credentialId}`)
        ))
    };
}

export async function unwrapVaultKeyWithPasskey(wrapper, prfOutput, prfSalt) {
    if (!(prfOutput instanceof Uint8Array) || prfOutput.length !== prfOutputLength) {
        throw new Error("This passkey did not provide the required private-vault protection.");
    }
    const salt = base64UrlToBytes(prfSalt);
    const wrappingKey = await deriveWrappingKey(
        prfOutput,
        salt,
        `mindspace:vault-passkey:v1:${wrapper.credentialId}`
    );
    return unwrapVaultKey(
        wrapper,
        wrappingKey,
        encoder.encode(`mindspace:vault-passkey-wrapper:v1:${wrapper.credentialId}`)
    );
}

export async function wrapVaultKeyWithRecoveryKey(key, recoveryKey) {
    const recoveryBytes = base64UrlToBytes(recoveryKey);
    if (recoveryBytes.length !== vaultKeyLength) {
        throw new Error("The recovery key is invalid.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const wrappingKey = await deriveWrappingKey(
        recoveryBytes,
        salt,
        "mindspace:vault-recovery:v1"
    );
    return {
        version: 1,
        salt: bytesToBase64Url(salt),
        ...(await wrapVaultKey(
            key,
            wrappingKey,
            encoder.encode("mindspace:vault-recovery-wrapper:v1")
        ))
    };
}

export async function unwrapVaultKeyWithRecoveryKey(wrapper, recoveryKey) {
    const recoveryBytes = base64UrlToBytes(recoveryKey);
    if (recoveryBytes.length !== vaultKeyLength) {
        throw new Error("The recovery key is invalid.");
    }
    const wrappingKey = await deriveWrappingKey(
        recoveryBytes,
        base64UrlToBytes(wrapper.salt),
        "mindspace:vault-recovery:v1"
    );
    return unwrapVaultKey(
        wrapper,
        wrappingKey,
        encoder.encode("mindspace:vault-recovery-wrapper:v1")
    );
}

export async function encryptVaultContent(content, key, mindspaceId) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = encoder.encode(`mindspace:private-content:v3:${mindspaceId}`);
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData },
        key,
        encoder.encode(content)
    );
    return {
        version: 3,
        iv: bytesToBase64Url(iv),
        ciphertext: bytesToBase64Url(new Uint8Array(ciphertext))
    };
}

export async function decryptVaultContent(encryptedContent, key, mindspaceId) {
    const additionalData = encoder.encode(`mindspace:private-content:v3:${mindspaceId}`);
    const plaintext = await crypto.subtle.decrypt(
        {
            name: "AES-GCM",
            iv: base64UrlToBytes(encryptedContent.iv),
            additionalData
        },
        key,
        base64UrlToBytes(encryptedContent.ciphertext)
    );
    return new TextDecoder().decode(plaintext);
}

export async function encryptPrivateMindspaceEnvelope(mindspace, key) {
    const payload = copyPrivateMindspacePayload(mindspace);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = encoder.encode(`mindspace:private-sync:v1:${payload.id}`);
    const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData },
        key,
        encoder.encode(JSON.stringify(payload))
    );
    return {
        version: 1,
        iv: bytesToBase64Url(iv),
        ciphertext: bytesToBase64Url(new Uint8Array(ciphertext))
    };
}

export async function decryptPrivateMindspaceEnvelope(envelope, key, mindspaceId) {
    if (!isValidPrivateMindspaceEnvelope(envelope) ||
        typeof mindspaceId !== "string" ||
        mindspaceId.length === 0 ||
        mindspaceId.includes("/")) {
        throw new TypeError("The private MindSpace envelope is invalid.");
    }
    const plaintext = await crypto.subtle.decrypt(
        {
            name: "AES-GCM",
            iv: base64UrlToBytes(envelope.iv),
            additionalData: encoder.encode(`mindspace:private-sync:v1:${mindspaceId}`)
        },
        key,
        base64UrlToBytes(envelope.ciphertext)
    );
    let payload;
    try {
        payload = JSON.parse(new TextDecoder().decode(plaintext));
    } catch (error) {
        throw new Error("The encrypted private MindSpace payload could not be read.", { cause: error });
    }
    const mindspace = copyPrivateMindspacePayload(payload);
    if (mindspace.id !== mindspaceId) {
        throw new TypeError("The encrypted private MindSpace ID does not match its document.");
    }
    return mindspace;
}
