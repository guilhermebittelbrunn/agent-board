/** biome-ignore-all lint/style/noMagicNumbers: file sizes and counts are the fixtures of these cases. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    cleanup,
    createEvent,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardCommentForm } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTimeline";
import { withQueryClient } from "./withQueryClient";

const { uploadMock } = vi.hoisted(() => ({ uploadMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: { boardDraft: { uploadAttachment: uploadMock } },
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.imageAttachments;

const png = (name: string) => new File(["x"], name, { type: "image/png" });

const draw = (canAttach = true) => {
    const onComment = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
        <CardCommentForm
            boardId="b1"
            boardsDictionary={boardsDictionary}
            canAttach={canAttach}
            onComment={onComment}
        />,
        { wrapper: withQueryClient }
    );
    return { onComment, container };
};

const choose = (container: HTMLElement, files: File[]) =>
    fireEvent.change(
        container.querySelector('input[type="file"]') as HTMLInputElement,
        { target: { files } }
    );

const paste = (types: string[]) => {
    const field = screen.getByRole("textbox");
    const event = createEvent.paste(field);
    Object.defineProperty(event, "clipboardData", {
        value: { types, files: [png("colada.png")] },
    });
    fireEvent(field, event);
};

const publish = () =>
    fireEvent.click(
        screen.getByRole("button", {
            name: boardsDictionary.cardDetail.timeline.commentSubmit,
        })
    );

afterEach(() => {
    cleanup();
    uploadMock.mockReset();
});

describe("CardCommentForm pictures", () => {
    it("offers no button and ignores a pasted picture without the permission", () => {
        draw(false);

        paste(["Files"]);

        expect(screen.queryByRole("button", { name: copy.attach })).toBeNull();
        expect(screen.queryByText("colada.png")).toBeNull();
    });

    it("attaches a pasted picture, but pastes text when the clipboard has both", () => {
        draw();

        paste(["text/plain", "Files"]);
        expect(screen.queryByText("colada.png")).toBeNull();

        paste(["Files"]);
        expect(screen.getByText("colada.png")).toBeDefined();
    });

    it("lists a refused file with its reason and publishes only the picture", async () => {
        uploadMock.mockResolvedValue({
            path: "uploads/p/a.png",
            name: "a.png",
        });
        const { onComment, container } = draw();

        choose(container, [
            new File(["x"], "nota.pdf", { type: "application/pdf" }),
            png("a.png"),
        ]);
        expect(screen.getByRole("alert").textContent).toContain("nota.pdf");
        publish();

        await waitFor(() =>
            expect(onComment).toHaveBeenCalledWith({
                markdown: "",
                attachments: [{ path: "uploads/p/a.png", name: "a.png" }],
            })
        );
        expect(uploadMock).toHaveBeenCalledTimes(1);
    });

    it("turns away a pick past the limit and keeps what was there", () => {
        const { container } = draw();

        choose(container, [png("a.png")]);
        choose(container, [png("b.png"), png("c.png"), png("d.png")]);

        expect(screen.getByRole("alert").textContent).toContain("3");
        expect(screen.getByText("a.png")).toBeDefined();
        expect(screen.queryByText("b.png")).toBeNull();
    });

    it("sends only what is missing when a second try follows a failed upload", async () => {
        uploadMock
            .mockResolvedValueOnce({ path: "uploads/p/a.png", name: "a.png" })
            .mockRejectedValueOnce(new Error("down"))
            .mockResolvedValueOnce({ path: "uploads/p/b.png", name: "b.png" });
        const { onComment, container } = draw();

        choose(container, [png("a.png"), png("b.png")]);
        publish();
        await screen.findByRole("alert");
        expect(onComment).not.toHaveBeenCalled();
        publish();

        await waitFor(() => expect(onComment).toHaveBeenCalled());
        expect(uploadMock).toHaveBeenCalledTimes(3);
    });

    const drag = (types: string[]) => ({
        dataTransfer: { types, files: [png("solta.png")] },
    });

    it("shows the drop notice over the form and attaches what is dropped", () => {
        draw();
        const field = screen.getByRole("textbox");

        fireEvent.dragEnter(field, drag(["Files"]));
        expect(screen.getByTestId("comment-drop-overlay")).toBeDefined();
        fireEvent.drop(field, drag(["Files"]));

        expect(screen.queryByTestId("comment-drop-overlay")).toBeNull();
        expect(screen.getByText("solta.png")).toBeDefined();
    });

    it.each([
        ["dragged text", true, ["text/plain"]],
        ["a file without the permission", false, ["Files"]],
    ])("ignores %s", (_label, canAttach, types) => {
        draw(canAttach);
        const field = screen.getByRole("textbox");

        fireEvent.dragEnter(field, drag(types));
        expect(screen.queryByTestId("comment-drop-overlay")).toBeNull();
        fireEvent.drop(field, drag(types));

        expect(screen.queryByText("solta.png")).toBeNull();
    });

    it.each([
        [3 * 1024 * 1024, null],
        [3 * 1024 * 1024 + 1, "grande.png"],
    ])("takes a picture of %i bytes only up to the limit", (size, refused) => {
        const { container } = draw();
        const file = png("grande.png");
        Object.defineProperty(file, "size", { value: size });

        choose(container, [file]);

        expect(screen.queryByRole("alert")?.textContent ?? null).toEqual(
            refused && expect.stringContaining(refused)
        );
    });
});
