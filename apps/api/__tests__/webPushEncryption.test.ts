import {
    createDecipheriv,
    createECDH,
    hkdfSync,
    randomBytes,
} from "node:crypto";
import { describe, expect, it } from "vitest";
import { encryptPushPayload } from "@/(shared)/lib/web-push/web-push-crypto";

/** The example of RFC 8291, appendix A. */
const RFC = {
    plaintext: "When I grow up, I want to be a watermelon",
    senderPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    receiverPublic:
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    auth: "BTBZMqHH6r4Tts7J_aSIgg",
    salt: "DGv6ra1nlYgDCS1FRnbzlw",
    body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

const HEADER_BYTES = 21;
const AUTH_BYTES = 16;
const LAST_RECORD_DELIMITER = 2;
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const CONTENT_KEY_BYTES = 16;
const SALT_BYTES = 16;
const PUBLIC_KEY_BYTES = 65;
const AUTH_TAG_BYTES = 16;

const hkdf = (
    secret: Buffer,
    salt: Buffer,
    info: string | Buffer,
    length: number
) =>
    Buffer.from(
        hkdfSync(
            "sha256",
            secret,
            salt,
            typeof info === "string" ? Buffer.from(info) : info,
            length
        )
    );

describe("encryptPushPayload", () => {
    it("reproduces the body of the RFC 8291 example byte for byte", () => {
        const body = encryptPushPayload(
            Buffer.from(RFC.plaintext),
            { p256dh: RFC.receiverPublic, auth: RFC.auth },
            {
                senderPrivateKey: Buffer.from(RFC.senderPrivate, "base64url"),
                salt: Buffer.from(RFC.salt, "base64url"),
            }
        );

        expect(body.toString("base64url")).toBe(RFC.body);
    });

    it("can be read back by the receiver, with a random sender key and salt", () => {
        const receiver = createECDH("prime256v1");
        receiver.generateKeys();
        const auth = randomBytes(AUTH_BYTES);
        const plaintext = JSON.stringify({ title: "O agente tem perguntas" });

        const body = encryptPushPayload(Buffer.from(plaintext), {
            p256dh: receiver.getPublicKey().toString("base64url"),
            auth: auth.toString("base64url"),
        });

        const salt = body.subarray(0, SALT_BYTES);
        const senderPublic = body.subarray(
            HEADER_BYTES,
            HEADER_BYTES + PUBLIC_KEY_BYTES
        );
        const sealed = body.subarray(HEADER_BYTES + PUBLIC_KEY_BYTES);
        const ikm = hkdf(
            receiver.computeSecret(senderPublic),
            auth,
            Buffer.concat([
                Buffer.from("WebPush: info\0"),
                receiver.getPublicKey(),
                senderPublic,
            ]),
            KEY_BYTES
        );
        const decipher = createDecipheriv(
            "aes-128-gcm",
            hkdf(ikm, salt, "Content-Encoding: aes128gcm\0", CONTENT_KEY_BYTES),
            hkdf(ikm, salt, "Content-Encoding: nonce\0", NONCE_BYTES)
        );
        decipher.setAuthTag(sealed.subarray(sealed.length - AUTH_TAG_BYTES));
        const opened = Buffer.concat([
            decipher.update(sealed.subarray(0, sealed.length - AUTH_TAG_BYTES)),
            decipher.final(),
        ]);

        expect(opened.subarray(0, -1).toString()).toBe(plaintext);
        expect(opened.at(-1)).toBe(LAST_RECORD_DELIMITER);
    });
});
