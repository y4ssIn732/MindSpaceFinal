import assert from "node:assert/strict";
import { test } from "node:test";
import {
    createEmailCode,
    createEmailCodeDigest,
    createEmailCodeDocumentId,
    createEmailCodeMessage,
    emailCodeAttemptLimit,
    emailCodeLifetimeMs,
    emailCodeMatches,
    isEmailCode
} from "./email-otp.js";

const secret = "test-only-hmac-key-with-at-least-32-bytes";

test("generates six-digit codes including leading zeroes", () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const code = createEmailCode();
        assert.match(code, /^\d{6}$/);
        assert.equal(isEmailCode(code), true);
    }
    assert.equal(isEmailCode("12345"), false);
    assert.equal(isEmailCode("1234567"), false);
    assert.equal(isEmailCode("12a456"), false);
});

test("stores a keyed digest and compares codes without storing the code", () => {
    const digest = createEmailCodeDigest("user@example.com", "031204", "random-salt", secret);
    assert.notEqual(digest, "031204");
    assert.equal(emailCodeMatches("user@example.com", "031204", "random-salt", digest, secret), true);
    assert.equal(emailCodeMatches("user@example.com", "031205", "random-salt", digest, secret), false);
    assert.equal(emailCodeMatches("other@example.com", "031204", "random-salt", digest, secret), false);
    assert.equal(emailCodeMatches("user@example.com", "031204", "other-salt", digest, secret), false);
});

test("uses a keyed identifier and expires codes after ten minutes with five attempts", () => {
    assert.notEqual(
        createEmailCodeDocumentId("user@example.com", secret),
        createEmailCodeDocumentId("other@example.com", secret)
    );
    assert.equal(emailCodeLifetimeMs, 10 * 60 * 1000);
    assert.equal(emailCodeAttemptLimit, 5);
});

test("email message includes a code but no sign-in link", () => {
    const message = createEmailCodeMessage("031204");
    assert.match(message.text, /031204/);
    assert.doesNotMatch(message.text, /https?:\/\//i);
    assert.doesNotMatch(message.text, /<a\b/i);
});
