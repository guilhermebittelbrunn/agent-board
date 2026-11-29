# Handoff do develop: backlog-approval

Implementado o blueprint do plano na ordem contrato, SDK, API, app, i18n. Sem branch nova e sem commit; tudo
está no working tree de `feat/backlog-approval`.

## Blueprint para arquivos

**Contrato (`packages/kanban-contract`)**
- `src/specFrontmatter.ts`: lê `depends_on`; o resultado de falha traz `error` com `code`, `message` (até 200
  caracteres) e `line` (contada desde a primeira linha do arquivo).
- `src/backlogApproval.ts` (novo, exportado no `index.ts`): `CardBlocker`, `backlogBlockers`,
  `backlogApprovalRefusal`, `isDeliveredSpec`, `specSlugFromPath`.
- `src/boardLanes.ts`: `isCardReady` passa a receber um objeto (status, backlog, aprovado, bloqueios, órfão).
- `src/boardConfig.ts`: `backlog.approvableStatus` (`proposed`) e `backlog.doneStatus` (`done`).
- `src/agentResults.ts`: `AgentCardView.card.specApproval`.
- Testes: `specFrontmatter`, `backlogApproval` (novo), `boardLanes`, `boardConfig`.

**SDK (`packages/sdk`)**: `types/board/card.ts` (`CardDTO.blockers`, `CardSpecApprovalDTO.sha`,
`CardSyncSkipReason` sem `frontmatter_invalid`, `BoardBacklogSyncDTO.skipped`/`skippedTotal`; reexporta
`CardBlocker` e `SpecFrontmatterError`). `approveSpec` só ganhou comentário.

**API (`apps/api`)**
- `(shared)/lib/card-sync.ts`: spec com frontmatter quebrado vira card (slug pelo caminho ou pelo card já
  existente no mesmo `spec.path`); bloqueios no sync; aprovação preservada ou apagada; troca de card quebrado
  por card do `id` corrigido na mesma `order`.
- `(shared)/lib/backlog-approval.ts` (novo): `planBacklogApproval` e a tabela motivo para `error.code`.
- `app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts`: card fora de Rascunhos segue o fluxo de backlog.
- `(shared)/repositories/card.repository.ts`: `approveBacklogSpec` (transação que repete a regra).
- `(shared)/mappers/card.mapper.ts` (`blockers`, `sha`), `board.mapper.ts` (`skipped`, `skippedTotal`).
- `app/(routes)/boards/[id]/cards/sync/route.ts`: grava até 200 `skipped` mais o total.
- `(shared)/lib/spec-draft.ts`: a aprovação de rascunho grava `sha` e `blockers: []`.
- `(shared)/lib/agent-contract/agent-card-view.ts`: `card.specApproval` (login, at, sha) no `get_card`.
- `(shared)/lib/github/github-sample-repositories.ts`: fixtures `yaml-broken`, `cycle-alerts`,
  `ghost-dependent`, `legacy-sync`.
- Testes: `cardSync`, `backlogApproval` (novo), `specApprovalRoutes` (novo), `boardCardsRoutes`,
  `cardMapper`, `boardMapper`, `agentToolsRoutes`, `specDraft`, `specDraftRoutes`, `githubFakeClient`,
  `fakeCardRepository`.

**App (`apps/app/.../boards`)**
- Novos: `(components)/notReadyGroups.ts`, `cardBlockerMessage.ts`, `BacklogApproveButton.tsx`.
- Alterados: `NotReadyCards.tsx` (grupos, botão, "Entregues" recolhido), `BoardSyncSkipped.tsx` (lê
  `backlogSync`, sem botão de fechar, "e mais N"), `BoardClient.tsx` (sem `useState` de pulados),
  `CardDetailClient.tsx` (linhas "Bloqueio" e "Aprovação" e o botão).
- Testes novos: `notReadyGroups`, `cardBlockerMessage`, `notReadyCards`; literais de `CardDTO` ganharam
  `blockers: []`.

**i18n**: `board.skipped` (sem `dismiss`/`frontmatterInvalid`, com `more`), `board.notReady` (grupos,
`approve`, `approveAria`), `board.blockers` (novo), `cardDetail.blockers`/`approval`, e 8 entradas em
`apiErrors`.

**Docs e kit**: `.claude/commands/analyze.md` e `kit/commands/analyze.md` (aprovação por `specApproval` vale
para qualquer origem), `kit/.kanban/board.yml` e `.kanban/board.yml` (campos novos comentados),
`.claude/skills/spec-audit/SKILL.md`, `docs/board/IMPORT.md`, `docs/board/CONTRACT.md`.

## Contrato e raio de impacto

`CardDTO.blockers` e `CardSpecApprovalDTO.sha` são consumidos por API, app e testes. `isCardReady` mudou de
assinatura; o único chamador é `card-sync.ts`. `BoardBacklogSyncDTO` ganhou `skipped`/`skippedTotal`, lidos
só por `BoardClient`. `AgentCardView.card.specApproval` é consumido pelo runner via `get_card` (nenhum código
do runner o lê ainda).

## Códigos de erro novos

`CARD_NOT_IN_TASKS`, `CARD_SPEC_ORPHAN`, `CARD_SPEC_ALREADY_APPROVED`, `CARD_SPEC_FRONTMATTER_INVALID`,
`CARD_SPEC_STATUS_BLOCKED`, `CARD_SPEC_DEPENDENCY_PENDING`, `CARD_SPEC_DEPENDENCY_MISSING`,
`CARD_SPEC_STATUS_NOT_APPROVABLE`, todos 409. Todos com copy em `apiErrors`
(`pnpm --filter api test apiErrorCodes`: 2 testes passam).

## Desvios do plano

- `SpecFrontmatterError` é reexportado no SDK pelo subcaminho `@repo/kanban-contract/spec-frontmatter`,
  porque o `index` do contrato não exporta `specFrontmatter` (depende de `yaml`).
- Chave extra `board.blockers.frontmatterReason` (`"{message}: {reason}"`) para não montar o `: ` no código.
- O motivo do botão desabilitado fica num elemento do pai (linha da lista; lista de bloqueios na página do
  card) e o botão o referencia por `aria-describedby`, em vez de o botão renderizar o texto.
- O card de spec quebrada em `docs/features/<slug>/spec.md` usa a pasta como slug (D14); fora desse caminho,
  o nome do arquivo.
- Em `specDraftRoutes.test.ts` removi o teste "refuses a card that is not a draft", porque card fora de
  Rascunhos agora segue o fluxo de backlog; o comportamento novo está em `specApprovalRoutes.test.ts`.

## Decisões em aberto

Nenhuma bloqueante. A D3 do plano (dependência pendente também tira do pronto a spec `approved`) está
implementada e muda boards existentes no próximo sync; conferir no `/review`.

## Validação

- `pnpm --filter <ws> typecheck` para kanban-contract, sdk, internationalization, api e app: sem erro.
- `pnpm check`: sem erro (944 arquivos).
- `pnpm --filter @repo/kanban-contract test`: 259 passam. `pnpm --filter api test`: 1221 passam.
  `pnpm --filter app test`: 773 passam.
- `pnpm --filter api test apiErrorCodes`: passa.
- Não rodei `pnpm test:emulator` nem o `pnpm e2e`; nenhum teste novo exige emulador.

## A verificar no /test

Nada abaixo foi medido; só os testes unitários acima.
1. Fluxos F1 a F9 do plano contra emuladores e GitHub fake (`pnpm emulators`, `pnpm seed`, `pnpm dev`),
   incluindo a ordem dos grupos e o contador de "Entregues" com o grupo fechado.
2. Linha do erro de YAML: no teste, a linha vem da posição que o parser dá; para aspas sem fechar o parser
   aponta o fim do bloco, então `yaml-broken` pode mostrar uma linha depois da que tem o erro. Conferir o
   número exibido na página do card.
3. Aprovação concorrente com sync: só coberta por `planBacklogApproval` (a regra relida no mesmo código), não
   por transação real. Repro: aprovar enquanto outro sync acrescenta dependência.
4. Light, dark e mobile (375 px) da lista agrupada, do motivo ao lado do botão desabilitado e das linhas
   novas da página do card; contraste do texto do motivo.
5. Viewer não vê "Aprovar" e recebe 403 no `POST` direto (a rota está coberta por teste com fake; falta o
   fluxo real).
6. Serialização do `Timestamp` de `specApproval.at` no Firestore real após aprovar pelo painel.
7. O `/analyze` real em modo board tratando `proposed` como `approved` (precisa de runner).

## Lacunas de teste conhecidas

Sem teste de `BoardClient` (reaproveita `useSpecDraftCrud`), da página do card nem de `BoardSyncSkipped`
("e mais N"). Sem teste de emulador para `approveBacklogSpec`.
