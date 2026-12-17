"use client";

import { Spinner } from "@repo/design-system/components/ui/spinner";
import { getDictionary } from "@repo/internationalization/client";
import {
    type BoardRole,
    canChangeMember,
    canManageMembers,
    grantableRoles,
} from "@repo/kanban-contract";
import type { BoardMemberDTO, BoardViewDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useId, useMemo, useState } from "react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useBoardMemberCrud } from "../(hooks)/useBoardMemberCrud";
import { useListBoardMembers } from "../(hooks)/useListBoardMembers";
import { BoardMembersTable } from "./BoardMembersTable";
import { BoardRolesGuide } from "./BoardRolesGuide";
import { ChangeMemberRoleDialog } from "./ChangeMemberRoleDialog";
import { InviteMemberForm } from "./InviteMemberForm";

export function BoardMembersSection({ board }: { board: BoardViewDTO }) {
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const membersCopy = boardsDictionary.members;
    const titleId = useId();
    const {
        data: members,
        isLoading,
        error,
        refetch,
        isFetching,
    } = useListBoardMembers(board.id);
    const {
        inviteMemberMutation,
        changeMemberRoleMutation,
        removeMemberMutation,
    } = useBoardMemberCrud(board.id);
    const [memberToChange, setMemberToChange] = useState<BoardMemberDTO | null>(
        null
    );

    const actorRole: BoardRole | null = board.access.effectiveRole;
    const canManage = canManageMembers(actorRole);
    const rolesToGrant = useMemo(
        () => (canManage ? grantableRoles(actorRole) : []),
        [canManage, actorRole]
    );
    const selfMemberId = members.find((member) => member.isSelf)?.id ?? "";
    const canChange = (member: BoardMemberDTO) =>
        canManage &&
        canChangeMember({ id: selfMemberId, role: actorRole }, member);

    let body: React.ReactNode;
    if (error) {
        body = (
            <LoadErrorState
                message={handleClientError(new FormattedError(error, locale))}
            />
        );
    } else if (isLoading) {
        body = (
            <div className="flex min-h-40 items-center justify-center">
                <Spinner className="size-5 text-muted-foreground" />
            </div>
        );
    } else {
        body = (
            <>
                {rolesToGrant.length > 0 ? (
                    <InviteMemberForm
                        boardsDictionary={boardsDictionary}
                        grantableRoles={rolesToGrant}
                        isSubmitting={inviteMemberMutation.isPending}
                        onInvite={(values) =>
                            inviteMemberMutation.mutateAsync(values)
                        }
                    />
                ) : null}
                <BoardMembersTable
                    boardsDictionary={boardsDictionary}
                    canChange={canChange}
                    isRefreshing={isFetching}
                    members={members}
                    onChangeRole={setMemberToChange}
                    onRefresh={() => refetch()}
                    onRemove={(member) => removeMemberMutation.mutate(member)}
                />
                <BoardRolesGuide boardsDictionary={boardsDictionary} />
                <ChangeMemberRoleDialog
                    boardsDictionary={boardsDictionary}
                    grantableRoles={rolesToGrant}
                    isSaving={changeMemberRoleMutation.isPending}
                    member={memberToChange}
                    onClose={() => setMemberToChange(null)}
                    onSave={(member, role) =>
                        changeMemberRoleMutation.mutateAsync({ member, role })
                    }
                />
            </>
        );
    }

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold text-sm leading-5" id={titleId}>
                    {membersCopy.title}
                </h2>
                <p className="text-muted-foreground text-sm">
                    {membersCopy.subtitle}
                </p>
            </div>
            {body}
        </section>
    );
}
