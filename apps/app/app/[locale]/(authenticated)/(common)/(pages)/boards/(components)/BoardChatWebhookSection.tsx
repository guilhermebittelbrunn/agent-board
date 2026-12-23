"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import { Button } from "@repo/design-system/components/ui/button";
import { Spinner } from "@repo/design-system/components/ui/spinner";
import { getDictionary } from "@repo/internationalization/client";
import type {
    BoardChatWebhookDTO,
    BoardViewDTO,
    ChatWebhookErrorDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { MessageSquareIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardChatWebhookCrud } from "../(hooks)/useBoardChatWebhookCrud";
import { useFindBoardChatWebhook } from "../(hooks)/useFindBoardChatWebhook";
import { BoardChatWebhookForm } from "./BoardChatWebhookForm";
import { fillMessage } from "./boardConfigIssueMessage";
import { RemoveChatWebhookDialog } from "./RemoveChatWebhookDialog";
import { SettingsHelp } from "./SettingsHelp";

function LastDeliveryError({ error }: { error: ChatWebhookErrorDTO }) {
    const { dictionary } = getDictionary();
    const errorCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook.lastError;
    const formatDateTime = useFormatDisplayDateTime();

    return (
        <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>{errorCopy.title}</AlertTitle>
            <AlertDescription>
                {fillMessage(errorCopy[error.reason], {
                    status: error.status ?? "",
                    date: formatDateTime(error.at),
                })}
            </AlertDescription>
        </Alert>
    );
}

type SavedWebhookActionsProps = {
    canTest: boolean;
    isTesting: boolean;
    onTest: () => void;
    onRemove: () => void;
};

function SavedWebhookActions({
    canTest,
    isTesting,
    onTest,
    onRemove,
}: SavedWebhookActionsProps) {
    const { dictionary } = getDictionary();
    const chatCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook;

    return (
        <>
            <div className="flex flex-wrap items-center gap-2">
                {canTest ? (
                    <Button
                        loading={isTesting}
                        onClick={onTest}
                        size="sm"
                        type="button"
                        variant="outline"
                    >
                        {chatCopy.test}
                    </Button>
                ) : null}
                <Button
                    onClick={onRemove}
                    size="sm"
                    type="button"
                    variant="ghost"
                >
                    {chatCopy.remove}
                </Button>
            </div>
            {canTest ? (
                <p className="text-muted-foreground text-xs">
                    {chatCopy.testHint}
                </p>
            ) : null}
        </>
    );
}

function WebhookSettings({
    boardId,
    webhook,
}: {
    boardId: string;
    webhook: BoardChatWebhookDTO;
}) {
    const { dictionary } = getDictionary();
    const chatCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook;
    const { saveMutation, removeMutation, testMutation } =
        useBoardChatWebhookCrud(boardId);
    const [isRemoving, setIsRemoving] = useState(false);

    return (
        <>
            <div className="flex flex-col gap-2 text-sm">
                <p>
                    {webhook.configured
                        ? chatCopy.configured
                        : chatCopy.notConfigured}
                </p>
                {webhook.configured ? (
                    <SavedWebhookActions
                        canTest={webhook.encryptionEnabled}
                        isTesting={testMutation.isPending}
                        onRemove={() => setIsRemoving(true)}
                        onTest={() => testMutation.mutate()}
                    />
                ) : null}
            </div>
            {webhook.lastError ? (
                <LastDeliveryError error={webhook.lastError} />
            ) : null}
            {webhook.encryptionEnabled ? (
                <BoardChatWebhookForm
                    isSaving={saveMutation.isPending}
                    onSave={saveMutation.mutateAsync}
                    webhook={webhook}
                />
            ) : (
                <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground text-sm">
                    {chatCopy.disabled}
                </p>
            )}
            <RemoveChatWebhookDialog
                isPending={removeMutation.isPending}
                onCancel={() => setIsRemoving(false)}
                onConfirm={() =>
                    removeMutation.mutate(undefined, {
                        onSettled: () => setIsRemoving(false),
                    })
                }
                open={isRemoving}
            />
        </>
    );
}

/** The Discord channel that receives the board's notices; only whoever configures the board sees it. */
export function BoardChatWebhookSection({
    board,
}: {
    board: Pick<BoardViewDTO, "id">;
}) {
    const { dictionary, locale } = getDictionary();
    const settingsCopy = dictionary.apps.app.pages.common.boards.settings;
    const { data: webhook, error } = useFindBoardChatWebhook(board.id);

    let body: React.ReactNode;
    if (error) {
        body = (
            <LoadErrorState
                message={handleClientError(new FormattedError(error, locale))}
            />
        );
    } else if (webhook) {
        body = <WebhookSettings boardId={board.id} webhook={webhook} />;
    } else {
        body = (
            <div className="flex min-h-40 items-center justify-center">
                <Spinner className="size-5 text-muted-foreground" />
            </div>
        );
    }

    return (
        <SettingsSection
            icon={<MessageSquareIcon aria-hidden />}
            title={settingsCopy.chatWebhook.title}
        >
            <SettingsHelp summary={settingsCopy.help.chatWebhook.short}>
                {settingsCopy.help.chatWebhook.full}
            </SettingsHelp>
            {body}
        </SettingsSection>
    );
}
