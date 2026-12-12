import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

export const emailCodeLifetimeMs = 10 * 60 * 1000;
export const emailCodeAttemptLimit = 5;

export function createEmailCode() {
    return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function isEmailCode(value) {
    return typeof value === "string" && /^\d{6}$/.test(value);
}

function createEmailOtpHmac(secret, value) {
    if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) {
        throw new Error("The email-code HMAC secret must contain at least 32 bytes.");
    }
    return createHmac("sha256", secret).update(value).digest();
}

export function createEmailCodeDocumentId(email, secret) {
    return createEmailOtpHmac(secret, `mindspace:email-code:lookup:v1:${email}`).toString("hex");
}

export function createEmailCodeDigest(email, code, salt, secret) {
    return createEmailOtpHmac(
        secret,
        `mindspace:email-code:digest:v1:${email}:${salt}:${code}`
    ).toString("hex");
}

export function emailCodeMatches(email, code, salt, digest, secret) {
    if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) return false;
    const expected = Buffer.from(digest, "hex");
    const actual = Buffer.from(createEmailCodeDigest(email, code, salt, secret), "hex");
    return timingSafeEqual(expected, actual);
}

export function createEmailCodeMessage(code) {
    if (!isEmailCode(code)) throw new Error("A six-digit email code is required.");
    return {
        subject: "Your MindSpace verification code",
        text: `Your MindSpace verification code is ${code}.\n\nIt expires in 10 minutes. Requesting another code invalidates this one. If you did not request this code, you can ignore this email.`
    };
}
