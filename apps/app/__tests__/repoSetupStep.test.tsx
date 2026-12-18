import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { detectionFixture } from "./fixtures/repoSetupDetection";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

const { RepoSetupStep } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupStep"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const prepareCopy = boardsDictionary.wizard.prepare;

const NAME_LINE = /name: loja/;
const OPEN_PR_LABEL = /Abrir PR/;

afterEach(cleanup);

const renderStep = (detection = detectionFixture()) =>
    render(
        <RepoSetupStep
            boardsDictionary={boardsDictionary}
            detection={detection}
            onBack={vi.fn()}
        />
    );

describe("RepoSetupStep", () => {
    it("shows what was found, the form and a valid generated board.yml", () => {
        renderStep();

        expect(screen.getByText(prepareCopy.detection.title)).toBeTruthy();
        expect(
            screen.getByLabelText(new RegExp(prepareCopy.form.name))
        ).toHaveProperty("value", "loja");
        expect(screen.getByText(prepareCopy.preview.valid)).toBeTruthy();
        expect(screen.getByText(NAME_LINE)).toBeTruthy();
    });

    it("does not offer to open the pull request yet", () => {
        renderStep();

        expect(screen.queryByText(OPEN_PR_LABEL)).toBeNull();
    });

    it("flags the branch pattern that lost its slug", async () => {
        renderStep();

        fireEvent.change(
            screen.getByLabelText(new RegExp(prepareCopy.form.branchPattern)),
            { target: { value: "feat/fixed" } }
        );

        expect(
            await screen.findByText(prepareCopy.issues.slugRequired)
        ).toBeTruthy();
        expect(screen.queryByText(prepareCopy.preview.valid)).toBeNull();
    });

    it("explains the fallback when the preset model has no stages", () => {
        renderStep(detectionFixture({ boardTemplate: "name: x" }));

        expect(screen.getByText(prepareCopy.unavailable)).toBeTruthy();
    });
});
