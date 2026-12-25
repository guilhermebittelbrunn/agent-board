import { getAuthInstance } from "@repo/auth/server";
import type { AccountDTO, UserPreferences } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import {
    resolvePreferences,
    withAvatarUrl,
} from "@/(shared)/lib/account-avatar";
import { omitUndefined } from "@/(shared)/lib/omit-undefined";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import {
    isOwnStorageObject,
    isUsablePhotoReference,
    normalizePhotoReference,
} from "@/(shared)/lib/photo-reference";
import { deleteObjectQuietly } from "@/(shared)/lib/storage";
import { getMergedUserByFirestoreDocId } from "@/(shared)/lib/user-merge";
import { userRepository } from "@/(shared)/repositories/user.repository";
import {
    parseUpdateAccount,
    type UpdateAccountInput,
} from "@/(shared)/validation/account.schema";
import { requireSessionApi } from "@/app/(guards)/session";

const notFound = (): Response =>
    Response.json(
        { error: { code: "USERS_NOT_FOUND" } },
        { status: HTTP_STATUS.NOT_FOUND }
    );

const toAccountResponse = async (
    merged: Record<string, unknown>
): Promise<AccountDTO> => withAvatarUrl(merged);

type AvatarResolution =
    | { ok: true; value: string | null | undefined }
    | { ok: false; response: Response };

/**
 * The profile form sends the stored avatar back on every save, so the value already on the
 * account is accepted as it is: an avatar stored before the current host rules must not
 * block saving the name or phone.
 */
function resolveAvatar(
    raw: string | null | undefined,
    ownerId: string,
    stored: string | null
): AvatarResolution {
    if (raw === undefined) {
        return { ok: true, value: undefined };
    }

    const value = normalizePhotoReference(raw);

    if (value && value !== stored && !isUsablePhotoReference(value, ownerId)) {
        return {
            ok: false,
            response: Response.json(
                { error: { code: "ACCOUNT_AVATAR_INVALID" } },
                { status: HTTP_STATUS.BAD_REQUEST }
            ),
        };
    }

    return { ok: true, value };
}

/**
 * Firestore merges maps shallowly on update, so the whole object is rebuilt here to keep
 * the half the request did not send, and the notification and push switches it did not send.
 */
function mergePreferences(
    patch: UpdateAccountInput["preferences"],
    stored: unknown
): UserPreferences | undefined {
    if (!patch) {
        return;
    }
    const { notifications, ...rest } = patch;
    const storedNotifications = (stored as UserPreferences | null | undefined)
        ?.notifications;
    const mergedNotifications = notifications
        ? {
              ...storedNotifications,
              ...notifications,
              ...(notifications.push && {
                  push: { ...storedNotifications?.push, ...notifications.push },
              }),
          }
        : storedNotifications;
    return {
        ...resolvePreferences(stored),
        ...rest,
        ...(mergedNotifications ? { notifications: mergedNotifications } : {}),
    };
}

async function writeAccount(args: {
    ownerId: string;
    uid: string;
    patch: Record<string, unknown>;
    displayName: string | null | undefined;
}): Promise<{ ok: true } | { ok: false; response: Response }> {
    try {
        if (Object.keys(args.patch).length > 0) {
            await userRepository.update({ id: args.ownerId, ...args.patch });
        }

        if (args.displayName !== undefined) {
            await getAuthInstance().updateUser(args.uid, {
                displayName: args.displayName?.trim() || null,
            });
        }
    } catch {
        return {
            ok: false,
            response: Response.json(
                { error: { code: "ACCOUNT_UPDATE_FAILED" } },
                { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
            ),
        };
    }

    return { ok: true };
}

export const GET = requireSessionApi(async (_req, ctx) => {
    const merged = await getMergedUserByFirestoreDocId(ctx.profile.id);

    if (!merged) {
        return notFound();
    }

    return Response.json({ data: await toAccountResponse(merged) });
});

export const PUT = requireSessionApi(async (req, ctx) => {
    const parsedBody = await parseRequestJson(req);
    if (!parsedBody.ok) {
        return parsedBody.response;
    }

    const parsed = parseUpdateAccount(parsedBody.value);
    if (!parsed.ok) {
        return parsed.response;
    }

    const input = parsed.value;
    const ownerId = ctx.profile.id;
    const previousAvatar = ctx.profile.avatar ?? null;

    const resolvedAvatar = resolveAvatar(input.avatar, ownerId, previousAvatar);
    if (!resolvedAvatar.ok) {
        return resolvedAvatar.response;
    }
    const avatar = resolvedAvatar.value;

    // The guard's profile can be a minute old when another instance took the last save, and
    // merging a partial patch into it would undo that save.
    const current = input.preferences
        ? await userRepository.findByReferenceId(ctx.profile.reference_id)
        : ctx.profile;
    if (!current) {
        return notFound();
    }

    // Built from scratch on purpose: spreading the merged user here would persist the
    // Firebase Auth fields into the document, where they would shadow Auth forever.
    const patch = omitUndefined({
        phone:
            input.phone === undefined ? undefined : input.phone?.trim() || null,
        avatar,
        preferences: mergePreferences(input.preferences, current.preferences),
    });

    const written = await writeAccount({
        ownerId,
        uid: ctx.profile.reference_id,
        patch,
        displayName: input.displayName,
    });
    if (!written.ok) {
        return written.response;
    }

    if (
        avatar !== undefined &&
        previousAvatar &&
        previousAvatar !== avatar &&
        isOwnStorageObject(previousAvatar, ownerId)
    ) {
        // Deleted only after the write lands: while it fails, the old object is still
        // the valid one.
        await deleteObjectQuietly(previousAvatar);
    }

    const merged = await getMergedUserByFirestoreDocId(ownerId);
    if (!merged) {
        return notFound();
    }

    return Response.json({ data: await toAccountResponse(merged) });
});
