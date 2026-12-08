# Relatório de teste — card-discard

Resultado: sem defeito de código de produção. Nenhum critério reprovado; cinco ficam sem prova ao vivo (🔒).

## Testes automatizados

| Alvo | Resultado |
|------|-----------|
| `pnpm --filter app test` | 1669 passaram |
| `pnpm --filter api test` | 2275 passaram (2 novos, deste teste) |
| `pnpm --filter @repo/kanban-contract test` | 677 passaram |
| `pnpm --filter @repo/internationalization test` | 33 passaram |
| `pnpm --filter api test apiErrorCodes` | 2 passaram |
| typecheck app, api, sdk, kanban-contract | limpo |
| `pnpm check` | limpo |
| `pnpm turbo run test` | passou |
| `pnpm test` na raiz | falhou no `test:emulator`: Firestore e Storage estavam em estados diferentes nas portas fixas, por processo de fora. Não é regressão do diff |
| `pnpm stack:run pnpm test` | passou, 197 testes de emulador |

## Testes criados

`apps/api/__tests__/agentToolsRoutes.test.ts`, bloco novo com dois casos:

- A etapa de registro de um descarte pendente termina com `discarded` num board sem `byAgent` e segue para `completeRun`.
- Run de descoberta que reporta `discarded` recebe 403 `AGENT_DISCARD_NOT_ALLOWED`.

Decisão: sem teste de emulador nem de componente. Rotas `discard` e `reopen`, contrato, orquestrador, sync do backlog e mapper já tinham cobertura unitária, e a infra não mudou.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Recusa de `discarded` em descoberta | fechada (teste novo) |
| `agentDiscardRefusal` com descarte pendente e `byAgent` desligado | fechada (teste novo) |
| Recusa de `discarded` em auditoria | aberta: só descoberta tem teste |
| Transações contra o emulador | aberta: funcionaram ao vivo, sem teste que permaneça |
| Teste de componente de `DiscardedColumn`, diálogos e banner | aberta |
| Esc nos diálogos | aberta |
| `run.trigger` e `card.discard` no `get_card` com agente real | aberta: só unitário |
| Notificação "Descartados" no `card_moved` | aberta: só unitário |

## Itens "Verificar no /test"

Confirmados ao vivo:

- Card de Tarefas reaberto não mostra o aviso de etapa removida.
- Card descartado não tem controle de run: só "Reabrir" e "Nada pendente agora.".
- Reabrir para a origem deixa o card parado em Análise com "Rodar de novo".
- O foco volta ao botão da coluna.
- Duplo clique em "Descartar" gerou um `POST` só.

Não verificados no runtime (🔒): `discard.via` com PR (merge e fechada sem merge), viewer (403), ciclo e `get_card` com agente real. O board de QA é o `sample-app`, sem bloco `discard`; o unitário cobre.

Descarte pelo agente: parcial. O executor falso não passa por `agentDiscardRefusal`, então o card foi a Descartados mesmo sem `byAgent`. A recusa 403 só está provada por unitário.

## Critérios de aceite (16)

- ✅ ao vivo, com unitário de apoio: coluna recolhida, fora do fluxo, pessoa descarta com motivo, reabrir, card guarda e mostra o descarte, lista e busca, tema e responsivo.
- ✅ por unitário e leitura: recusas de descarte, reabrir recusado, config do board, kit documenta o outcome.
- ✅ unitário, 🔒 ao vivo: agente descarta só com permissão, descarte com `discard.via`, PR de registro fechada sem merge, ciclo, sync do backlog.
- Notificação `card_moved`: só unitária.

Texto completo e roteiro manual em `criterios-aceite.md`.

## Validação visual

Pilha própria com `pnpm stack:up`: app 53846, API 53847, Auth 53848, Firestore 53849, Storage 53851 (53850, 53852 e 53853 reservadas). `pnpm stack:down` saiu com 0 e liberou 53846 a 53853. Navegador fechado. Dados só no emulador, conta de QA descartável, board `sample-app`. Desktop e 390 px, tema claro e escuro; 8 capturas enviadas ao board, 17 arquivos em `test/e2e/` (ignorados pelo `.gitignore`).

### Qualidade visual

Nenhum achado alto. Três baixos:

- A linha do tempo mostra a chave da etapa (`CardEventItem.tsx:98`), já registrado no review.
- Coluna Descartados aberta com 0 cards não tem frase de estado vazio (provável em `DiscardedColumn.tsx`).
- O motivo do descarte do agente aparece como "Descartado pelo agente." (valor padrão) no executor falso.

Contraste do texto do motivo, estimado: cerca de 7:1 no escuro e 5,5:1 no claro (aproximação).

## Limites de ferramenta (não são defeito de produção)

1. `apps/api/scripts/fake-executor.mjs:19`: `OUTCOMES` não inclui `discarded`, e o CLI recusa o valor que `apps/e2e/support/fakeExecutor.ts` já declara. Contorno: gravar o documento `fakeExecutorScript` direto no emulador. Correção: acrescentar `"discarded"` à lista.
2. `apps/api/(shared)/lib/orchestrator/fake-executor.ts` completa a run sem passar por `callAgentTool`, então não reproduz `AGENT_DISCARD_NOT_ALLOWED`.

## Cross-check

Papéis: operator e acima descartam e reabrem; viewer só em unitário. Mobile (390 px) e claro/escuro: feitos. `apps/api/AGENTS.md` e `apps/app/AGENTS.md` aparecem não rastreados e não são desta feature.
