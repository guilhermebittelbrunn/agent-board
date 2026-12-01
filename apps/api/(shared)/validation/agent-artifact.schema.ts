import {
    ARTIFACT_IMAGE_MAX_BYTES,
    type ArtifactImageType,
    artifactImageFieldsSchema,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { stripImageMetadata } from "@/(shared)/lib/image-metadata";
import { readCappedBody } from "@/(shared)/lib/read-capped-body";
import { sniffImageType } from "./file.schema";

const BYTES_PER_KIB = 1024;
const MULTIPART_ENVELOPE_ALLOWANCE_KIB = 64;
const DECLARED_BODY_MAX_BYTES =
    ARTIFACT_IMAGE_MAX_BYTES + MULTIPART_ENVELOPE_ALLOWANCE_KIB * BYTES_PER_KIB;
const SNIFF_BYTES = 12;

export type ParsedArtifactImage = {
    body: Buffer;
    contentType: ArtifactImageType;
    stage: string;
    label: string | null;
};

type Refusal = { ok: false; response: Response };

const refuse = (code: string, status: number): Refusal => ({
    ok: false,
    response: Response.json({ error: { code } }, { status }),
});

// The rest of an oversized body is never read, so the socket is closed right away instead
// of waiting for a body nobody will consume.
const refuseTooLarge = (): Refusal => ({
    ok: false,
    response: Response.json(
        { error: { code: "AGENT_ARTIFACT_TOO_LARGE" } },
        {
            status: HTTP_STATUS.PAYLOAD_TOO_LARGE,
            headers: { connection: "close" },
        }
    ),
});

const refuseType = (): Refusal =>
    refuse(
        "AGENT_ARTIFACT_TYPE_NOT_ALLOWED",
        HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE
    );

const isTypeDeclared = (type: string): boolean =>
    type !== "" && type !== "application/octet-stream";

const exceedsDeclaredLength = (req: Request): boolean => {
    const declared = Number(req.headers.get("content-length"));
    return Number.isFinite(declared) && declared > DECLARED_BODY_MAX_BYTES;
};

const textField = (form: FormData, name: string): string | undefined => {
    const value = form.get(name);
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
};

async function readForm(req: Request): Promise<FormData | Refusal> {
    if (!req.body) {
        return refuse("UPLOAD_FILE_MISSING", HTTP_STATUS.BAD_REQUEST);
    }
    try {
        const bytes = await readCappedBody(req.body, DECLARED_BODY_MAX_BYTES);
        if (!bytes) {
            return refuseTooLarge();
        }
        return await new Response(bytes, {
            headers: { "content-type": req.headers.get("content-type") ?? "" },
        }).formData();
    } catch {
        return refuse("UPLOAD_FILE_MISSING", HTTP_STATUS.BAD_REQUEST);
    }
}

/**
 * Reads the picture a stage uploads: `file` (PNG, JPEG or WebP, metadata stripped), `stage`
 * and an optional `label`. The stored type always comes from the bytes, never from the client.
 */
export async function parseArtifactImageUpload(
    req: Request
): Promise<{ ok: true; value: ParsedArtifactImage } | Refusal> {
    if (exceedsDeclaredLength(req)) {
        return refuseTooLarge();
    }
    const form = await readForm(req);
    if (!(form instanceof FormData)) {
        return form;
    }

    const fields = artifactImageFieldsSchema.safeParse({
        stage: textField(form, "stage"),
        label: textField(form, "label"),
    });
    if (!fields.success) {
        return refuse("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST);
    }

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
        return refuse("UPLOAD_FILE_MISSING", HTTP_STATUS.BAD_REQUEST);
    }
    if (file.size > ARTIFACT_IMAGE_MAX_BYTES) {
        return refuseTooLarge();
    }

    const body = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffImageType(body.subarray(0, SNIFF_BYTES));
    if (!sniffed || (isTypeDeclared(file.type) && file.type !== sniffed)) {
        return refuseType();
    }

    let stripped: Buffer | null;
    try {
        stripped = stripImageMetadata(body, sniffed);
    } catch {
        stripped = null;
    }
    if (!stripped) {
        return refuseType();
    }

    return {
        ok: true,
        value: {
            body: stripped,
            contentType: sniffed,
            stage: fields.data.stage,
            label: fields.data.label ?? null,
        },
    };
}
