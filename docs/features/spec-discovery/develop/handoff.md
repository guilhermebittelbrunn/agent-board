# Handoff do develop: descobrir specs pelo board

Implementação do plano em `analyze/plan.md`. Nada foi commitado nem empurrado; as mudanças estão no working tree da branch `feat/spec-discovery`.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---|---|
| 1-2. Contrato (`@repo/kanban-contract`) | `src/discovery.ts` (novo), `src/agentContract.ts`, `src/agentResults.ts`, `src/run.ts` (`RUN_KINDS`, trigger `discovery`, `StageDispatch.kind`), `src/runner.ts` (`RunnerJob.kind` e `discovery`), `src/index.ts`, `__tests__/discovery.test.ts` |
| 3. SDK | `types/board/discovery.ts` (novo), `types/board/{board,card,runner,index}.ts`, `actions/boardDiscovery/action.ts` (novo), `actions/board/action.ts` (`updateDiscoverySettings`), `client/index.ts` |
| 4. Coleção `discovery` e run sem card | `mappers/discovery.mapper.ts`, `repositories/discovery.repository.ts` (novos); `mappers/{run,board,card,runner}.mapper.ts`; `repositories/{run,board}.repository.ts` (`enqueueDiscovery`, `finishDiscovery`, `promote`, `updateDiscoverySettings`); `lib/orchestrator/{orchestrator,decide,executor}.ts` e `fake-discovery.ts` (novo); `lib/runner/runner-job.ts`; rotas `runner/claim` e `runner/runs/[runId]/finish` |
| 5. Criar e listar | `validation/discovery.schema.ts`, `lib/discovery/discovery-start.ts`, rotas `boards/[id]/discoveries/route.ts` e `[discoveryId]/route.ts` |
| 6. Aceitar e descartar | `lib/spec-draft.ts` (`slugBase`, `title`, `proposal`), `lib/discovery/discovery-accept.ts`, rotas `.../proposals/[proposalId]/accept` e `discard` |
| 7. Ferramentas do agente | `lib/agent-contract/{agent-context,agent-guard,agent-tools,agent-card-view,mcp}.ts`, `discovery-tools.ts` (novo), `lib/discovery/discovery-proposals.ts` (novo) |
| 8. Pesquisa na web | `board.mapper.ts` (`toDiscoverySettings`), `board.repository.ts`, rota `boards/[id]/discovery-settings` |
| 9. Runner | `apps/runner/src/{session,git,job,run-job,report,leftovers}.ts`, `scripts/stub-agent.mjs` (modo descoberta) |
| 10-11. App | `paths.ts`, `queryKeys.ts`, `panelTitles.ts`, `BoardSectionNav` e os cinco call sites, páginas `boards/(pages)/[id]/discoveries/**`, componentes `NewDiscoveryForm`, `DiscoveryToggleField`, `DiscoveryHistory`, `DiscoveryStatusBadge`, `DiscoveryDetailHeader`, `DiscoveryNotices`, `DiscoveryProposals`, `ProposalCard`, `ProposalEvidence`, `DiscardProposalDialog`, `DecidedProposalList`, `BoardDiscoverySettingsForm`, `discoveryLabels.ts`, `discoveryRefetch.ts`; hooks `useListBoardDiscoveries`, `useFindBoardDiscoveryById`, `useBoardDiscoveryCrud`, `useBoardCrud`; validações `newDiscoverySchema`, `discardProposalSchema`; `RunnerList` e `BoardSettingsClient` |
| 12. i18n | `translations/apps/app/pages/common/boards.ts` (blocos `discoveries`, `settings.specs`, `nav.discoveries`, `busyDiscovery`), `routes/index.ts`, `translations/packages/shared/utils.ts` (`apiErrors`) |
| 13. Comando e regra | `.claude/commands/spec.md`, `kit/commands/spec.md`, `.claude/rules/board-mode.md`, `kit/.claude/rules/board-mode.md`, `kit/README.md` |
| 14. Docs do board | `docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md` |

## Contrato e raio de impacto

- `BoardDTO.discoverySettings`, `CardRequestDTO.proposal` e `RunnerCurrentRunDTO.kind` são campos novos obrigatórios nos DTOs. Fixtures de teste do app e da API precisaram do campo (só fixtures, nenhuma expectativa de comportamento mudou).
- `StageDispatch.kind`, `RunnerJob.kind` e `RunnerJob.discovery` são obrigatórios. O runner antigo não os conhece: atualizar o runner antes de usar a feature (já está no `kit/README.md`).
- `AgentContext` ganhou `kind: "card"` e existe `DiscoveryAgentContext`. `callAgentTool` aceita a união.
- `NewRun` ganhou `kind` e `discoveryId`; `newRunFor` preenche `card`/`null`.

## Códigos de erro novos

Nove, todos em `apiErrors`: `DISCOVERY_NOT_FOUND`, `DISCOVERY_PROPOSAL_NOT_FOUND`, `DISCOVERY_ALREADY_RUNNING`, `DISCOVERY_WEB_SEARCH_DISABLED`, `DISCOVERY_PROPOSAL_ALREADY_DECIDED`, `AGENT_DISCOVERY_MISMATCH`, `AGENT_PROPOSAL_LIMIT_REACHED`, `AGENT_PROPOSAL_REPEATED`, `AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED`. `pnpm --filter api test apiErrorCodes`: 2 testes passando.

## Desvios do plano

- `ActiveRunView` não ganhou `kind`: a coleta do executor de teste para descoberta é separada (`collectFakeDiscoveries`), então não precisou.
- `RunDTO` não ganhou `kind`; só `RunnerCurrentRunDTO`, como o plano dizia.
- O slug da proposta tem teto de 140 caracteres além do regex kebab-case (`proposalSlugSchema`).
- `LeftoverRun` (arquivo `run.json` do runner) ganhou `kind` opcional, para o aviso de limpeza não montar `/spec <slug vazio>`.
- O stub do agente do runner ganhou um modo descoberta (prompt sem slug), para testar `runJob` de ponta a ponta sem `claude`.
- O nome do runner no formulário vem de `useListRunners` (primeiro runner online), já que o `BoardViewDTO` só traz o tipo do executor.
- Descoberta em andamento não tem link no histórico, como o plano descreve; as propostas só abrem depois que ela termina.
- A `NewDiscoveryForm` usa `Footer` com `sticky={false}` dentro do card, no padrão do `BoardStageSettingsForm`, e não `FormContainer`, que é de página inteira.

## `--disallowedTools` com `--dangerously-skip-permissions`

O plano pedia conferir. Medi com `claude -p ... --model haiku --dangerously-skip-permissions --disallowedTools "Bash(git --version:*)"` pedindo `git --version`: a sessão respondeu `DENIED`. Sem a flag de negação (controle), respondeu `git version 2.47.0`. Então a negação vale no modo `skip`, e o runner a passa nos dois modos.

## Decisões em aberto

Nenhuma bloqueia. Todas as decisões de produto já estavam no plano.

## Validação

Todos os comandos rodaram na raiz do worktree.

- `pnpm check`: limpo (1063 arquivos).
- `pnpm turbo run typecheck`: 13 de 13 tarefas.
- `pnpm --filter @repo/kanban-contract test`: 346 testes passando (14 novos).
- `pnpm --filter api test`: 1534 testes em 118 arquivos, todos passando (inclui `apiErrorCodesTranslated`).
- `pnpm --filter app test`: 898 testes em 111 arquivos, todos passando.
- `pnpm --filter runner test`: 97 passando, 7 falhando, todos em `cli.test.ts` e `installBin.test.ts`. Esses dois arquivos rodam `node` direto em `src/cli.ts`, e o Node local (v22.13.0) não executa `.ts`: `node src/cli.ts deploy` termina com `ERR_UNKNOWN_FILE_EXTENSION`. `cli.ts` não foi tocado nesta tarefa. Os testes novos do runner (`session`, `git`, `job`, `runJob`) passam.
- Não rodei `test:emulator` (exige JDK 21 e emulador).

## A verificar no `/test`

Nada abaixo foi medido no produto rodando; não subi app nem emulador.

1. Menu e páginas: "Descobertas" entre "Ciclos" e "Membros", ativo nas duas páginas; light, dark e 390 px. Repro: `pnpm emulators`, `pnpm seed`, `pnpm dev`.
2. Fluxo no executor de teste: começar descoberta, ver "Pesquisando" e, em ~20 s, "5 para decidir"; abrir; aceitar, aceitar e refinar, descartar com motivo; nova descoberta com 8 propostas sem o título descartado nem os aceitos. (Os testes de unidade provam a lógica com Firestore falso; o fluxo real com tick e refetch não foi visto.)
3. Layout contra `Discover.png` e `DiscoverResults.png`: o formulário usa `ToggleGroup` e o resumo "N fontes" é um `<details>`; nenhuma medição visual feita.
4. Foco do teclado e do diálogo de descarte; toast de aceite sem run.
5. Uma por vez e botão desabilitado com descoberta ao vivo; `viewer` sem formulário nem botões; switch da configuração desabilitado para quem não é owner.
6. Descoberta real com `claude -p` no runner local (`WebSearch`/`WebFetch`, o agente perguntando no "aceitar e refinar"): exige runner e conta do Claude, fica para a primeira rodada real.
7. Executor de teste com 8 propostas e só `code` nas fontes: a lista fixa tem 7 propostas sem evidência web, então a descoberta fecha com 7.
8. Firestore real: a transação de `addProposal` lê as outras descobertas do board por consulta dentro da transação; só o Firestore falso a exercitou.
9. As suítes de emulador (`firestoreRules.emulator.test.ts`, que descobre a coleção `discovery` pelo `super(db, "discovery"`).

## Lacunas de teste conhecidas

- Sem teste de componente para `NewDiscoveryForm`, `DiscoveryHistory` e as páginas; coberto só por schema, hook e `ProposalCard`.
- Sem teste de emulador para a coleção `discovery` (consulta, regras, `Timestamp`).

## Correção após o `/test` (defeito do runner)

`apps/runner/src/job.ts` importava `RUN_KINDS` do contrato como valor. O CLI roda com `node --experimental-strip-types`, e os módulos do contrato importam sem extensão `.ts`, que o Node não resolve; `cli start` caía em `ERR_MODULE_NOT_FOUND`. Agora o runner guarda a própria cópia (`["card", "discovery"]`, como `config.ts` faz com `shortRunnerId`) e importa só o tipo `RunnerJob`. `runnerConstants.test.ts` compara a cópia com o contrato e acusa divergência.

Instrumento: `pnpm --filter runner test` → 17 arquivos, 105 testes passando (inclui `cli` e `installBin`); `pnpm --filter runner typecheck` e `pnpm check` limpos. A afirmação de que `cli start` sobe de verdade fica para o `/test` repetir.
