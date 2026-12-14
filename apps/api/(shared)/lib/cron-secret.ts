import { timingSafeEqual } from "node:crypto";

export function isBearer(header: string | null, secret: string): boolean {
    const expected = Buffer.from(`Bearer ${secret}`, "utf8");
    const given = Buffer.from(header ?? "", "utf8");
    return expected.length === given.length && timingSafeEqual(expected, given);
}
