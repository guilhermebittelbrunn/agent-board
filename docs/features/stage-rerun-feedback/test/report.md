# Relatório de teste — stage-rerun-feedback (segunda rodada)

**Resultado:** aprovado. Os dois defeitos da primeira rodada (diálogo estourando a viewport e texto perdido em disparo recusado) estão corrigidos e medidos no browser. A rodada achou e corrigiu um teste quebrado pelo `/review` (`mcpRoute.test.ts`). `get_card` com token real segue 🔒.

## Base e branch

`git merge-base --is-ancestor origin/main HEAD` confirma que a base está dentro da branch. Branch `feat/stage-rerun-feedback`, não protegida.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 182 arquivos, 1524 testes passando (antes do teste novo) |
| `pnpm --filter api test` | falhou na primeira passada: `mcpRoute.test.ts` não carregava (ver abaixo). Depois do ajuste: 154 arquivos, 2067 testes |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando (nenhum `error.code` novo) |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erros |
| `pnpm check` | `Checked 1366 files`, sem erro (rodado de novo depois dos arquivos de teste) |
| `pnpm stack:run pnpm test` (raiz, sem `--force`) | saída 0, 14 tarefas, 0 em cache. api 2067, app 1525, kanban-contract 533, runner 350, auth 211, design-system 171, e2e 40, `test:emulator` 190/190 |

**Defeito achado (teste, corrigido):** `apps/api/__tests__/mcpRoute.test.ts` falhava com `server-only` ao carregar. O `/review` fez o `get_card` ler `boardMemberRepository`, e esse teste não mockava o repositório. Corrigi com `vi.mock("@/(shared)/repositories/board-member.repository")` devolvendo lista vazia; os 8 testes do arquivo passam. Sem isso, `turbo build` ficaria bloqueado, porque depende de `test`. O handoff e o review tinham registrado a suíte da API como verde antes dessa mudança.

Testes criados ou alterados nesta rodada:
- `apps/api/__tests__/mcpRoute.test.ts`: mock do repositório de membros.
- `apps/app/__tests__/stageRunDialogs.test.tsx`: arraste para etapa anterior recusado mantém o diálogo e o texto.

## Decisões de custo de teste

- Nenhum teste novo da faixa cara. O `orchestratorRuns.emulator.test.ts` já existia e prova o que o mock não prova: evento e run na mesma transação e `listByCard` sem índice composto. Rodou nesta rodada, 190/190 no `test:emulator` da raiz, com a base dentro.
- `agent-card-view.ts` (filtro por papel): `agentCardFeedback.test.ts` e `agentToolsRoutes.test.ts` já cobrem função pura e rota com repositório mockado. Sem teste novo.
- `runs/route.ts`, `card-event.mapper.ts`: cobertos por `cardRunsRoutes.test.ts`, `cardEventsRoutes.test.ts`, `cardEventMapper.test.ts`. Sem teste novo.
- Diálogo de disparo: a lacuna "arraste recusado" fechei com teste de componente barato. A altura real não tem teste automático, porque o jsdom não calcula layout; ficou no browser.

## Verificar no `/test` (lista do review)

| Item | Veredito |
|------|----------|
| 1. Altura do diálogo e do campo | **Confirmado.** 1280x577, claro e escuro, 10 linhas e 20.001 caracteres: diálogo topo 16, base 561, altura 545 (janela 577). O `textarea` mede 160 px e rola por dentro. O diálogo rola 26 px e os botões ficam em 534-566, ou 508-540 depois de rolar. 390x844, claro e escuro, 12 linhas e 20.001 caracteres: topo 48, base 796, altura 748, textarea 160 px, botões em 703-735 e 743-775, tudo na janela. Antes: 7.477 px. |
| 2. Recusa no "Rodar de novo" (`409 CARD_RUN_ACTIVE`) | **Confirmado.** O `POST` deu 409, o diálogo ficou aberto com "pedido que nao pode se perder" e o toast mostrou "Este card já está rodando uma etapa…". Cancelar e reabrir deu campo com 0 caracteres. Nenhum evento novo na linha do tempo. |
| 3. Recusa num arraste para trás | **Confirmado.** "Mover para Análise" a partir de Executando, com texto, deu 409 e manteve o diálogo e o texto; o botão virou "Cancelar e voltar o card". Ao cancelar, o card continuava em Executando (rollback sem estado otimista preso). Observação: o texto do botão fica fora de contexto, porque o card já voltou (🟢 do review). |
| 4. Segunda tentativa depois da recusa | **Confirmado.** Com o card liberado, o mesmo diálogo gerou um `POST` (201), fechou, e a página do card mostrou um único "qa-rerun pediu nesta execução" com o texto. |
| 5. Regressão do merge | **Confirmado em parte.** Aviso de executor de teste apareceu no diálogo; a lista de execuções e o aviso de ciclo ficaram com a suíte (`cardRunsRoutes`, `triggerStageDialog`), sem ver no browser. |
| 6. `pnpm stack:run pnpm test` com a base dentro | **Confirmado.** Saída 0, `test:emulator` 190/190 (antes 176; a base trouxe mais casos). |
| 7. Emuladores que passam pelo `get_card` | **Confirmado.** `agentContract.emulator.test.ts` e `runnerClaim.emulator.test.ts` rodaram dentro do `test:emulator`, verdes com o `get_card` lendo membros. |
| 8. `get_card` com token real | 🔒 Não verificável: o token existe só dentro do executor. Cobertura: função pura e rota. |

Também medido: campo ausente ao sair de Tarefas e ao mover Executando para Revisando; presente ao mover Executando para Análise. Erro "O pedido passa de 20000 caracteres." com 20.001 caracteres e nenhum `POST` na rede. "Aprovar e seguir" sem campo: só teste de componente, não percorrido no browser.

## Evidências e2e

Dados de emulador, conta `qa-stage-rerun-feedback@example.com` (login `qa-rerun`), board `sample-app`. Nenhuma senha usada nem gravada. Os prints são pontos de apoio; o que vale é o texto acima.

Prints enviados ao board com `agent-board-upload`: diálogo com 20.001 caracteres em 1280x577 (claro e escuro), em 390x844 (claro e escuro), recusa 409 em "Rodar de novo" (390x844, escuro), recusa 409 num arraste (1280x800, claro), detalhe do card com "pediu nesta execução" (claro e escuro). O primeiro upload do diálogo 1280x577 saiu com o rótulo "tema claro", mas era escuro; o segundo, com rótulo correto, o substitui. Há um upload extra do mesmo diálogo em claro. Os arquivos em `test/e2e/` não foram usados nesta rodada (ficam em `/tmp` e o `.gitignore` os descartaria).

Cliques por ref no `agent-browser` falharam algumas vezes (menus Radix e botões de confirmação) e foram refeitos por `eval` ou por nova snapshot. Parece problema da ferramenta.

## Qualidade visual (Impeccable)

Não rodei `critique`/`audit` completos nesta rodada, que é de reverificação de dois defeitos. Observações em palavras: o diálogo mobile em tema escuro tem hierarquia clara (título, resumo, campo com foco visível, botão primário e secundário empilhados), o contraste do texto parece adequado nos dois temas e o estado de erro do campo aparece. Sem achado alto. Nota baixa: depois de uma recusa persistente o botão de confirmar continua ativo e, em arraste, o rótulo "Cancelar e voltar o card" aparece com o card já de volta.

## Ambiente do e2e

`pnpm stack:up`: app 50547, API 50548, Auth 50549, Firestore 50550, Storage 50552. `pnpm stack:down` saiu com 0 e liberou 50547 a 50554; conferi com `lsof` que 50547, 50548, 50549, 50550 e 50552 estavam livres. O `pnpm stack:run pnpm test` usou a própria pilha e liberou no fim. JDK 21 via `JAVA_HOME=/opt/homebrew/opt/openjdk@21`.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| Altura real do diálogo e do campo | **Fechada** no browser. |
| Arraste recusado mantendo o diálogo | **Fechada**: teste de componente e medição no browser. |
| `feedback.comments` por papel do autor | **Fechada** em função pura e rota. Com token real continua 🔒. |
| `get_card` com token real | **Continua aberta** (🔒). |
| "Aprovar e seguir" no browser | **Continua aberta**; teste de componente cobre. |
| `viewer` com segundo usuário no browser | **Continua aberta**; teste de rota cobre. |
| Aviso de ciclo e lista de execuções no browser | **Continua aberta**; testes cobrem. |
| Comentários escritos durante a execução anterior (D3) | **Fora de escopo**: decisão de produto. |

## Estado de dev alterado

Só o emulador da pilha própria, que morreu com o `stack:down`: usuário QA, board `sample-app` importado e execuções de teste. Nada em projeto Firebase real. Removi `apps/api/AGENTS.md` e `apps/app/AGENTS.md`, que o `next dev` gerou na pilha e não estão no repositório.
