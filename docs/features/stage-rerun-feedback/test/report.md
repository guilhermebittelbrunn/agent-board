# Relatório de teste — stage-rerun-feedback

**Resultado:** bloqueado. Os testes automatizados passam, mas a validação no browser achou dois defeitos de UI e um já conhecido do review. A etapa volta para o `/develop`.

## Itens de "Verificar no /test"

| Item | Veredito |
|------|----------|
| Suíte de emulador nunca executada | Derrubado e corrigido. Com JDK 21, `orchestratorRuns.emulator.test.ts:231` esperava 1 evento e achou 2. O segundo é do executor, não um pedido duplicado. O teste agora filtra `type === "comment"`. Passa 176/176. |
| `get_card` com token real de execução | 🔒 Não medido. O token só existe dentro do executor. Ficam o teste de rota e o de função pura. Medi só que `GET .../events` devolve o pedido com `runId` e `stageKey: analyze`. |
| PATCH/DELETE no pedido | Confirmado. Os dois devolvem `403 CARD_EVENT_NOT_EDITABLE` com o token do autor. |
| Campo nos diálogos, claro, escuro e mobile 390 px | Confirmado em "Rodar de novo" e em "Mover para" uma etapa anterior. O campo não aparece em Tarefas. O erro de 20.001 caracteres não dispara `POST`; a API devolve `400 VALIDATION_FAILED`. O cabeçalho "pediu nesta execução" aparece sem menu de edição. |
| Ausência do campo ao mover para etapa à frente e em "Aprovar e seguir" | Só teste de componente; não percorrido no browser. |
| Diálogo cabe na viewport com texto longo | Derrubado. O `textarea` usa `field-sizing: content` sem altura máxima e o diálogo não rola. Em 1280x577, 10 linhas cortam o diálogo (topo -26, base 603). Em 390x844, 12 linhas cortam (topo -25, base 869). Com 20.001 caracteres o diálogo mede 7.477 px, e título e botões saem da tela. |
| Reabrir o formulário | Confirmado. O campo volta vazio. |
| Texto perdido quando o disparo falha | Confirmado. Com execução ativa, o `POST` deu 409, o diálogo fechou, o toast avisou e o texto sumiu. Nenhum evento foi gravado. |

## Testes

- app: 126 arquivos, 1079 testes. api: 134 arquivos, 1763. kanban-contract: 25 arquivos, 395. internationalization: 4 arquivos, 33. `apiErrorCodes`: 2/2 (números antes dos testes novos).
- Typecheck de app e api sem erros. `pnpm check` limpo.
- Emulador com JDK 21: 176/176 depois da correção do teste.
- `pnpm stack:run pnpm test` na raiz, sem `--force`: saída 0, 14 tarefas. api 1765 e app 1085, com `test:emulator` dentro.

Testes criados ou alterados:
- `apps/api/__tests__/cardEventsRoutes.test.ts`: pedido do próprio autor recusado.
- `apps/api/__tests__/agentCardFeedback.test.ts`: `retry` herdando de `answer` herdando de `rerun`.
- `apps/api/__tests__/orchestratorRuns.emulator.test.ts`: filtro por `comment`.
- `apps/app/__tests__/cardEventItem.test.tsx`: novo, 3 testes do cabeçalho do pedido.
- `apps/app/__tests__/useBoardCardCrud.test.tsx`: 3 casos do corpo enviado ao SDK.

## Lacunas herdadas do review

- `CardEventItem` sem teste do cabeçalho: fechada.
- PATCH/DELETE na rota do pedido: fechada.
- `feedbackOf` com `retry` encadeado: fechada.
- Corpo `{ stageKey, feedback }`: fechada em parte. O hook tem teste; `useStageRunDialogs` segue sem teste direto, mas o elo foi visto no browser.
- Comentários escritos durante a execução anterior ficam fora da janela: fora de escopo, decisão de produto registrada no plano.
- Texto perdido quando o disparo falha: aberta, com repro medido acima.

## Critérios

- ✅ Campo ao refazer a etapa.
- ✅ Campo ao devolver o card.
- ✅ Pedido gravado com a run.
- ✅ Pedido visível na execução.
- ✅ Só quem pode refazer deixa pedido (viewer recusado em teste de rota; sem segundo usuário no browser).
- ✅ Regra do modo board.
- ❌ Limite de tamanho: erro e 400 funcionam, mas o layout estoura com texto longo.
- ❌ Diálogo cabe na viewport.
- ❌ Texto sobrevive a disparo recusado.
- 🔒 `get_card` traz o pedido e os comentários: coberto por teste de função pura e de rota, sem token real.

## Ambiente

Pilha própria via `pnpm stack:up`: app 56756, API 56757, Auth 56758, Firestore 56759, Storage 56761. `pnpm stack:down` saiu com 0 e liberou 56756 a 56763; as portas pararam de responder. Estado de dev só no emulador.

Sete prints foram enviados ao board com `agent-board-upload`, em claro, escuro e mobile. Os screenshots 01 a 10 ficam em `test/e2e/`, ignorados pelo git.

## Pendências

- **Base fora da branch.** O merge de `origin/main` conflitou em `agent-card-view.ts`, `cardRunsRoutes.test.ts`, `triggerStageDialog.test.tsx`, `TriggerStageDialog.tsx`, `useStageRunDialogs.tsx`, `docs/board/CONTRACT.md` e `cardEvent.test.ts`, e foi abortado. Tudo foi medido sem a base. Resolva os conflitos e repita a suíte antes da PR.
- **Correção para o `/develop`:** limitar a altura do `textarea` ou deixar o diálogo rolar (`max-h` com `overflow-y-auto`), e decidir o que fazer com o texto quando o disparo é recusado.
- **Cliques do `agent-browser`:** alguns cliques por ref falharam e foram refeitos por coordenada. Parece problema da ferramenta.
