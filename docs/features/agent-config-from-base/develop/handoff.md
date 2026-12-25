# Handoff do develop: agent-config-from-base

Antes de abrir a sessão, o runner repõe no worktree a versão da base dos arquivos de configuração do agente que a
branch mudou, lê o `allow` da base e soma os `deny`. O card e a confirmação do merge avisam quando a branch muda
arquivos que governam o agente ou o CI.

## Blueprint e arquivos

`B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 contrato | `packages/kanban-contract/src/sensitivePaths.ts` (novo), `src/index.ts`, `__tests__/sensitivePaths.test.ts` (novo) |
| 10.2 SDK | `packages/sdk/src/types/board/card.ts` |
| 10.3 API | `apps/api/(shared)/lib/branch-changes/branch-changes-present.ts`, `(shared)/lib/github/github-fake-client.ts`, `__tests__/branchChangesRead.test.ts` |
| 10.4 runner | `apps/runner/src/agent-config.ts` (novo), `session.ts`, `run-job.ts`, `git.ts`, `stage-command.ts`; testes `agentConfig.test.ts` e `gitFixtures.ts` (novos), `runJob`, `session`, `runnerConstants`, `stageCommand` |
| 10.5 app | `B/(components)/{CardSensitiveChanges,SensitiveChangesNotice}.tsx` e `branchChangesOf.ts` (novos), `CardBranchChanges.tsx`, `CardPullRequest.tsx`, `B/(hooks)/useFindCardBranchChanges.tsx`, `B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`, `apps/app/shared/lib/queryKeys.ts`; testes `cardSensitiveChanges` (novo), `cardBranchChanges`, `cardPullRequest` |
| 10.6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| 10.7 docs | `docs/board/CONTRACT.md` |

## Contrato

`CardBranchChangedFileDTO` ganhou `sensitive: boolean`. Quem monta é `presentBranchChanges`, na leitura; nada novo é
gravado. Quem consome é `SensitiveChangesNotice`. `queryKeys.boards.cardBranchChanges` passou a receber a versão
(`headSha` da PR, senão `activeRunId`, senão `null`), e `useFindCardBranchChanges` recebe o card no lugar do slug.

Nenhum `error.code` novo, então `apiErrors` não mudou. Sem env, índice, rota ou dependência.

## Telas

- Detalhe do card: faixa na forma do `CardDiscardBanner` (borda, `bg-muted/40`, `ShieldAlertIcon` em `text-warning`),
  só com arquivo sensível ou lista cortada. Carregando e erro não desenham nada. Sem motion.
- Confirmação do merge: mesma lista, com frase própria de carregando e de erro. O botão não muda em nenhum estado.

## Desvios do plano

- `agent-config.ts` confere com `lstat` se há link no caminho antes de apagar um arquivo, além da recusa de `.claude` e
  `.claude/hooks` trocados. Sem isso, um link mais fundo em `.claude/hooks/` poderia levar a remoção para fora do
  worktree.
- `branchChangesVersion` e `readsBranchChangesOnLoad` são testados dentro de `cardSensitiveChanges.test.tsx`, sem o
  arquivo `branchChangesVersion.test.ts`.
- A frase de estado da confirmação usa `<output>` (o Biome recusa `role="status"` em `<p>`).
- A nota ("o que mudou só vale depois do merge" / "confira estes arquivos") só aparece quando há arquivo na lista.
- Os commits 5 e 6 do plano precisam ser um só: `agent-config.ts` importa `parsePermissions`, e `run-job.ts` deixa de
  compilar sem as duas mudanças juntas.

## Decisões em aberto

A pergunta do plano continua: `allowed-tools: Bash` no frontmatter de um comando ou skill da branch ainda libera o Bash
inteiro. Fora deste corte.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner test` | 480 passam. Numa rodada com os outros workspaces em paralelo, um caso de `supervisor.test.ts` falhou; passou sozinho e na suíte seguinte |
| `pnpm --filter api test` | 2762 passam (inclui a cobertura do `apiErrors`) |
| `pnpm --filter app test` | 2190 passam |
| `pnpm --filter @repo/kanban-contract test` | 982 passam |
| `typecheck` de runner, api, app, kanban-contract, sdk e internationalization | sem erro |
| `pnpm check` | 1737 arquivos, sem erro |

Comportamento provado por teste:

- Reposição, commit sem a reposição, modo de execução do hook, continuação, merge da base, nome com outra caixa, link
  recusado e base que não resolve: `agentConfig.test.ts`, com git de verdade em repositório temporário.
- `allow` da base, `deny` somado, preparo: `runJob.test.ts` ("resolvePermissions and the base of the branch").
- Percurso pelo `runJob` com o agente stub (argv sem a regra da branch, hook só da branch ausente do disco, frase no
  prompt, branch remota intacta): `runJob.test.ts` ("rewrote them"). O stub faz `git add` de um arquivo só.
- `sensitive` em leitura nova e em cache: `branchChangesRead.test.ts`.
- Estados da faixa e da confirmação: `cardSensitiveChanges.test.tsx` e `cardPullRequest.test.tsx`, com o hook simulado.

Não houve smoke: as portas 3000 e 3002 estavam livres e nada foi subido.

## A verificar no `/test`

- R1 a R6 da seção 8.1 do plano, com o `claude` real. Nada disso foi medido aqui.
- T1 a T6 da seção 8.2 em claro, escuro e 390 px, com a branch `feat/qa-changes-sensitive` do cliente falso. A
  comparação por sha com PR, no fake, não tem teste.
- Uma requisição a `/branch-changes` ao carregar o card em etapa, nenhuma nova nos polls (aba de rede).
- Caminho longo e lista longa dentro do diálogo de merge, com os botões à vista.

## Lacunas de teste

- A recusa do link mais fundo que `.claude/hooks` não tem caso próprio.

## Rodada 2: correções do `/test`

| Ponto do relatório | Mudança |
|--------------------|---------|
| Confirmação do merge estoura em 390x667 | `CardPullRequest.tsx`: o `AlertDialogContent` desse diálogo ganhou `max-h-[calc(100dvh-2rem)] overflow-y-auto`. O design-system não mudou |
| Faixa some e volta a cada troca de chave | `useFindCardBranchChanges.tsx`: `placeholderData` mantém a resposta anterior só quando board e slug são os mesmos e a query está habilitada. A confirmação do merge trata `isPlaceholderData` como "conferindo" |
| Links da lista com alvo de 16 px | `SensitiveChangesNotice.tsx`: `inline-block py-1` |

A seção de arquivos alterados do card usa o mesmo hook, então agora mostra o diff anterior durante a releitura, no lugar
do esqueleto. Se a releitura falhar, o erro aparece como antes.

Validação:

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 2196 passam (244 arquivos) |
| `vitest run useFindCardBranchChanges`, depois do último ajuste de lint no teste | 5 passam |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1738 arquivos, sem erro |

Os testes novos cobrem a resposta mantida no mesmo card, a ausência dela em outro card e a frase de "conferindo" na
confirmação com dado anterior.

A verificar no `/test` (nada foi medido no navegador):

- Em 390x667, com 18 arquivos sensíveis e 6 pendências, o diálogo mede até 635 px, rola, e "Cancelar" e "Fazer merge"
  são alcançáveis. Eles rolam junto com o conteúdo, sem rodapé fixo. O `AlertDialog` do Radix foca "Cancelar" com
  `preventScroll: true` (lido em `react-alert-dialog/dist/index.mjs`), então ele deve abrir no topo; conferir na tela.
- Nos outros estados do mesmo diálogo (conferindo, erro, lista cortada, sem aviso), a altura fica abaixo do limite e nada
  muda.
- A faixa não pisca no começo e no fim de uma execução nem quando a PR é aberta.
- Os links da lista sensível medem 24 px ou mais de altura.
