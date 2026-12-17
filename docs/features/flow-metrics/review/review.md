# Revisão: números do fluxo (`flow-metrics`)

Escopo: `git diff origin/main...HEAD` na branch `feat/flow-metrics` (44 arquivos: contrato, SDK, API, app,
i18n, índices e docs), mais as correções desta revisão, que ficaram no working tree.

## Branch

- `feat/flow-metrics`, nomeada pelo board (modo board). Reutilizada, sem renomear e sem criar outra. Base
  `main`, já mergeada.
- Não é protegida.
- Regex do padrão de `git-commits.md`: passou (`branch OK: feat/flow-metrics`, forma sem prefixo de projeto,
  aceita para mudança em vários apps).

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `packages/kanban-contract/src/flowMetrics.ts:63` | "Chegaram a Aguardando PR" contava qualquer run da etapa de PR que não fosse `pr_comment`, `pr_conflict` ou `pr_checks`. A nova tentativa de um `/mediate` que falhou sai com `trigger: "retry"` (`apps/api/(shared)/lib/orchestrator/decide.ts:603`), e o mesmo vale para `usage_limit`, `rerun` e `answer`. Um card que chegou à PR três semanas atrás voltava a contar nesta semana. | Corrigido: o conjunto passou a se chamar `SAME_STAGE_TRIGGERS` e inclui `retry`, `usage_limit`, `rerun` e `answer`. Conta como chegada só a run que trouxe o card para a etapa (`drag`, `transition`, `cycle`, `approve`). Desvio da definição do plano, registrado abaixo. |
| `apps/api/(shared)/lib/flow-metrics.ts` (sem rate limit) | Cada chamada lê até cerca de 2.550 documentos, e o fuso vai na query. Um membro `view` que varie `timeZone` e `period` fura o cache do cliente e consome a cota de leitura do Firestore do dono do board. Não há quebra de acesso: quem chama já é membro. | Sem mudança. O plano aceitou o risco ("Sem rate limit novo. O custo de uma chamada tem teto"). Fica registrado para o gatilho de 80% da cota em `PRE-PRODUCTION.md`. |

### 🟢 Sugestão / nit

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `packages/kanban-contract/src/flowMetrics.ts:75`, `:336` | `zonedDateKey` criava um `Intl.DateTimeFormat` por registro. Medido no Node local: 3.000 chamadas levam cerca de 120 ms construindo o formatter a cada vez e 2 ms com um formatter só. | Corrigido: `dateKeyFormatter(timeZone)` é criado uma vez em `computeFlowMetrics`. `zonedDateKey` continua exportado com a mesma assinatura. |
| `apps/app/.../boards/(components)/FlowMetricsSummary.tsx:32` | Board sem etapa de PR mostrava o rótulo "Chegaram a " com a coluna vazia. | Corrigido: rótulo `metrics.summary.reachedPullRequestFallback` ("Chegaram à PR") quando não há coluna. |
| `apps/app/.../boards/(components)/FlowMetricsSummary.tsx:40` | O valor `"—"` era string literal no JSX (regra de ouro 2). | Corrigido: chave `metrics.summary.noValue`. |
| `apps/app/.../boards/(components)/flowMetricsRows.ts:99`, `:108` | `isFlowMetricsEmpty` ignorava `reachedPullRequest` e `retries`. Um período só com chegada à PR, ou só com novas tentativas que pararam em `needs_input`, mostrava "Nada passou pelo board neste período." ao lado de um número diferente de zero. | Corrigido: as duas contagens entram na condição. |
| `apps/api/(shared)/lib/flow-metrics.ts:58` | Runs de descoberta ocupam o teto de 1000 da consulta de runs e só são descartadas no cálculo. Num board com muita descoberta, o aviso de `truncated` aparece mesmo com as runs de card completas, e as runs de card mais antigas podem ficar de fora. | Sem mudança. Filtrar `kind == "card"` na consulta deixaria de fora documentos antigos sem `kind` (o mapper assume `card`, `run.mapper.ts:177`) e pediria outro índice. O aviso de teto cobre o caso. |
| `apps/api/(shared)/repositories/card-event.repository.ts:88` | Quando a consulta bate no teto, os dias mais antigos somem primeiro e contam como "dias sem intervenção". | Sem mudança. O aviso `truncated` já diz que os números podem estar abaixo do real. Reavaliar se `truncated` aparecer no uso real. |
| `apps/app/.../[id]/metrics/BoardMetricsClient.tsx:152` | Trocar o período monta `?period=N` do zero e descarta outros parâmetros. A página não usa outro parâmetro hoje. | Sem mudança. |
| `FlowMetricsSummary.tsx`, `FlowMetricsTables.tsx` | Contagens com `String(n)` em vez de `Intl.NumberFormat`. Só faz diferença acima de 999. | Sem mudança. |

Achados da revisão automática que não procedem:

- "Arrastar um card dentro de Concluído regrava `movedAt`": a rota de mover devolve o card sem gravar quando a
  raia não muda (`decideCardMove`, `apps/api/(shared)/lib/card-move.ts:39`, e o `if (decision.unchanged)` da
  rota `move`).
- "Apagar um ciclo tira a intervenção depois do fato": não existe caminho que grave `deletedAt` num ciclo.

### ✅ OK

- Rota `GET /boards/:id/metrics` com `export const GET = requireBoardApi("view", …)`. O guard resolve o papel
  efetivo e responde 404 a quem não é membro antes do handler. As quatro consultas filtram por
  `ctx.board.id`, nunca por id vindo do cliente.
- Validação na borda com Zod: `period` só 7 ou 30, padrão 7; `timeZone` até 64 caracteres e válido no `Intl`,
  padrão `UTC`. Falha responde 400 `VALIDATION_FAILED`.
- Erro de índice ausente vira 503 `FLOW_METRICS_INDEX_MISSING`, com copy em `apiErrors`. Outros erros sobem
  para o tratamento padrão, sem stack trace na resposta.
- A resposta só carrega contagens, chaves de etapa e motivos de fim. Nenhum login, id de pessoa ou texto de
  card.
- Os três índices compostos de `firestore.indexes.json` batem com as consultas, em campos e direção:
  `run (boardId ASC, finishedAt DESC)`, `cardEvent (boardId ASC, type ASC, createdAt DESC)` (o `in` em `type`
  conta como igualdade) e `card (boardId ASC, lane ASC, movedAt DESC)`. `finishedAt`, `createdAt` e `movedAt`
  são gravados como `Date` em todos os pontos de escrita, então a comparação com `since` é entre `Timestamp`.
- O TTL de eventos de pessoa é de 180 dias (`BOARD_ACTIVITY_RETENTION_DAYS`), acima do período máximo de 30.
- Cálculo do dia: os dias do período saem da data local de hoje no fuso pedido, e cada registro entra pela
  data local. A janela de consulta `now - (período + 1) dias` cobre o primeiro dia em qualquer fuso, com folga
  para horário de verão.
- Intervenções: `CARD_ACTION_GROUP` é um `Record<CardAction, …>`, então ação nova não compila sem
  classificação. Respostas e aprovações contam à parte, e ciclo iniciado à mão conta como intervenção, como
  respondido no board.
- Falhas por etapa e motivo contam só `outcome == "failed"`, com `endReason` nulo como `agent`. Run parada tem
  `outcome: null` e não vira falha. O tempo médio usa só runs com sucesso e duração conhecida.
- `runDurationMs` saiu do mapper para `@repo/kanban-contract/src/run.ts` com a mesma regra. O único outro
  consumidor é `toCardRunDTO`, cujo comportamento não muda.
- SDK: `BoardMetricsActions` registrada no `Client`, erro propagado cru, `BoardFlowMetricsDTO` é alias do tipo
  do contrato. A mudança no SDK só acrescenta; nenhum consumidor existente muda.
- App: prefetch no RSC com a mesma `queryKey` do hook, `getServerApiClient` no servidor,
  `useAuthorizedQuery` com `enabled`, `loading.tsx` com `PageSkeleton`, título registrado em
  `PANEL_PAGE_TITLES`, `notFoundIfMissing` depois do prefetch. Toda copy vem do dicionário.
- UI por leitura (`web-design-guidelines`): `h1` no `PageHeader` e `h2` por tabela, `aria-label` no
  `ToggleGroup` e no resumo, `tabular-nums` nos números, `min-w-0` nos cartões, datas com `Intl`. O fuso
  inicial do provider é o mesmo do servidor, então as datas não divergem na hidratação.
- `review-animations`: o diff não tem animação nem transição. Não se aplica.
- Segurança (`security-audit`, modo guidance): nenhum achado confirmado. A única superfície é a rota nova, e o
  guard e o escopo por board se mantêm.

### 👁 Verificar no `/test`

1. **Chegada a Aguardando PR com a regra nova.** Com o `fake-executor`, levar um card até a etapa `pr`
   (transição depois do teste): +1. Depois, provocar uma falha seguida de nova tentativa automática na mesma
   etapa (ou "Rodar de novo"): o número continua 1. Se só der para provar no unitário, adicionar ao
   `flowMetrics.test.ts` uma run `pr` com `trigger: "retry"` de outro card, que não pode contar.
2. **As quatro consultas contra o Firestore (emulador).** É a afirmação de maior risco: o handoff não executou
   nenhuma delas. Medir que a combinação `in` + intervalo + `orderBy` roda, que run ativa (`finishedAt: null`)
   fica de fora, que `limit` corta pelos mais recentes e que card apagado em Concluído sai da conta. O índice
   composto só se prova em produção (`PRE-PRODUCTION.md`).
3. **Fuso na primeira visita.** Sem o cookie `x-timezone`, o servidor calcula em UTC e o cliente refaz no fuso
   do navegador. Repro: apagar o cookie, abrir `/boards/<id>/metrics` e contar no Network as chamadas a
   `/metrics` (no máximo 2, a segunda com `timeZone=<fuso do navegador>`).
4. **Contas ponta a ponta** (item 3 do handoff): disparo soma em "Etapas disparadas à mão"; falha seguida de
   sucesso dá 1 falha, "1 de 1" e tempo médio; responder soma em respostas e não em intervenções; mover para
   Concluído soma em Concluídas e em movimentos; dias sem intervenção "6 de 7".
5. **Período na URL.** Trocar para 30 dias muda para `?period=30` sem rolar a página e sobrevive ao recarregar;
   `?period=14` abre em 7. Durante a troca o corpo vira o painel de carregamento com o cabeçalho fixo: conferir
   que isso não pisca de forma incômoda.
6. **Papéis.** Viewer vê a página inteira; quem não é membro recebe 404 (`curl -i` com o cookie de outra conta).
7. **Navegação.** "Números" no cabeçalho e no menu móvel (390 px), com `aria-current="page"` na página.
8. **Visual.** Vazio, cheio, `truncated` (pode exigir mock), board sem etapa de PR (rótulo "Chegaram à PR" com
   "—"), light, dark e 390 px com as tabelas rolando dentro da própria caixa.

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| Teste de emulador das consultas (`flowMetricsQueries.emulator.test.ts`), pendente por falta de JDK 21 | Continua aberta. É do `/test`. |
| Teste de componente para `FlowMetricsSummary`, `FlowMetricsTables` e `BoardMetricsClient` | Continua aberta, prioridade baixa: a lógica testável está em `flowMetricsRows.ts`. O rótulo sem etapa de PR, corrigido aqui, é o caso que valeria cobrir. |
| `reachedPullRequest` ignorando `retry`, `usage_limit`, `rerun` e `answer` | Nova. O teste atual continua passando por coincidência (o card com `retry` também tem a run de chegada). Falta um caso com `retry` sozinho num card. |
| `isFlowMetricsEmpty` com `reachedPullRequest` ou `retries` diferente de zero | Nova. Os casos atuais não cobrem as duas condições acrescentadas. |

## Desvio do plano

O plano definia a chegada a Aguardando PR como "runs da etapa com `pullRequest` terminadas no período, sem os
gatilhos de acompanhamento da PR". A revisão acrescentou à exclusão os gatilhos que repetem a etapa em que o
card já está (`retry`, `usage_limit`, `rerun`, `answer`), porque a nova tentativa de um `/mediate` sai com
`retry` e contava o card de novo.

## Decisões tomadas sem pergunta (modo board)

- Excluir `retry`, `usage_limit`, `rerun` e `answer` da chegada à PR. Recomendação técnica clara: sem isso, a
  mesma PR conta em semanas diferentes.
- Não filtrar `kind == "card"` na consulta de runs, para não perder documentos antigos sem `kind` nem pedir
  índice novo.
- Manter a rota sem rate limit, como o plano decidiu.

## Decisões em aberto

Nenhuma.

## Gates estáticos

- `pnpm turbo run typecheck` em `@repo/kanban-contract`, `@repo/sdk`, `api`, `app` e
  `@repo/internationalization`: 5 de 5 sem erro.
- `pnpm check`: 1379 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 2 de 2 passando.
- Suíte de testes não rodada aqui (é do `/test`).

## Plano de commits

1. `fix(kanban-contract): count only entry runs as pull request arrivals` (leva junto o formatter único
   de data, no mesmo arquivo):
   `packages/kanban-contract/src/flowMetrics.ts`
2. `fix(app): label and empty state of the board numbers page`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowMetricsSummary.tsx`,
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/flowMetricsRows.ts`
3. `fix(internationalization): add fallback copy for the board numbers summary`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
4. `docs(features): flow-metrics review`:
   `docs/features/flow-metrics/review/review.md`, `docs/features/flow-metrics/STATE.md`

O commit 2 depende das chaves do commit 3 para compilar. A ordem segue a regra do repositório (app antes de
i18n); se cada commit precisar compilar sozinho, inverter 2 e 3.

## Commits realizados

O app e o i18n trocaram de ordem em relação ao plano, para que cada commit compile sozinho.

- `f339ee33` fix(kanban-contract): count only entry runs as pull request arrivals
- `c232fbec` fix(internationalization): add fallback copy for the board numbers summary
- `58f65e7a` fix(app): label and empty state of the board numbers page
- `docs(features): flow-metrics review` (este arquivo e o `STATE.md`)

Antes dos commits, os testes de `@repo/kanban-contract` (554) e `flowMetricsRows` (6) passaram. Os commits
foram enviados para `origin/feat/flow-metrics` no fim da etapa.
