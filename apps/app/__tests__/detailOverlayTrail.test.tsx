import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DetailOverlayTrail } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlayTrail";
import type { DetailTarget } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({ useFindBoardById: () => ({ data: { name: "sample-app" } }) })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardCardBySlug",
    () => ({
        useFindBoardCardBySlug: (_: string, slug: string | undefined) => ({
            data: slug ? { title: "Busca de cards" } : undefined,
        }),
    })
);

const routes = COMMON_ROUTES(globalTranslations["pt-br"], "pt-br").boards;

afterEach(cleanup);

const draw = (target: DetailTarget) => {
    const onLeave = vi.fn();
    render(
        <DetailOverlayTrail boardId="b1" onLeave={onLeave} target={target} />
    );
    return onLeave;
};

const labels = () =>
    screen
        .getAllByRole("listitem")
        .map((item) => item.textContent)
        .filter(Boolean);

describe("DetailOverlayTrail", () => {
    it.each<[DetailTarget, string[]]>([
        [{ kind: "card", slug: "search" }, ["Busca de cards"]],
        [
            { kind: "cycle", cycleId: "c1" },
            [routes.cycles("b1").label, routes.cycle("b1", "c1").label],
        ],
        [
            { kind: "discovery", discoveryId: "d1" },
            [
                routes.discoveries("b1").label,
                routes.discovery("b1", "d1").label,
            ],
        ],
    ])("follows the kind of detail: %o", (target, tail) => {
        draw(target);

        expect(labels()).toEqual([routes.list.label, "sample-app", ...tail]);
    });

    it("leaves the detail instead of navigating on a plain click", () => {
        const onLeave = draw({ kind: "card", slug: "search" });

        const notCancelled = fireEvent.click(
            screen.getByRole("link", { name: "sample-app" })
        );

        expect(notCancelled).toBe(false);
        expect(onLeave).toHaveBeenCalledWith(routes.detail("b1").url);
    });

    it("leaves a modified click to the browser", () => {
        const onLeave = draw({ kind: "card", slug: "search" });

        fireEvent.click(screen.getByRole("link", { name: "sample-app" }), {
            ctrlKey: true,
        });

        expect(onLeave).not.toHaveBeenCalled();
    });
});
