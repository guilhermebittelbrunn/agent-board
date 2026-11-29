import { ActionsMenu } from "@repo/design-system/components/ui/action-menu";
import { getDictionary } from "@repo/internationalization/client";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actionMenuCopy = getDictionary().dictionary.components.actionMenu;

// Radix opens its menu on pointerdown (mouse, left button) or on Enter/Space from the trigger.
function openMenu() {
    const trigger = screen.getByRole("button", {
        name: actionMenuCopy.trigger,
    });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    return trigger;
}

afterEach(cleanup);

describe("ActionsMenu", () => {
    it("renders the trigger as a named, focusable button", () => {
        render(<ActionsMenu onDelete={vi.fn()} onEdit={vi.fn()} />);

        const trigger = screen.getByRole("button", {
            name: actionMenuCopy.trigger,
        });
        expect(trigger.getAttribute("type")).toBe("button");

        trigger.focus();

        expect(document.activeElement).toBe(trigger);
    });

    it("uses the caller's trigger label", () => {
        render(<ActionsMenu onEdit={vi.fn()} triggerLabel="Ações de Acme" />);

        expect(
            screen.getByRole("button", { name: "Ações de Acme" })
        ).toBeTruthy();
    });

    it("opens the menu from the trigger with edit and delete", async () => {
        render(<ActionsMenu onDelete={vi.fn()} onEdit={vi.fn()} />);

        openMenu();

        expect(
            await screen.findByRole("menuitem", { name: actionMenuCopy.edit })
        ).toBeTruthy();
        expect(
            screen.getByRole("menuitem", { name: actionMenuCopy.delete })
        ).toBeTruthy();
    });

    it("runs a custom item", async () => {
        const onClick = vi.fn();
        render(
            <ActionsMenu
                items={[{ key: "move", label: "Mover", icon: null, onClick }]}
            />
        );

        openMenu();
        fireEvent.click(await screen.findByRole("menuitem", { name: "Mover" }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("asks before deleting and deletes only on confirm", async () => {
        const onDelete = vi.fn();
        render(<ActionsMenu onDelete={onDelete} />);

        openMenu();
        fireEvent.click(
            await screen.findByRole("menuitem", {
                name: actionMenuCopy.delete,
            })
        );

        const dialog = await screen.findByRole("alertdialog");
        expect(dialog.textContent).toContain(actionMenuCopy.deleteConfirmTitle);
        expect(onDelete).not.toHaveBeenCalled();

        fireEvent.click(
            screen.getByRole("button", { name: actionMenuCopy.deleteConfirmOk })
        );

        await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    });

    it("does not delete when the confirmation is cancelled", async () => {
        const onDelete = vi.fn();
        render(<ActionsMenu onDelete={onDelete} />);

        openMenu();
        fireEvent.click(
            await screen.findByRole("menuitem", {
                name: actionMenuCopy.delete,
            })
        );
        fireEvent.click(
            await screen.findByRole("button", {
                name: actionMenuCopy.deleteConfirmCancel,
            })
        );

        await waitFor(() =>
            expect(screen.queryByRole("alertdialog")).toBeNull()
        );
        expect(onDelete).not.toHaveBeenCalled();
    });

    it("returns focus to the menu button after the confirmation closes", async () => {
        render(<ActionsMenu onDelete={vi.fn()} />);

        const trigger = openMenu();
        fireEvent.click(
            await screen.findByRole("menuitem", {
                name: actionMenuCopy.delete,
            })
        );
        fireEvent.click(
            await screen.findByRole("button", {
                name: actionMenuCopy.deleteConfirmCancel,
            })
        );

        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});
