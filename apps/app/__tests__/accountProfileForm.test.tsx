import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/useAccountMutations",
    () => ({
        useAccountMutations: () => ({
            updateProfileMutation: { mutate: vi.fn(), isPending: false },
        }),
    })
);

vi.mock("@/shared/hooks/useFileUpload", () => ({
    useFileUpload: () => ({ uploadFile: vi.fn(), isUploading: false }),
}));

vi.mock("@/shared/lib/storageEnabled", () => ({
    isStorageEnabled: () => false,
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br" }),
}));

const { AccountProfileForm } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountProfileForm"
);
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const accountProfile =
    globalTranslations["pt-br"].apps.app.pages.common.account.profile;

afterEach(cleanup);

describe("AccountProfileForm autofill", () => {
    it("lets the browser fill name, phone and photo URL", () => {
        render(<AccountProfileForm account={undefined} />);

        expect(
            screen.getByLabelText(accountProfile.displayName, { exact: false })
        ).toHaveProperty("autocomplete", "name");
        expect(
            screen.getByLabelText(accountProfile.phone, { exact: false })
        ).toHaveProperty("autocomplete", "tel");

        const avatar = screen.getByLabelText(accountProfile.avatar, {
            exact: false,
        });
        expect(avatar.getAttribute("autocomplete")).toBe("url");
        expect(avatar.getAttribute("autocapitalize")).toBe("none");
        expect(avatar.getAttribute("spellcheck")).toBe("false");
    });
});
