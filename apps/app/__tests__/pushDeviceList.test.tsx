import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) =>
        value === "2026-12-02T12:00:00.000Z" ? "02/12/2026 09:00" : "?",
}));

const { PushDeviceList } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/PushDeviceList"
);

const pushCopy =
    globalTranslations["pt-br"].apps.app.pages.common.account.notifications
        .push;

const device = {
    id: "d1",
    browser: "Chrome",
    os: "Android",
    deviceType: "mobile" as const,
    createdAt: "2026-12-02T12:00:00.000Z",
};

afterEach(cleanup);

describe("PushDeviceList", () => {
    it("mostra o rótulo e a data formatada de cada dispositivo", () => {
        render(
            <PushDeviceList
                devices={[device]}
                isRemoving={false}
                onRemove={vi.fn()}
                thisDeviceId={null}
            />
        );

        expect(screen.getByText("Chrome no Android")).toBeTruthy();
        expect(screen.getByText("Desde 02/12/2026 09:00")).toBeTruthy();
        expect(screen.queryByText(pushCopy.thisDevice)).toBeNull();
    });

    it("marca o dispositivo atual", () => {
        render(
            <PushDeviceList
                devices={[device]}
                isRemoving={false}
                onRemove={vi.fn()}
                thisDeviceId="d1"
            />
        );

        expect(screen.getByText(pushCopy.thisDevice)).toBeTruthy();
    });

    it("só remove depois da confirmação no diálogo", async () => {
        const onRemove = vi.fn();
        render(
            <PushDeviceList
                devices={[device]}
                isRemoving={false}
                onRemove={onRemove}
                thisDeviceId={null}
            />
        );

        fireEvent.click(screen.getByText(pushCopy.remove));
        expect(onRemove).not.toHaveBeenCalled();

        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(
            within(dialog).getByText(pushCopy.removeDialog.confirm)
        );
        expect(onRemove).toHaveBeenCalledWith(device);
    });
});
