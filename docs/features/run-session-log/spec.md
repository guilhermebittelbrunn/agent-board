---
id: run-session-log
title: Execuções do card com o registro da sessão do agente
status: done
value: alto
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/runner, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/kanban-contract/src/runner.ts, apps/runner/src/run-job.ts, apps/runner/src/turns.ts, apps/runner/src/api.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx", "apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts", "apps/api/(shared)/repositories/runner.repository.ts", "apps/api/(shared)/mappers/run.mapper.ts", apps/runner/src/supervisor.ts, firestore.indexes.json]
feature: run-session-log
updated: 2026-12-09
---

# Execuções do card com o registro da sessão do agente

> **Resumo**
> - **O quê:** o card ganha a lista das execuções de cada etapa (tentativa, runner, duração, turnos, motivo do fim) e, para cada uma, o registro resumido da sessão: as ferramentas que o agente chamou e as mensagens dele, enviado pelo runner enquanto a etapa roda.
> - **Por quê:** hoje, quando uma etapa falha ou demora, o card só mostra o relatório final e os `post_update` que o agente decidiu mandar. O que ele fez de fato fica num `.jsonl` na máquina do runner, longe de quem acompanha pelo board ou pelo celular.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum. Entregue pela PR #46, mergeada em `main` em 2026-12-03; a conferência está na seção "Entrega".

## Problema

Para entender por que uma etapa terminou em `failed`, `timeout` ou `turn_limit`, a pessoa precisa abrir o
terminal da máquina que rodou e ler `logs/<runId>.jsonl`. Com o notebook fechado (o gate G3), essa máquina
pode nem estar à mão, e com a nuvem (`cloud-routines-runner`) o arquivo nem existe localmente. O card também
não guarda as tentativas anteriores: depois de duas novas tentativas automáticas, só a última aparece na
timeline, sem duração nem turnos.

Sem isso, cada falha noturna vira uma investigação manual de manhã, e o G4 (uma semana sem destravar card)
fica difícil de diagnosticar.

## O que já existe no repo

- `apps/runner/src/session.ts:109-152` chama `claude -p` com `--output-format stream-json --verbose`; o
  stream inteiro já passa pelo runner.
- `apps/runner/src/supervisor.ts:96`, `:140` e `:164` gravam stdout e stderr em `logs/<runId>.jsonl`
  (caminho em `apps/runner/src/run-job.ts:424`), sem rotação e
  sem envio à API.
- `apps/runner/src/activity.ts` resume a atividade no terminal; `apps/runner/src/turns.ts:52-65` lê
  `total_cost_usd` e só o mostra no terminal.
- `packages/kanban-contract/src/runner.ts:217-222` (`runnerFinishSchema`): o `finish` leva só `turns`,
  `durationMs`, `exit` e `sessionId`.
- `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:14-37`: o heartbeat de 30 s grava `turns`.
- O detalhe do card (`CardDetailClient.tsx`) tem timeline agrupada por etapa, artefatos, PR e controles de
  run, mas nenhuma lista de execuções nem duração.
- **Lacuna:** a coleção `run` já guarda o que é preciso para a lista, mas nenhuma rota nem tela a expõe; o
  conteúdo da sessão nunca sai da máquina.

## Referências

- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (coletado em 2026-12-01): o
  `stream-json` emite mensagens `assistant` e `user` com os blocos `tool_use` e `tool_result`, e mensagens de
  subagente com `parent_tool_use_id`; `--forward-subagent-text` inclui o texto dos subagentes.
- [Track Copilot sessions](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/track-copilot-sessions)
  (2026-12-01): o agente de código do GitHub mostra o log da sessão "em tempo real", com o raciocínio e as
  ferramentas usadas, mais uso de tokens e duração.
- [Cline Kanban](https://github.com/cline/kanban) (2026-12-01): cada card mostra a última mensagem ou chamada de
  ferramenta do agente, via hooks, e abre o terminal completo ao clicar.
- Prevalência: 2 das 4 ferramentas listadas em [`DECISIONS.md`](../../board/DECISIONS.md#construir-ou-adotar)
  mostram a atividade do agente no próprio cartão ou sessão (Copilot e Cline Kanban). Claude Code Projects
  mostra a thread; para GitHub Projects não se aplica.
- Decisão de escopo: o board não mostra custo
  ([`DECISIONS.md`](../../board/DECISIONS.md#decisões-tomadas)). Esta spec não exibe `total_cost_usd`.

## Proposta — corte de MVP

- [x] Aba ou seção "Execuções" no card: uma linha por run, com etapa, tentativa, runner, início, duração,
  turnos e motivo do fim (`endReason`), da mais recente para a mais antiga.
- [x] O runner envia à API, em lotes junto do heartbeat, uma versão resumida do stream: o nome de cada
  ferramenta chamada com um trecho curto do argumento, e o texto das mensagens do agente principal, cortados
  num tamanho fixo.
- [x] A API guarda esse resumo por run, com teto de tamanho, por 30 dias com TTL (decisão do usuário em
  2026-12-01). O card o mostra ao abrir uma execução, atualizando no mesmo intervalo de polling que o card já usa enquanto a run está ativa.
- [x] O resumo passa por uma máscara de segredos antes de sair da máquina (tokens `kbl_`/`kbr_`, padrões de
  chave conhecidos), e o tipo do evento resumido vive no `@repo/kanban-contract`.

### Fora do corte

- `tool_result` (fora do corte por decisão do usuário em 2026-12-01) e o transcript completo com o texto dos
  subagentes: volume alto e risco de vazar conteúdo de arquivo; reavaliar depois de medir o tamanho do resumo.
- Stream ao vivo por SSE ou `onSnapshot`: o polling de 15 s com run ativa basta para o MVP e não muda o
  orçamento de leitura da `firestore-read-budget`.
- Execuções da nuvem: a `cloud-routines-runner` já está em `main`, mas a sessão na nuvem tem URL própria e não
  passa pelo stream do runner local; ficam para depois.
- Custo da execução: fora do escopo do board por decisão.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema do evento resumido e do lote enviado pelo runner; limites de tamanho |
| `packages/sdk` | Listar execuções de um card e ler o resumo de uma execução |
| `apps/api` | Rotas de leitura com `requireBoardApi` (capacidade `view`); escrita do lote na rota do runner; TTL |
| `apps/runner` | Resumo e máscara do stream; envio em lote |
| `apps/app` | Seção Execuções no detalhe do card, com estados vazio e carregando |
| Infra/env | Política de TTL na coleção nova; nenhum serviço externo |

## Riscos e trade-offs

- Escrita no Firestore: um lote a cada heartbeat (30 s) numa etapa de 45 min são cerca de 90 escritas por
  run. A cota grátis do Firestore é de 20 mil escritas por dia (não reconferido nesta rodada; ver a
  `firestore-read-budget`), então cabe, mas o `/analyze` precisa medir.
- Vazamento: o agente lê `.env` e arquivos com segredo. A máscara reduz o risco, e o corte deixa
  `tool_result` de fora por isso.
- Conteúdo do resumo é dado escrito por um agente que leu conteúdo não confiável; a tela renderiza como texto,
  nunca como HTML.

## Sinais de pronto

- Uma etapa que falhou mostra, no card, as três tentativas com duração e motivo, e a última ferramenta que o
  agente chamou antes de parar, sem abrir o terminal.
- Nenhum token `kbl_`/`kbr_` aparece no resumo gravado (teste de máscara).

## Perguntas em aberto

- Mostrar as mensagens dos subagentes no resumo? — **recomendação:** só as chamadas de ferramenta deles, que o
  stream já traz sem flag extra.

## Entrega

Entregue pela PR #46 (`feat/run-session-log`), mergeada em `main` em 2026-12-03 sem o fechamento na branch. A auditoria
de 2026-12-09 conferiu os quatro itens do corte no código de `main` (`498c2332`); a evidência está na seção "Entregues"
do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` rodou as suítes (app 1243, api 1954, runner 302,
contrato 484, emulador 186) e dirigiu o app com runner e agente de teste em claro, escuro e 390 px. Ficaram sem
medição o papel `viewer` real, o executor de teste e o poll de 15 s.

O que saiu diferente do texto acima:

- A aba Execuções mostra as 50 runs mais recentes.
- O tipo do evento resumido está em `sessionLog.ts` do contrato. O runner usa uma cópia própria da máscara de
  segredos, e um teste acusa quando as duas divergem; a API mascara de novo ao gravar.
- O fim da sessão também segue no `finish`, além dos lotes do heartbeat.
- O polling da execução aberta continua até 5 minutos depois do fim da run, à espera do fim da sessão, ou até ela
  fechar.
