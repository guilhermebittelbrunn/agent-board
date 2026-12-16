import { getDictionary } from "@repo/internationalization/client";
import { NOTIFICATION_TYPES } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    describeNotification,
    notificationHref,
    notificationLevel,
} from "@/shared/lib/notifications";

const { dictionary } = getDictionary();
const notificationsCopy = dictionary.apps.app.shared.notifications;
const accountNotificationsCopy =
    dictionary.apps.app.pages.common.account.notifications;

const FULL_PARAMS = {
    boardId: "b1",
    boardName: "agent-board",
    cardSlug: "login",
    cardTitle: "Login pelo GitHub",
    stageKey: "develop",
    stageTitle: "Desenvolvimento",
    toStageTitle: "Revisão",
    toLane: "stage",
    attempt: 2,
    maxAttempts: 3,
    prNumber: 42,
    checkName: "GitHub Actions",
    discoveryId: "d1",
    proposals: 5,
    cycleId: "c1",
    done: 2,
    total: 3,
    failed: false,
};

const PLACEHOLDER = /\{\w+\}/;

describe("describeNotification", () => {
    it("tem no dicionário exatamente os tipos que o SDK declara", () => {
        expect(Object.keys(notificationsCopy.types).sort()).toEqual(
            [...NOTIFICATION_TYPES].sort()
        );
        expect(Object.keys(accountNotificationsCopy.types).sort()).toEqual(
            [...NOTIFICATION_TYPES].sort()
        );
    });

    it.each(NOTIFICATION_TYPES)(
        "interpola todos os valores do tipo %s",
        (type) => {
            const { title, body } = describeNotification(notificationsCopy, {
                type,
                params: FULL_PARAMS,
            });

            expect(title).not.toMatch(PLACEHOLDER);
            expect(body).not.toMatch(PLACEHOLDER);
        }
    );

    it("usa o texto de falha quando a descoberta não concluiu", () => {
        const { body } = describeNotification(notificationsCopy, {
            type: "discovery_finished",
            params: { ...FULL_PARAMS, failed: true },
        });

        expect(body).toBe(
            notificationsCopy.types.discovery_finished.failedBody.replace(
                "{boardName}",
                "agent-board"
            )
        );
    });

    it("dá nome à coluna de destino fora das etapas pelo dicionário", () => {
        const { body } = describeNotification(notificationsCopy, {
            type: "card_moved",
            params: { ...FULL_PARAMS, toStageTitle: null, toLane: "done" },
        });

        expect(body).toContain(notificationsCopy.lanes.done);
    });

    it("nomeia o runner de quem disparou no aviso de runner fora do ar", () => {
        const { title, body } = describeNotification(notificationsCopy, {
            type: "runner_offline",
            params: { ...FULL_PARAMS, runnerName: "macbook" },
        });

        expect(title).toBe(notificationsCopy.types.runner_offline.title);
        expect(body).toContain("Suba macbook com agent-board-runner start");
        expect(body).toContain("agent-board-runner service install");
    });

    it("usa o texto genérico quando quem disparou não tem runner", () => {
        const { body } = describeNotification(notificationsCopy, {
            type: "runner_offline",
            params: { ...FULL_PARAMS, runnerName: null },
        });

        expect(body).toContain(`Suba ${notificationsCopy.unknownRunner} com`);
    });

    it("cai no texto genérico para um tipo desconhecido", () => {
        expect(
            describeNotification(notificationsCopy, {
                type: "welcome",
                params: {},
            })
        ).toEqual(notificationsCopy.fallback);
    });
});

describe("base_checks_failed", () => {
    it("nomeia a PR, o card e o check sem atribuir o CI ao card", () => {
        const { title, body } = describeNotification(notificationsCopy, {
            type: "base_checks_failed",
            params: FULL_PARAMS,
        });

        expect(title).toBe(notificationsCopy.types.base_checks_failed.title);
        expect(body).toContain("PR #42");
        expect(body).toContain("Login pelo GitHub");
        expect(body).toContain("GitHub Actions");
        expect(body).toContain("agent-board");
        expect(body).not.toContain("falhou na base");
        expect(notificationLevel("base_checks_failed")).toBe("error");
    });
});

describe("cycle_schedule_failed", () => {
    it("usa o texto de perda do dono quando a agenda foi desligada", () => {
        const refused = describeNotification(notificationsCopy, {
            type: "cycle_schedule_failed",
            params: { ...FULL_PARAMS, reason: "refused", ownerLogin: "octo" },
        });
        const lost = describeNotification(notificationsCopy, {
            type: "cycle_schedule_failed",
            params: {
                ...FULL_PARAMS,
                reason: "owner_lost",
                ownerLogin: "octo",
            },
        });

        expect(refused.body).toContain("não começou");
        expect(lost.body).toContain("@octo perdeu o papel");
        expect(notificationLevel("cycle_schedule_failed")).toBe("warning");
    });
});

describe("notificationHref", () => {
    it.each([
        ["stage_failed", "/pt-br/boards/b1/cards/login"],
        ["runner_offline", "/pt-br/boards/b1/cards/login"],
        ["pr_conflict", "/pt-br/boards/b1/cards/login"],
        ["discovery_finished", "/pt-br/boards/b1/discoveries/d1"],
        ["cycle_finished", "/pt-br/boards/b1/cycles/c1"],
        ["cycle_schedule_failed", "/pt-br/boards/b1/settings"],
    ])("leva %s para %s", (type, href) => {
        expect(notificationHref("pt-br", { type, params: FULL_PARAMS })).toBe(
            href
        );
    });

    it("não monta link sem o board", () => {
        expect(
            notificationHref("pt-br", { type: "stage_failed", params: {} })
        ).toBeNull();
    });

    it("escapa os ids que vão no caminho", () => {
        expect(
            notificationHref("pt-br", {
                type: "stage_failed",
                params: { boardId: "a/b", cardSlug: "x?y" },
            })
        ).toBe("/pt-br/boards/a%2Fb/cards/x%3Fy");
    });
});

describe("notificationLevel", () => {
    it("trata falha como erro e o desconhecido como informação", () => {
        expect(notificationLevel("stage_failed")).toBe("error");
        expect(notificationLevel("pr_conflict")).toBe("warning");
        expect(notificationLevel("runner_offline")).toBe("warning");
        expect(notificationLevel("welcome")).toBe("info");
    });
});
