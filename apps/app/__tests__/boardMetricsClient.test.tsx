/** biome-ignore-all lint/style/noMagicNumbers: ages, limits and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
    replace: vi.fn(),
    search: "",
}));

vi.mock("next/navigation", () => ({
    useParams: () => ({ id: "b" }),
    usePathname: () => "/m",
    useRouter: () => ({ replace: navigation.replace }),
    useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: { id: "b", name: "Board", config: { stages: [] } },
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardFlowMetrics",
    () => ({
        useFindBoardFlowMetrics: () => ({
            data: {
                firstDay: "2026-12-10",
                lastDay: "2026-12-16",
                computedAt: "2026-12-16T12:00:00.000Z",
                truncated: false,
            },
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/flowMetricsRows",
    () => ({ isFlowMetricsEmpty: () => false })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardBreadcrumb",
    () => ({ BoardBreadcrumb: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowMetricsSummary",
    () => ({ FlowMetricsSummary: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowDeliveries",
    () => ({ FlowDeliveries: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowMetricsTables",
    () => ({ FlowMetricsTables: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StalledCards",
    () => ({
        StalledCards: ({
            days,
            onDaysChange,
        }: {
            days: number;
            onDaysChange: (days: number) => void;
        }) => (
            <button onClick={() => onDaysChange(14)} type="button">
                stalled {days}
            </button>
        ),
    })
);

const { BoardMetricsClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/metrics/BoardMetricsClient"
);

const replaceState = vi.spyOn(window.history, "replaceState");

beforeEach(() => {
    navigation.replace.mockReset();
    replaceState.mockReset();
});

afterEach(cleanup);

describe("BoardMetricsClient, stalled limit", () => {
    it("falls back to 3 days on an unknown value", () => {
        navigation.search = "stalled=abc";
        render(<BoardMetricsClient />);

        expect(screen.getByText("stalled 3")).toBeTruthy();
    });

    it("rewrites the limit without going to the server, keeping the period", () => {
        navigation.search = "period=30";
        render(<BoardMetricsClient />);

        fireEvent.click(screen.getByText("stalled 3"));

        expect(replaceState).toHaveBeenCalledWith(
            null,
            "",
            "/m?period=30&stalled=14"
        );
        expect(navigation.replace).not.toHaveBeenCalled();
    });

    it("keeps the limit when the period changes", () => {
        navigation.search = "stalled=7";
        render(<BoardMetricsClient />);

        fireEvent.click(screen.getByRole("radio", { name: "30 dias" }));

        expect(navigation.replace).toHaveBeenCalledWith(
            "/m?stalled=7&period=30",
            { scroll: false }
        );
    });
});
