import type { ProposeSpecInput } from "@repo/kanban-contract";
import { FAKE_RUN_DURATION_MS } from "./fake-executor";

type FakeSeed = {
    slug: string;
    title: string;
    summary: string;
    value: ProposeSpecInput["value"];
    effort: ProposeSpecInput["effort"];
    dependsOn?: string[];
    web?: boolean;
};

const SEEDS: FakeSeed[] = [
    {
        slug: "runner-resume",
        title: "Retomar a etapa quando o runner cai",
        summary:
            "Se o runner perde a conexão no meio de uma etapa, o card fica rodando até o tempo limite.",
        value: "high",
        effort: "medium",
        dependsOn: ["local-runner"],
        web: true,
    },
    {
        slug: "card-search",
        title: "Busca de cards por texto",
        summary:
            "Achar um card pelo título ou pelo conteúdo da spec sem rolar o board inteiro.",
        value: "medium",
        effort: "small",
        web: true,
    },
    {
        slug: "board-activity-digest",
        title: "Resumo diário da atividade do board",
        summary:
            "Um resumo do que andou, falhou e está esperando resposta, para abrir o dia sem varrer as colunas.",
        value: "medium",
        effort: "medium",
        web: true,
    },
    {
        slug: "stage-cost-report",
        title: "Custo por etapa em cada card",
        summary:
            "Mostrar quanto cada etapa gastou em turnos e tempo, para achar o que está caro.",
        value: "high",
        effort: "large",
    },
    {
        slug: "card-templates",
        title: "Modelos de pedido para novos rascunhos",
        summary:
            "Começar um rascunho a partir de um modelo, em vez de uma página em branco.",
        value: "low",
        effort: "small",
    },
    {
        slug: "failure-triage",
        title: "Triagem das etapas que falharam",
        summary:
            "Agrupar as falhas por motivo e oferecer rodar de novo as que valem a pena.",
        value: "medium",
        effort: "medium",
    },
    {
        slug: "member-invite-links",
        title: "Convite por link para membros",
        summary:
            "Convidar alguém ao board com um link, sem pedir o login do GitHub antes.",
        value: "low",
        effort: "medium",
    },
    {
        slug: "pr-checklist",
        title: "Checklist de revisão na descrição da PR",
        summary:
            "Levar para a PR o que a revisão e o teste conferiram, em forma de checklist.",
        value: "medium",
        effort: "small",
    },
    {
        slug: "spec-diff-view",
        title: "Diferença entre a spec aprovada e a atual",
        summary:
            "Mostrar o que mudou na spec desde a aprovação, quando o agente a reescreve.",
        value: "medium",
        effort: "large",
    },
    {
        slug: "runner-health-check",
        title: "Diagnóstico do runner antes da primeira etapa",
        summary:
            "Conferir se o runner acha o claude, o git e o repositório antes de aceitar trabalho.",
        value: "high",
        effort: "small",
    },
];

function toProposal(seed: FakeSeed): ProposeSpecInput {
    return {
        discoveryId: "",
        slug: seed.slug,
        title: seed.title,
        summary: seed.summary,
        specMarkdown: [
            "---",
            `id: ${seed.slug}`,
            "status: proposed",
            "---",
            "",
            `# ${seed.title}`,
            "",
            seed.summary,
        ].join("\n"),
        value: seed.value,
        effort: seed.effort,
        dependsOn: seed.dependsOn ?? [],
        evidence: [
            {
                kind: "code",
                text: "O comportamento atual está neste ponto do código.",
                ref: "apps/api/(shared)/lib/orchestrator/orchestrator.ts:1",
                sources: [],
            },
            ...(seed.web
                ? [
                      {
                          kind: "web" as const,
                          text: "Ferramentas parecidas oferecem algo do tipo.",
                          ref: null,
                          sources: [`https://example.com/${seed.slug}`],
                      },
                  ]
                : []),
        ],
    };
}

/** Ten valid proposals, in a fixed order, for the test executor to send. */
export const FAKE_DISCOVERY_PROPOSALS: ProposeSpecInput[] =
    SEEDS.map(toProposal);

export function isFakeDiscoveryDue(
    startedAt: string | null,
    now: Date
): boolean {
    return (
        startedAt !== null &&
        now.getTime() - Date.parse(startedAt) >= FAKE_RUN_DURATION_MS
    );
}

export const FAKE_AUDIT_REPORT = [
    "## Auditoria do backlog",
    "",
    "Execução de teste: nenhuma spec foi lida e nada foi alterado no repositório.",
].join("\n");
