import {
    createCipheriv,
    createECDH,
    createPrivateKey,
    hkdfSync,
    randomBytes,
    sign,
} from "node:crypto";
import type { WebPushKeys } from "./web-push-config";

const RECORD_SIZE = 4096;
const SALT_BYTES = 16;
const RECORD_SIZE_OFFSET = SALT_BYTES;
const RECORD_SIZE_BYTES = 4;
const KEY_ID_LENGTH_OFFSET = RECORD_SIZE_OFFSET + RECORD_SIZE_BYTES;
const KEY_ID_LENGTH_BYTES = 1;
const HEADER_LENGTH = KEY_ID_LENGTH_OFFSET + KEY_ID_LENGTH_BYTES;
const LAST_RECORD_DELIMITER = 2;
const IKM_BYTES = 32;
const CONTENT_KEY_BYTES = 16;
const NONCE_BYTES = 12;
const MS_PER_SECOND = 1000;
const VAPID_TOKEN_LIFETIME_HOURS = 12;
const MS_PER_HOUR = 3_600_000;
const VAPID_TOKEN_LIFETIME_MS = VAPID_TOKEN_LIFETIME_HOURS * MS_PER_HOUR;
const P256_COORDINATE_BYTES = 32;

export type PushReceiverKeys = { p256dh: string; auth: string };

/** Fixed sender key and salt, only so the RFC 8291 test vector can be reproduced. */
export type EncryptOverrides = { senderPrivateKey?: Buffer; salt?: Buffer };

const hkdf = (
    secret: Buffer,
    salt: Buffer,
    info: Buffer,
    length: number
): Buffer => Buffer.from(hkdfSync("sha256", secret, salt, info, length));

/** RFC 8291 (`aes128gcm`, one record): salt | rs | idlen | sender key | ciphertext. */
export function encryptPushPayload(
    plaintext: Buffer,
    receiver: PushReceiverKeys,
    overrides: EncryptOverrides = {}
): Buffer {
    const ecdh = createECDH("prime256v1");
    if (overrides.senderPrivateKey) {
        ecdh.setPrivateKey(overrides.senderPrivateKey);
    } else {
        ecdh.generateKeys();
    }
    const senderPublic = ecdh.getPublicKey();
    const receiverPublic = Buffer.from(receiver.p256dh, "base64url");
    const authSecret = Buffer.from(receiver.auth, "base64url");
    const salt = overrides.salt ?? randomBytes(SALT_BYTES);

    const keyInfo = Buffer.concat([
        Buffer.from("WebPush: info\0"),
        receiverPublic,
        senderPublic,
    ]);
    const ikm = hkdf(
        ecdh.computeSecret(receiverPublic),
        authSecret,
        keyInfo,
        IKM_BYTES
    );
    const contentKey = hkdf(
        ikm,
        salt,
        Buffer.from("Content-Encoding: aes128gcm\0"),
        CONTENT_KEY_BYTES
    );
    const nonce = hkdf(
        ikm,
        salt,
        Buffer.from("Content-Encoding: nonce\0"),
        NONCE_BYTES
    );

    const cipher = createCipheriv("aes-128-gcm", contentKey, nonce);
    const sealed = Buffer.concat([
        cipher.update(
            Buffer.concat([plaintext, Buffer.from([LAST_RECORD_DELIMITER])])
        ),
        cipher.final(),
        cipher.getAuthTag(),
    ]);

    const header = Buffer.alloc(HEADER_LENGTH);
    salt.copy(header, 0);
    header.writeUInt32BE(RECORD_SIZE, RECORD_SIZE_OFFSET);
    header.writeUInt8(senderPublic.length, KEY_ID_LENGTH_OFFSET);
    return Buffer.concat([header, senderPublic, sealed]);
}

const encodeSegment = (value: object): string =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

/** RFC 8292: `vapid t=<jwt>, k=<public key>`, `aud` is the push service origin. */
export function vapidAuthorization(
    endpoint: string,
    keys: WebPushKeys,
    now: Date
): string {
    const publicKey = Buffer.from(keys.publicKey, "base64url");
    const privateKey = createPrivateKey({
        key: {
            kty: "EC",
            crv: "P-256",
            d: keys.privateKey.toString("base64url"),
            x: publicKey
                .subarray(1, 1 + P256_COORDINATE_BYTES)
                .toString("base64url"),
            y: publicKey
                .subarray(1 + P256_COORDINATE_BYTES)
                .toString("base64url"),
        },
        format: "jwk",
    });
    const signingInput = `${encodeSegment({ typ: "JWT", alg: "ES256" })}.${encodeSegment(
        {
            aud: new URL(endpoint).origin,
            exp: Math.floor(
                (now.getTime() + VAPID_TOKEN_LIFETIME_MS) / MS_PER_SECOND
            ),
            sub: keys.subject,
        }
    )}`;
    const signature = sign("sha256", Buffer.from(signingInput), {
        key: privateKey,
        dsaEncoding: "ieee-p1363",
    }).toString("base64url");
    return `vapid t=${signingInput}.${signature}, k=${keys.publicKey}`;
}
