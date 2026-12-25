import { expect, type Page, test } from "@playwright/test";
import {
    BOARD_URL,
    boardIdFromUrl,
    boardPath,
    cardActions,
    cardItem,
    cardPath,
    columnRegion,
    fill,
    messagePattern,
} from "../support/board";
import { LOCALE, ptBr } from "../support/dictionary";
import { releaseRetry, scriptOutcomes } from "../support/fakeExecutor";
import {
    type EmulatorGithubAccount,
    signInThroughEmulatorPopup,
} from "../support/githubSignIn";
import { APP_URL } from "../support/urls";

const boardsCopy = ptBr.apps.app.pages.common.boards;
const cardCopy = boardsCopy.board.card;
const questionsCopy = boardsCopy.cardDetail.questions;
const inviteCopy = boardsCopy.members.invite;
const timelineCopy = boardsCopy.cardDetail.timeline;

const SAMPLE_REPOSITORY = "agent-board-demo/sample-app";
const STAGE_COLUMNS = [
    "Análise",
    "Executando",
    "Revisando",
    "Testando",
    "Aguardando PR",
];
const ANALYSIS = "Análise";
const WAITING_PR = "Aguardando PR";

const CARDS = {
    happy: { slug: "search-cards", title: "Busca por texto nos cards" },
    question: {
        slug: "keyboard-shortcuts",
        title: "Atalhos de teclado no quadro",
    },
    retry: { slug: "dark-theme", title: "Tema escuro" },
} as const;

// The question and the reports are what the fake executor of the API writes.
const FAKE_QUESTION = "Qual caminho a etapa deve seguir?";
const FAKE_RECOMMENDED_OPTION = "Seguir o plano";
const report = (command: string, result: "concluída" | "falhou") =>
    `Executor de teste: ${command} ${result}`;
const STAGE_COMMANDS = ["/analyze", "/develop", "/review", "/test", "/observe"];

// Every fake run takes 3 s and the screen polls every second, so five stages fit here.
const WALK_TIMEOUT = 90_000;
const FLOW_TEST_TIMEOUT = 180_000;

// Unique per run: the fake GitHub client caches repository permissions per login inside
// the API process, which outlives a single run of this file.
const BASE_36 = 36;
const suffix = Date.now().toString(BASE_36);
const accountFor = (role: string): EmulatorGithubAccount => ({
    email: `e2e-${role}-${suffix}@example.com`,
    displayName: `E2E ${role}`,
    screenName: `e2e-${role}-${suffix}`,
});
const owner = accountFor("owner");
const viewer = accountFor("viewer");

// sample-app can hold a single board per database, and only global.setup resets the
// emulators, so a second attempt would fail on the import and hide the real failure.
test.describe.configure({
    mode: "serial",
    retries: 0,
    timeout: FLOW_TEST_TIMEOUT,
});

let ownerPage: Page;
let viewerPage: Page;
let boardId: string;

async function signIn(page: Page, account: EmulatorGithubAccount) {
    await signInThroughEmulatorPopup(page, account);
    await expect(page).toHaveURL(`${APP_URL}/${LOCALE}/boards`);
}

async function triggerAnalysis(page: Page, title: string) {
    await cardActions(page, title).click();
    await page
        .getByRole("menuitem", {
            name: fill(cardCopy.moveTo, { column: ANALYSIS }),
        })
        .click();
    await page
        .getByRole("dialog")
        .getByRole("button", {
            name: fill(boardsCopy.trigger.confirm, { column: ANALYSIS }),
        })
        .click();
    await expect(page.getByRole("dialog")).toBeHidden();
}

test.beforeAll(async ({ browser }) => {
    ownerPage = await (await browser.newContext()).newPage();
    await signIn(ownerPage, owner);
});

test.afterAll(async () => {
    await ownerPage?.context().close();
    await viewerPage?.context().close();
});

test("the owner imports sample-app and sees the board.yml columns", async () => {
    const page = ownerPage;
    await page.goto(`/${LOCALE}/boards/new`);
    await page
        .getByRole("listitem")
        .filter({ hasText: SAMPLE_REPOSITORY })
        .getByRole("button", { name: boardsCopy.wizard.repository.choose })
        .click();
    await page
        .getByRole("button", { name: boardsCopy.wizard.footer.create })
        .click();

    await expect(page).toHaveURL(BOARD_URL);
    await expect(columnRegion(page, ANALYSIS)).toBeVisible();
    boardId = boardIdFromUrl(page.url());

    for (const column of [boardsCopy.board.columns.tasks, ...STAGE_COLUMNS]) {
        await expect(columnRegion(page, column)).toBeVisible();
    }

    await page
        .getByRole("button", { name: boardsCopy.board.sync })
        .first()
        .click();
    const tasks = columnRegion(page, boardsCopy.board.columns.tasks);
    for (const card of Object.values(CARDS)) {
        await expect(cardItem(tasks, card.title)).toBeVisible();
    }
});

test("the kanban fits the window on a desktop and on a small phone", async () => {
    const page = ownerPage;
    const columns = page
        .getByRole("region", { name: boardsCopy.board.columnsLabel })
        .getByRole("region");
    const desktop = page.viewportSize();

    for (const size of [
        { width: 1280, height: 720 },
        { width: 360, height: 640 },
    ]) {
        await page.setViewportSize(size);
        await expect(columns.first()).toBeVisible();
        await expect
            .poll(() =>
                page.evaluate(
                    () =>
                        document.documentElement.scrollHeight -
                        window.innerHeight
                )
            )
            .toBe(0);
        const heights = await columns.evaluateAll((elements) =>
            elements.map((element) =>
                Math.round(element.getBoundingClientRect().height)
            )
        );
        expect(new Set(heights).size).toBe(1);
    }

    if (desktop) {
        await page.setViewportSize(desktop);
    }
});

test("a card walks from Tarefas to Aguardando PR and the timeline reports each stage", async () => {
    const page = ownerPage;
    const { slug, title } = CARDS.happy;
    await triggerAnalysis(page, title);

    await expect(cardItem(columnRegion(page, WAITING_PR), title)).toBeVisible({
        timeout: WALK_TIMEOUT,
    });

    await page.goto(cardPath(boardId, slug));
    for (const command of STAGE_COMMANDS) {
        await expect(
            page.getByText(report(command, "concluída"), { exact: true })
        ).toBeVisible({ timeout: WALK_TIMEOUT });
    }
});

test("a question stops the stage and the answer resumes it", async () => {
    const page = ownerPage;
    const { slug, title } = CARDS.question;
    scriptOutcomes(boardId, slug, ["needs_input"]);
    await page.goto(boardPath(boardId));
    await triggerAnalysis(page, title);

    await page.goto(cardPath(boardId, slug));
    const questions = page.getByRole("region", {
        name: fill(questionsCopy.titleOne, { stage: ANALYSIS }),
    });
    await expect(questions.getByText(FAKE_QUESTION)).toBeVisible();
    await expect(
        questions.getByRole("radio", { name: FAKE_RECOMMENDED_OPTION })
    ).toBeChecked();

    await questions
        .getByRole("button", {
            name: fill(questionsCopy.submitAndResume, { column: ANALYSIS }),
        })
        .click();

    await expect(questions).toBeHidden();
    await expect(
        page.getByText(
            fill(timelineCopy.answered, { login: owner.screenName }),
            { exact: true }
        )
    ).toBeVisible();
    await expect(
        page.getByRole("link", { name: timelineCopy.questionAnswered })
    ).toBeVisible();
    await expect(
        page.getByText(report("/analyze", "concluída"), { exact: true })
    ).toBeVisible();
    await expect(
        page.getByText(report("/observe", "concluída"), { exact: true })
    ).toBeVisible({ timeout: WALK_TIMEOUT });
});

test("a viewer sees the board without the move menu", async ({ browser }) => {
    await ownerPage.goto(`${boardPath(boardId)}/settings?section=members`);
    await ownerPage
        .getByRole("textbox", { name: inviteCopy.login })
        .fill(viewer.screenName);
    await ownerPage.getByRole("combobox", { name: inviteCopy.role }).click();
    await ownerPage
        .getByRole("option", { name: boardsCopy.roles.viewer, exact: true })
        .click();
    await ownerPage.getByRole("button", { name: inviteCopy.submit }).click();
    await expect(
        ownerPage.getByText(
            fill(inviteCopy.success, { login: viewer.screenName })
        )
    ).toBeVisible();

    viewerPage = await (await browser.newContext()).newPage();
    await signIn(viewerPage, viewer);
    await viewerPage.goto(boardPath(boardId));
    await ownerPage.goto(boardPath(boardId));

    for (const card of Object.values(CARDS)) {
        await expect(cardItem(viewerPage, card.title)).toBeVisible();
        // The owner has the menu on the same cards, so its absence is the viewer's role.
        await expect(cardActions(ownerPage, card.title)).toBeVisible();
        await expect(cardActions(viewerPage, card.title)).toHaveCount(0);
    }
});

test("a failed stage shows its retry, hides the run controls from the viewer and then succeeds", async () => {
    const page = ownerPage;
    const { slug, title } = CARDS.retry;
    scriptOutcomes(boardId, slug, ["failed"]);
    await page.goto(boardPath(boardId));
    await triggerAnalysis(page, title);

    const retryBadge = messagePattern(
        fill(cardCopy.turn.retry, { when: cardCopy.turn.inSeconds })
    );
    const ownerCard = cardItem(columnRegion(page, ANALYSIS), title);
    await expect(ownerCard.getByText(retryBadge)).toBeVisible();
    const stop = fill(cardCopy.runActions.stopAria, { title });
    await expect(ownerCard.getByRole("button", { name: stop })).toBeVisible();

    await viewerPage.goto(cardPath(boardId, slug));
    await expect(viewerPage.getByText(retryBadge)).toBeVisible();
    await expect(viewerPage.getByRole("button", { name: stop })).toHaveCount(0);
    await expect(
        viewerPage.getByRole("button", {
            name: fill(cardCopy.runActions.rerunAria, { title }),
        })
    ).toHaveCount(0);

    releaseRetry(boardId, slug);

    await page.goto(cardPath(boardId, slug));
    await expect(
        page.getByText(report("/analyze", "falhou"), { exact: true })
    ).toBeVisible();
    await expect(
        page.getByText(report("/analyze", "concluída"), { exact: true })
    ).toBeVisible();
    await page.goto(boardPath(boardId));
    await expect(cardItem(page, title)).toBeVisible();
    await expect(cardItem(columnRegion(page, ANALYSIS), title)).toHaveCount(0, {
        timeout: WALK_TIMEOUT,
    });
});
