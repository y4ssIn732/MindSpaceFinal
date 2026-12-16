import assert from "node:assert/strict";
import test from "node:test";
import {
    createPrfSalt,
    createPrivateVaultFromRecoveryRecord,
    createPrivateVaultRepository,
    createRecoveryKey,
    createVaultKey,
    decryptVaultContent,
    decryptPrivateMindspaceEnvelope,
    encryptPrivateMindspaceEnvelope,
    encryptVaultContent,
    isValidPrivateMindspaceEnvelope,
    unwrapVaultKeyWithPasskey,
    unwrapVaultKeyWithRecoveryKey,
    wrapVaultKeyWithPasskey,
    wrapVaultKeyWithRecoveryKey
} from "./private-vault.js";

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

test("private sync envelopes encrypt all MindSpace fields and bind ciphertext to its ID", async () => {
    const key = await createVaultKey();
    const mindspace = {
        id: "private-space",
        name: "Sensitive name",
        favorite: true,
        private: true,
        favoriteIcon: "heart",
        content: "<p>Sensitive body</p>"
    };
    const envelope = await encryptPrivateMindspaceEnvelope(mindspace, key);

    assert.equal(isValidPrivateMindspaceEnvelope(envelope), true);
    assert.equal(JSON.stringify(envelope).includes(mindspace.name), false);
    assert.equal(JSON.stringify(envelope).includes(mindspace.content), false);
    assert.deepEqual(await decryptPrivateMindspaceEnvelope(envelope, key, mindspace.id), mindspace);
    await assert.rejects(() =>
        decryptPrivateMindspaceEnvelope(envelope, key, "another-space")
    );
    await assert.rejects(
        () => encryptPrivateMindspaceEnvelope({ ...mindspace, plaintextMetadata: "must not sync" }, key),
        TypeError
    );
});

test("recovery wrapper rejects a different recovery key", async () => {
    const key = await createVaultKey();
    const recoveryWrapper = await wrapVaultKeyWithRecoveryKey(key, createRecoveryKey());

    await assert.rejects(() =>
        unwrapVaultKeyWithRecoveryKey(recoveryWrapper, createRecoveryKey())
    );
});

test("recovery record restores a vault without sharing a device passkey wrapper", async () => {
    const key = await createVaultKey();
    const recoveryKey = createRecoveryKey();
    const localVault = {
        version: 1,
        accountUid: "account-1",
        prfSalt: createPrfSalt(),
        passkeyWrappers: [],
        recoveryWrapper: await wrapVaultKeyWithRecoveryKey(key, recoveryKey)
    };
    const recoveryRecord = {
        version: 1,
        revision: "00000000-0000-4000-8000-000000000001",
        prfSalt: localVault.prfSalt,
        recoveryWrapper: localVault.recoveryWrapper
    };
    const restoredVault = createPrivateVaultFromRecoveryRecord(recoveryRecord, "account-1");
    const restoredKey = await unwrapVaultKeyWithRecoveryKey(restoredVault.recoveryWrapper, recoveryKey);
    const encryptedContent = await encryptVaultContent("recovered private content", key, "space-1");

    assert.deepEqual(restoredVault.passkeyWrappers, []);
    assert.equal(
        await decryptVaultContent(encryptedContent, restoredKey, "space-1"),
        "recovered private content"
    );
    assert.equal(JSON.stringify(recoveryRecord).includes(recoveryKey), false);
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
