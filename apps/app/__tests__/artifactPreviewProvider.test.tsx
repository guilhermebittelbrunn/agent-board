import { globalTranslations } from "@repo/internationalization/translations/global";
import { act, cleanup, render } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { dialogProps, searchMock } = vi.hoisted(() => ({
    dialogProps: vi.fn(),
    searchMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useSearchParams: () => searchMock() }));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactPreviewDialog",
    () => ({
        ArtifactPreviewDialog: (props: unknown) => {
            dialogProps(props);
            return null;
        },
    })
);

const { ArtifactPreviewProvider } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactPreviewProvider"
);
const { ArtifactPreviewContext } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/artifactPreviewContext"
);

type Props = {
    target: { eventId: string; path: string | null } | null;
    canGoBack: boolean;
    onBack: () => void;
    onClose: () => void;
    onOpenRepoFile: (path: string) => void;
};
const last = () => dialogProps.mock.calls.at(-1)?.[0] as Props;

let openFromContext: (target: { eventId: string; path: string | null }) => void;
function Capture() {
    const context = useContext(ArtifactPreviewContext);
    openFromContext = (target) => context?.open(target);
    return null;
}

const draw = () =>
    render(
        <ArtifactPreviewProvider
            board={{ id: "b1", repository: {} as never, config: {} as never }}
            boardsDictionary={
                globalTranslations["pt-br"].apps.app.pages.common.boards
            }
            card={{ slug: "x" }}
        >
            <Capture />
        </ArtifactPreviewProvider>
    );

beforeEach(() => {
    searchMock.mockReturnValue(new URLSearchParams());
});
afterEach(() => {
    cleanup();
    dialogProps.mockReset();
    window.history.replaceState(null, "", "/");
});

describe("ArtifactPreviewProvider", () => {
    it("starts closed without an artifact in the address", () => {
        draw();

        expect(last().target).toBeNull();
    });

    it("opens the preview a shared address names", () => {
        searchMock.mockReturnValue(
            new URLSearchParams("artifact=p1&path=specs/a.md")
        );

        draw();

        expect(last().target).toEqual({ eventId: "p1", path: "specs/a.md" });
    });

    it("opens what an artifact asks for and closes it", () => {
        draw();

        act(() => openFromContext({ eventId: "p1", path: null }));
        expect(last().target).toEqual({ eventId: "p1", path: null });

        act(() => last().onClose());
        expect(last().target).toBeNull();
    });

    it("follows a relative link at the same event and goes back in order", () => {
        draw();
        act(() => openFromContext({ eventId: "p1", path: null }));

        act(() => last().onOpenRepoFile("specs/a.md"));
        act(() => last().onOpenRepoFile("specs/b.md"));
        expect(last().target).toEqual({ eventId: "p1", path: "specs/b.md" });
        expect(last().canGoBack).toBe(true);

        act(() => last().onBack());
        expect(last().target).toEqual({ eventId: "p1", path: "specs/a.md" });
        act(() => last().onBack());
        expect(last().target).toEqual({ eventId: "p1", path: null });
        expect(last().canGoBack).toBe(false);
    });

    it("drops the artifact from the address when a shared preview closes", () => {
        window.history.replaceState(null, "", "/cards/x?artifact=p1");
        searchMock.mockReturnValue(new URLSearchParams("artifact=p1"));
        draw();

        act(() => last().onClose());

        expect(window.location.search).toBe("");
    });

    it("leaves the address alone when a preview opened by click closes", () => {
        window.history.replaceState(null, "", "/cards/x?tab=spec");
        draw();
        act(() => openFromContext({ eventId: "p1", path: null }));

        act(() => last().onClose());

        expect(window.location.search).toBe("?tab=spec");
    });
});
