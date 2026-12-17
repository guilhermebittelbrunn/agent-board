# Revisão: fluxo em ordem, sem pular etapa

Revisão em modo board do diff `origin/main...HEAD` (31 arquivos, 9 commits do `/analyze` e do `/develop`),
contra `docs/review-checklist.md`, com `security-audit` em modo guidance e `web-design-guidelines` +
`review-animations` por leitura na parte de UI. Nada é bloqueante e a etapa não pede reimplementação.

## Branch

- `feat/sequential-flow`, reutilizada. O nome vem do `branchPattern` do board e a base é `main`
  (já com `origin/main` incorporado, sem conflito).
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK`). Nada foi renomeado nem criado.

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `packages/internationalization/translations/packages/shared/utils.ts:120` | A copy de `CARD_STAGE_OUT_OF_ORDER` dizia "Termine a etapa atual antes de seguir". Dois dos três casos de recusa não têm etapa atual para terminar: o card em Tarefas indo para a terceira coluna, e o card que já terminou a etapa do meio com sucesso e vai para Concluído. | Corrigida para "Este card ainda não pode ir para essa coluna: as etapas anteriores a ela precisam terminar antes. Voltar para uma etapa anterior continua livre." |
| 🟡 | `apps/app/.../boards/(components)/BoardColumn.tsx:53` | O motivo "Termine {coluna} antes" trocava o subtítulo da coluna por um texto sem `truncate`, ao contrário dos outros subtítulos. Com nome de etapa longo e coluna estreita, a linha quebraria no meio do arraste, empurrando o corpo da coluna e o alvo do drop. | Texto em `<span className="truncate">` com `title` (o motivo inteiro aparece ao passar o mouse) e `min-w-0` no contêiner. |
| 🟢 | `apps/app/.../boards/(components)/BoardColumn.tsx:198` | O corpo da coluna com cards esmaece em 150 ms, mas o estado vazio passava a `opacity-40` sem transição. As duas colunas bloqueadas apagavam em ritmos diferentes no mesmo arraste. | Mesma `transition-opacity duration-150 ease-(--ease-out)` no estado vazio. |
| 🟢 | `apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:36-56` | `decideCardMove` decide sobre a leitura fora da transação, e `cardRepository.move` reconfere só rascunho e run ativa. Uma mudança de etapa sempre traz run ativa, então a janela é teórica. O padrão já existia antes da feature. | Registrado, sem mudança. |
| ✅ | `packages/kanban-contract/src/cardFlow.ts` | A regra é pura, vive só no contrato e é usada pela API (`decide.ts`, `card-move.ts`) e pelo app (`moveRefusal.ts`, `CardMoveMenu.tsx`). `free` devolve `null` antes de tudo. Config salva sem `flow` cai em `sequential` (o mapper do board também reparseia e preenche o padrão). | Nada a fazer. |
| ✅ | `apps/api/(shared)/lib/orchestrator/decide.ts:208,243` | A ordem só vale para `trigger` ausente (rota `runs`) ou `drag`. Ciclo, `answer`, `pr_comment`/`pr_conflict`/`pr_checks`, `retry`, `usage_limit` e `discard` passam direto. "Rodar de novo" e aprovar são a mesma etapa (`target <= reach`), nunca recusados. | Nada a fazer. |
| ✅ | `apps/api/(shared)/validation/run.schema.ts:22` | O corpo de `POST .../runs` não aceita `trigger`: a pessoa não consegue se passar por ciclo ou descarte para pular a regra. | Nada a fazer. |
| ✅ | `drafts/route.ts:85`, `discovery-accept.ts:118` | Disparam a etapa `spec` com `drag`, mas o card está em `drafts`, fora da ordem (`reachOf` devolve `null`). Não quebram. | Nada a fazer. |
| ✅ | `apps/app/.../BoardColumns.tsx` | Coluna bloqueada não chama `preventDefault` no `dragover` e o `drop` reconfere `moveRefusalOf`. O menu "Mover" filtra pelo mesmo `stageOrderRefusal`. Texto vem do dicionário (`board.columns.outOfOrder`), sem string solta. | Nada a fazer. |
| ✅ | `docs/board/ARCHITECTURE.md`, `docs/board/IMPORT.md`, `kit/.kanban/board.yml` | `flow.order` documentado com padrão, efeito e as exceções. | Nada a fazer. |

### Segurança (`security-audit`, guidance)

A fronteira é a pessoa com papel `trigger` (rota `runs`) ou `prioritize` (rota `move`) pedindo um movimento.
Os dois guards (`requireBoardApi`) ficaram como estavam. A regra roda no servidor sobre `ctx.board.config`,
nunca sobre config vinda do cliente, e o tipo do gatilho é decidido no servidor. As colunas apagadas no app
são só conforto de interface. Os caminhos que ignoram a ordem são todos disparados pelo próprio board, e o
`stageKey` deles vem do card ou de eventos gravados (`cycleReturnStageKey`), não da requisição. Não
encontrei achado de segurança.

### UI (`web-design-guidelines` + `review-animations`)

- O motivo fica visível como texto no cabeçalho da coluna, dentro da `section` rotulada. O plano trocou o
  tooltip por texto (D7) porque o arraste nativo não dispara hover, e isso também serve ao leitor de tela.
- O ícone de cadeado tem `aria-hidden`. Quem usa teclado move pelo menu, que já só lista destinos válidos.
- A única animação é a opacidade a 150 ms com `--ease-out`, dentro do padrão (menos de 300 ms, só
  `opacity`, transição interrompível). Esmaecer opacidade não precisa de tratamento para
  `prefers-reduced-motion`.

## Correções aplicadas

- `apps/app/.../boards/(components)/BoardColumn.tsx`: motivo da coluna bloqueada truncado, com `title`;
  transição de opacidade também no estado vazio.
- `packages/internationalization/translations/packages/shared/utils.ts`: copy de
  `apiErrors.CARD_STAGE_OUT_OF_ORDER` vale para card em Tarefas, numa etapa e indo para Concluído.

## Raio de impacto

- `@repo/kanban-contract` ganhou `flow` no `boardConfigSchema` (com `prefault`) e o módulo `cardFlow`. O
  `apps/runner` importa o contrato, mas não lê `flow` nem a regra nova, e o campo é aditivo com padrão.
- `decideCardMove` ganhou o terceiro argumento `config`. O único chamador é a rota `move`.
- `BoardColumns`, `BoardListView` e `CardMoveMenu` passaram a exigir `config`. Os dois chamadores são do
  `BoardClient`, e os testes de componente foram atualizados.
- Mudança de comportamento para todo board existente, este incluído: sem `flow` no `board.yml`, vale
  `sequential`. É o que a spec decidiu.

## Verificar no `/test`

1. Arraste real de Tarefas para a terceira coluna: cursor "não permitido", drop sem efeito e coluna com
   "Termine {primeira etapa} antes". Repro: board do emulador com `sequential`, arrastar um card pronto.
2. `POST /boards/:id/cards/:slug/runs` com `stageKey` fora de ordem volta 409 `CARD_STAGE_OUT_OF_ORDER` e
   não cria run. Repro: `pnpm stack:run` e chamada pela sessão do emulador, com o card em Tarefas e
   `stageKey` da segunda etapa. Conferir em seguida que `runs` do card continua vazio.
3. `POST .../move` para Concluído a partir de uma etapa do meio volta 409 com o mesmo código.
4. Toast com a copy nova quando a API recusa porque o poll mudou o card entre o arraste e o drop. Repro:
   abrir o board em duas abas, levar o card para trás numa e arrastar adiante na outra antes do poll.
5. Contraste de "Termine … antes" (`text-muted-foreground`) sobre o cabeçalho colorido das colunas, nos
   temas claro e escuro, e a leitura do corpo em `opacity-40`.
6. Nome de etapa longo numa coluna estreita: o motivo trunca em uma linha e mostra o texto inteiro no
   `title`.
7. Menu "Mover" em 390 px, na lista e no kanban, só com destinos válidos.
8. Descarte com `discard.via` num card no meio do fluxo chega à etapa de registro sem recusa. Já coberto por
   `planTrigger` em `orchestratorDecide.test.ts` (card em Tarefas indo para `develop` com `discard`); falta
   ver pela rota `.../discard`.
9. `flow.order: free` no `board.yml` do emulador: arrastar de Tarefas para qualquer coluna dispara a etapa.

## Lacunas de teste

- Teste de rota para `runs` e `move` com `CARD_STAGE_OUT_OF_ORDER`: continua aberta. Hoje só
  `decideTrigger`, `planTrigger` e `decideCardMove` cobrem a recusa.
- E2E `boardFlow.spec.ts` não rodado: continua aberta. O fluxo crítico (Tarefas para a primeira etapa)
  segue permitido pela regra, então não se espera quebra.
- Nenhuma lacuna nova vem das correções desta revisão. O teste `boardColumnsMove.test.tsx:186` procura
  "Termine Análise antes" por texto, e o texto agora está no `span` interno, sem irmão de texto. A suíte não
  foi rodada aqui.

## Decisões tomadas sem perguntar

- Reescrever a copy de `CARD_STAGE_OUT_OF_ORDER`. Ela é visível ao usuário, mas a anterior era imprecisa
  em dois dos três casos de recusa, e a nova não muda o sentido nem o tom.
- Truncar o motivo com `title` em vez de deixar a linha quebrar, igual aos outros subtítulos da coluna.

## Gates

- `pnpm --filter api typecheck`: limpo.
- `pnpm --filter app typecheck`: limpo (rodado de novo depois das correções).
- `pnpm --filter @repo/kanban-contract typecheck`: limpo.
- `pnpm --filter @repo/internationalization typecheck`: limpo.
- `pnpm check`: 1497 arquivos, nenhum problema.
- `pnpm --filter api test apiErrorCodes`: 2 testes verdes.
- Suítes completas não rodadas nesta etapa. O handoff registra 718 (contrato), 2314 (api) e 1723 (app)
  testes verdes antes das correções.

## Plano de commits

1. `fix(app): truncate the out-of-order column reason and fade its empty state`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumn.tsx`
2. `fix(internationalization): word the out-of-order refusal for every origin`
   - `packages/internationalization/translations/packages/shared/utils.ts`
3. `docs(features): sequential-flow review`
   - `docs/features/sequential-flow/review/review.md`
   - `docs/features/sequential-flow/STATE.md`

## Commits realizados

- `38c5517` fix(app): truncate the out-of-order column reason and fade its empty state
- `1b001bf` fix(internationalization): word the out-of-order refusal for every origin
- `docs(features): sequential-flow review`, com este arquivo e o `STATE.md`

Os commits foram enviados ao remoto (`origin/feat/sequential-flow`) no fim da etapa, pelo disparo do board.
Antes do commit, `boardColumnsMove.test.tsx` rodou de novo com o motivo no `span` novo: 23 testes verdes.
