import { z } from "zod";

/** `file` links a committed file of the repository; `image` is a picture uploaded to the board. */
export const ARTIFACT_KINDS = ["file", "image"] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const ARTIFACT_IMAGE_TYPES = [
    "image/png",
    "image/jpeg",
    "image/webp",
] as const;
export type ArtifactImageType = (typeof ARTIFACT_IMAGE_TYPES)[number];

export const isArtifactImageType = (
    value: unknown
): value is ArtifactImageType =>
    ARTIFACT_IMAGE_TYPES.includes(value as ArtifactImageType);

const BYTES_PER_KIB = 1024;
const ARTIFACT_IMAGE_MAX_MIB = 3;

/**
 * A serverless function refuses a body over 4.5 MB before the handler runs, with no
 * `error.code`; 3 MiB keeps the upload, plus its multipart envelope, well under it.
 */
export const ARTIFACT_IMAGE_MAX_BYTES =
    ARTIFACT_IMAGE_MAX_MIB * BYTES_PER_KIB * BYTES_PER_KIB;

/** Pictures one run of a stage may upload to its card. */
export const ARTIFACT_IMAGES_PER_STAGE = 12;

export const ARTIFACT_LABEL_MAX = 120;

/** The text fields that travel with the file in `POST /agent/artifacts`. */
export const artifactImageFieldsSchema = z.object({
    stage: z.string().min(1),
    label: z.string().trim().min(1).max(ARTIFACT_LABEL_MAX).optional(),
});
export type ArtifactImageFields = z.infer<typeof artifactImageFieldsSchema>;

const DAY_MS = 86_400_000;

/** Cards that left the flow at or before this instant lose their pictures; `null` when retention is off. */
export function imageRetentionCutoff(days: number, now: Date): Date | null {
    return days === 0 ? null : new Date(now.getTime() - days * DAY_MS);
}
