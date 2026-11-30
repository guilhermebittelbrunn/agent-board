import { getDictionary } from "@repo/internationalization/client";
import type { BoardMemberDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardMembersTable } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardMembersTable";

const boardsDictionary =
    getDictionary().dictionary.apps.app.pages.common.boards;
const tableCopy = boardsDictionary.members.table;
const actionsCopy = boardsDictionary.members.actions;
const actionMenuCopy = getDictionary().dictionary.components.actionMenu;

const BOARD_ID = "agent-board-demo--sample-app";

const pendingInvite: BoardMemberDTO = {
    id: `${BOARD_ID}__qa-reader`,
    boardId: BOARD_ID,
    login: "qa-reader",
    name: null,
    avatarUrl: null,
    role: "viewer",
    status: "pending",
    githubRole: null,
    effectiveRole: "viewer",
    githubRoleCheckedAt: null,
    joinedAt: null,
    createdAt: "2026-11-26T10:00:00.000Z",
    isSelf: false,
};

afterEach(cleanup);

describe("cancelar convite na tabela de membros", () => {
    it("separa o botão que mantém o convite do que o cancela", async () => {
        const onRemove = vi.fn();
        render(
            <BoardMembersTable
                boardsDictionary={boardsDictionary}
                canChange={() => true}
                isRefreshing={false}
                members={[pendingInvite]}
                onChangeRole={vi.fn()}
                onRefresh={vi.fn()}
                onRemove={onRemove}
            />
        );

        fireEvent.pointerDown(
            screen.getByRole("button", {
                name: tableCopy.actionsAria.replace("{login}", "qa-reader"),
            }),
            { button: 0, ctrlKey: false }
        );
        fireEvent.click(
            await screen.findByRole("menuitem", {
                name: actionsCopy.cancelInvite,
            })
        );

        const dialog = await screen.findByRole("alertdialog");
        expect(
            within(dialog).getByRole("button", { name: actionsCopy.keepInvite })
        ).toBeTruthy();
        expect(
            within(dialog).queryByRole("button", {
                name: actionMenuCopy.deleteConfirmCancel,
            })
        ).toBeNull();

        fireEvent.click(
            within(dialog).getByRole("button", { name: actionsCopy.keepInvite })
        );
        expect(onRemove).not.toHaveBeenCalled();
    });
});
