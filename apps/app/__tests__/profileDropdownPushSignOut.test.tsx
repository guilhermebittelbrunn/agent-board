import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { useAuthMock, unsubscribeMock, signOutMutate } = vi.hoisted(() => ({
    useAuthMock: vi.fn(),
    unsubscribeMock: vi.fn(),
    signOutMutate: vi.fn(),
}));

vi.mock("@repo/auth/provider", () => ({ default: () => useAuthMock() }));
vi.mock("@/shared/hooks/useMyAccount", () => ({
    useMyAccount: () => ({ data: undefined }),
}));
vi.mock("@repo/analytics/consent-context", () => ({
    useCookieConsent: () => ({ available: false, openPreferences: vi.fn() }),
}));
vi.mock("@/shared/lib/webPush", () => ({
    unsubscribeThisDevice: () => unsubscribeMock(),
}));

const ProfileDropdown = (await import("@/shared/components/ui/ProfileDropdown"))
    .default;

const openMenu = () =>
    fireEvent.pointerDown(screen.getByRole("button"), {
        button: 0,
        ctrlKey: false,
    });

beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
        user: { displayName: "Ana", email: "ana@example.com" },
        signOut: { mutate: signOutMutate },
    });
});

afterEach(cleanup);

describe("ProfileDropdown: sair", () => {
    it("cancela a inscrição do navegador antes de encerrar a sessão", async () => {
        const unsubscribed = { resolve: vi.fn() };
        unsubscribeMock.mockReturnValue(
            new Promise<void>((resolve) => {
                unsubscribed.resolve.mockImplementation(resolve);
            })
        );
        render(<ProfileDropdown />);

        openMenu();
        fireEvent.click(await screen.findByText("Sair"));

        expect(unsubscribeMock).toHaveBeenCalledTimes(1);
        expect(signOutMutate).not.toHaveBeenCalled();

        unsubscribed.resolve();
        await vi.waitFor(() => expect(signOutMutate).toHaveBeenCalledTimes(1));
    });
});
