# Handoff: link do deploy de preview da PR

Implementação do plano sem desvio de contrato. Nada foi commitado.

## Blueprint → arquivos

- Contrato (`packages/kanban-contract/src/pullRequest.ts`): tipo `PullRequestPreview`, campo `previews?` em `CardPullRequest`, evento `deployment_status`, helpers `safePreviewUrl`, `previewSummary`, `headPreviews`. `synchronize` zera `previews`; `applyPullRequestSnapshot` mantém só os da cabeça nova. Testes em `packages/kanban-contract/__tests__/pullRequest.test.ts`.
- SDK (`packages/sdk/src/types/board/card.ts`): `CardPullRequestDTO.previews` obrigatório, já filtrado pela cabeça.
- API: `deploymentStatusEventSchema` (`(shared)/validation/github-webhook.schema.ts`); `parseDeploymentStatus` e o evento em `PULL_REQUEST_WEBHOOK_EVENTS` (`(shared)/lib/pull-request/pull-request-webhook.ts`); `toPreview`, leitura, gravação e DTO em `(shared)/mappers/card.mapper.ts`; script do emulador `scripts/githubWebhookPayload.mjs` com `preview-pending|success|failure`. Testes: `pullRequestWebhook.test.ts`, `cardMapper.test.ts`, `githubWebhookScript.test.ts`.
- App: `PullRequestPreviews` em `boards/(components)/CardPullRequest.tsx` (o componente decide sozinho se aparece, para não estourar a complexidade de `PullRequestDetails`) e `PreviewLinks` em `BoardCardItem.tsx`. Testes em `apps/app/__tests__/cardPullRequest.test.tsx`; a fixture `pullRequest()` ganhou `previews: []`.
- i18n: `board.card.pullRequest.preview` e `cardDetail.pullRequest.previews` em `boards.ts`.
- Docs: `docs/board/ACCESS.md` e `kit/README.md` (permissão `Deployments: Read-only` e evento `Deployment status`).

## Contrato e raio de impacto

`CardPullRequestDTO` ganhou campo obrigatório: quem monta o DTO à mão precisa de `previews: []`. O typecheck do app apontou só a fixture de `cardPullRequest.test.tsx`. Consumidores: `CardPullRequest.tsx`, `BoardCardItem.tsx`.

## Códigos de erro

Nenhum novo. Payload inválido usa `GITHUB_WEBHOOK_PAYLOAD_INVALID`, que já tem texto em `apiErrors`.

## Desvios

- Pequenos: o fragmento repetido (ponto, rótulo, estado) do `PreviewLinks` virou uma variável `content` local. O ponto do card também pulsa em `pending` (`motion-safe`), como no detalhe.
- As skills de design (hallmark, frontend-design, ui-ux-pro-max, anti-ui-slop, emil-design-eng) não foram invocadas: a tela segue o desenho do plano, que reaproveita classes e tokens dos vizinhos (lista de checks e `PullRequestLine`). Estados cobertos no código: sem preview (nada), pendente, pronto, falhou, sem link (nome em texto), vários (+N).

## Pendências e decisões em aberto

Nenhuma decisão nova. D1 a D10 do plano seguidas. Pendências de infra continuam as do plano (evento `Deployment status` e `Deployments: Read-only` no GitHub App); não foram escritas em `docs/PRE-PRODUCTION.md`.

## Validação (comandos rodados)

- `pnpm --filter app typecheck`, `pnpm --filter api typecheck`, `pnpm --filter @repo/kanban-contract typecheck`, `pnpm --filter @repo/sdk typecheck`, `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: limpo (depois de `pnpm fix`).
- `pnpm --filter @repo/kanban-contract test`: 797 testes passam. `pnpm --filter api test`: 2457 passam. `pnpm --filter app test`: 1870 passam.
- Cobertura de `apiErrors`: não rodada, porque não há `error.code` novo.

## A verificar no /test

Nada abaixo foi medido por mim em navegador nem contra o GitHub.

- Fluxos 1 a 7 da §8 do plano com o script `pnpm --filter api github-webhook <boardId> <slug> preview-*` (card sem preview igual ao anterior; pendente; pronto com link e `target`/`rel` no DOM; segundo e terceiro ambiente com `+1`; `synchronize` escondendo o link; Lista inalterada).
- Tema claro e escuro e 375 px: contraste do ponto e truncamento do nome longo no card.
- Arrastar o card pelo link não arrasta o link (`draggable={false}` testado só como atributo).
- Payload real de `deployment_status` (o formato veio do schema REST do lockfile): se houver repositório com Vercel no App de dev, registrar os campos.
- Entrega repetida (`X-GitHub-Delivery`) responde `repeated: true`: pela rota, não coberta por teste novo.

## Lacunas de teste conhecidas

Sem teste de rota que passe um `deployment_status` pela assinatura e pela deduplicação; o parser e o handler estão cobertos com repositório em memória.
