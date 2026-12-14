---
id: pr-preview-link
title: Link do deploy de preview da PR no card
status: done
value: médio
effort: P
audience: time
phase: 2
area: [apps/api, apps/app, packages/kanban-contract]
depends_on: []
contends_on: ["apps/api/(shared)/lib/pull-request/pull-request-webhook.ts"]
feature: pr-preview-link
updated: 2026-12-14
---

# Link do deploy de preview da PR no card

> **Resumo**
> - **O quê:** o card em Aguardando PR mostra o link do deploy de preview da PR e se ele está pronto, em andamento ou falhou.
> - **Por quê:** antes do merge, quem revisa quer abrir a mudança rodando; hoje precisa ir ao GitHub e caçar o comentário ou o deployment do provedor.
> - **Status:** `done` · valor médio · esforço P · time
> - **Próximo passo:** nenhum; entregue na branch `feat/pr-preview-link`

## Problema

O board leva o card até a PR e mostra os checks, mas o último passo de quem decide o merge é ver a mudança funcionando. Repositórios com Vercel, Netlify ou Cloudflare Pages já têm um preview por PR, e o provedor avisa o GitHub com um evento de deployment. O board ignora esse evento: o link fica só na página da PR. Para tela e fluxo visual, que é a maior parte do que o board entrega no `apps/app`, isso obriga a sair do board justamente na hora de aprovar.

## O que já existe no repo

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:25-31` — eventos tratados: `pull_request`, `pull_request_review`, `issue_comment`, `check_suite`, `status`; nenhum de deployment.
- `apps/api/(shared)/lib/pull-request/pull-request-head-checks.ts` — o card já guarda o resumo dos checks do head da PR; o deploy pode seguir o mesmo caminho, amarrado ao sha.
- `packages/kanban-contract/src/pullRequest.ts` — tipo da PR do card, onde o preview entraria.
- **Lacuna:** o board não assina nem lê `deployment_status`, e o card não tem onde mostrar um link de preview.

## Referências

- A Vercel avisa o GitHub de cada deploy com o evento `deployment_status`, por padrão — https://vercel.com/docs/git/vercel-for-github (consultado em 2026-12-10).
- O link do preview aparece em `deployment_status.target_url` no payload que a Vercel envia — https://www.github.com/hrdtbs/using-github-actions-and-vercel-for-e2e-screenshot-tests (consultado em 2026-12-10). A Checkly documenta o `environment_url` no mesmo evento — https://www.checklyhq.com/docs/cicd/github. O campo exato precisa ser conferido num payload real no `/analyze`.

## Proposta — corte de MVP

- [ ] O webhook trata `deployment_status` do head da PR de um card e guarda, por ambiente, estado e link (`environment_url`, com `target_url` como reserva).
- [ ] O card em Aguardando PR mostra o link do preview e o estado; um push novo na PR troca o link pelo do sha novo.
- [ ] Sem deployment no repositório, o card não mostra nada novo.

### Fora do corte

- Passar o link do preview ao `/test` para o QA rodar contra ele: pede decisão sobre credenciais e dados de teste no preview.
- Ler o link do comentário do bot do provedor quando não há evento de deployment.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | campo `preview` na PR do card |
| `packages/sdk` | campo no DTO da PR |
| `apps/api` | evento `deployment_status` no webhook; gravação ligada ao head sha |
| `apps/app` | link e selo de estado no detalhe e no card de Aguardando PR |
| Infra/env | assinar `Deployment status` no GitHub App e permissão `Deployments: Read-only` |

## Riscos e trade-offs

- Vários ambientes por PR (app e api em projetos separados): o corte mostra um link por ambiente, o que pode poluir o card. Limitar aos dois primeiros?
- Preview protegido por senha do provedor: o link abre a tela de login dele, e o board não tem como evitar.

## Sinais de pronto

- Numa PR com Vercel, o link aparece no card quando o deploy termina e muda depois de um push.

## Perguntas em aberto

- Mostrar o preview também na visão Lista, ou só no detalhe? — **recomendação:** só no detalhe e no card de Aguardando PR.
