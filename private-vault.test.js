import assert from "node:assert/strict";
import test from "node:test";
import {
    createPrfSalt,
    createPrivateVaultRepository,
    createRecoveryKey,
    createVaultKey,
    decryptLegacyMindspaceContent,
    decryptVaultContent,
    deriveLegacyMindspaceKey,
    encryptVaultContent,
    unwrapVaultKeyWithPasskey,
    unwrapVaultKeyWithRecoveryKey,
    wrapVaultKeyWithPasskey,
    wrapVaultKeyWithRecoveryKey
} from "./private-vault.js";

function bytesToBase64(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

test("legacy PIN content can migrate to vault encryption without retaining the PIN", async () => {
    const pin = "4821";
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const legacyKey = await deriveLegacyMindspaceKey(pin, salt);
    const legacyCiphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        legacyKey,
        new TextEncoder().encode("<p>legacy private text</p>")
    );
    const legacyContent = {
        version: 2,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(legacyCiphertext)),
        preview: "<p>encrypted preview</p>"
    };

    assert.equal(await decryptLegacyMindspaceContent(legacyContent, "0000"), null);
    const migratedPlaintext = await decryptLegacyMindspaceContent(legacyContent, pin);
    const vaultKey = await createVaultKey();
    const migratedContent = await encryptVaultContent(
        migratedPlaintext.content,
        vaultKey,
        "space-legacy"
    );

    assert.equal(
        await decryptVaultContent(migratedContent, vaultKey, "space-legacy"),
        "<p>legacy private text</p>"
    );
    assert.equal(migratedContent.version, 3);
    assert.equal(Object.prototype.hasOwnProperty.call(migratedContent, "salt"), false);
});

test("passkey and recovery wrappers protect the same in-memory vault key", async () => {
    const key = await createVaultKey();
    const prfSalt = createPrfSalt();
    const prfOutput = crypto.getRandomValues(new Uint8Array(32));
    const credentialId = "registered-credential";
    const recoveryKey = createRecoveryKey();
    const passkeyWrapper = await wrapVaultKeyWithPasskey(key, prfOutput, credentialId, prfSalt);
    const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, recoveryKey);

    const passkeyKey = await unwrapVaultKeyWithPasskey(passkeyWrapper, prfOutput, prfSalt);
    const recoveryVaultKey = await unwrapVaultKeyWithRecoveryKey(recoveryWrapper, recoveryKey);

    assert.equal(
        await decryptVaultContent(
            await encryptVaultContent("private text", key, "space-1"),
            passkeyKey,
            "space-1"
        ),
        "private text"
    );
    assert.equal(
        await decryptVaultContent(
            await encryptVaultContent("private text", key, "space-1"),
            recoveryVaultKey,
            "space-1"
        ),
        "private text"
    );
});

test("vault wrappers reject incorrect credential material and bind content to its ID", async () => {
    const key = await createVaultKey();
    const prfSalt = createPrfSalt();
    const prfOutput = crypto.getRandomValues(new Uint8Array(32));
    const wrapper = await wrapVaultKeyWithPasskey(key, prfOutput, "credential-1", prfSalt);
    const encryptedContent = await encryptVaultContent("private text", key, "space-1");

    await assert.rejects(() =>
        unwrapVaultKeyWithPasskey(wrapper, crypto.getRandomValues(new Uint8Array(32)), prfSalt)
    );
    await assert.rejects(() =>
        unwrapVaultKeyWithPasskey(wrapper, prfOutput, createPrfSalt())
    );
    await assert.rejects(() =>
        decryptVaultContent(encryptedContent, key, "space-2")
    );
});

test("recovery wrapper rejects a different recovery key", async () => {
    const key = await createVaultKey();
    const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, createRecoveryKey());

    await assert.rejects(() =>
        unwrapVaultKeyWithRecoveryKey(recoveryWrapper, createRecoveryKey())
    );
});

test("private-vault repository validates and persists wrapper metadata", () => {
    const values = new Map();
    const storage = {
        getItem: (key) => values.get(key) || null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key)
    };
    const repository = createPrivateVaultRepository(storage);
    const vault = {
        version: 1,
        accountUid: "account-1",
        prfSalt: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        passkeyWrappers: [],
        recoveryWrapper: {
            version: 1,
            salt: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            iv: "AAAAAAAAAAAAAAAA",
            ciphertext: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        }
    };

    repository.save(vault);
    assert.deepEqual(repository.get(), vault);
    repository.clear();
    assert.equal(repository.get(), null);
});
