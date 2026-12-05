---
id: flow-metrics
title: Números do fluxo para medir os gates
status: proposed
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: [board-activity-log]
contends_on: []
feature: null
updated: 2026-12-04
---

# Números do fluxo para medir os gates

> **Resumo**
> - **O quê:** uma tela por board com os números de um período: specs que chegaram a Aguardando PR e a Concluído, quantas vezes alguém precisou intervir (responder, mover, rodar de novo), falhas por etapa e por motivo, e tempo médio em cada etapa.
> - **Por quê:** os gates G2, G3 e G4 do roadmap pedem "o número que o provou", e hoje esse número sai de contar commits e ler timeline à mão.
> - **Status:** `proposed` · valor médio · esforço M · time. Voltou de `deferred` em 2026-12-04, por decisão do usuário: a `board-activity-log`, motivo do adiamento, foi entregue pela PR #37 em 2026-12-02.
> - **Próximo passo:** aprovar no board; depois, `/analyze flow-metrics`. Antes do `/analyze`, saber que as ações de pessoas ficaram no `cardEvent` (tipo `action`), não no `boardActivity`, e que contar por período pede um índice `cardEvent (boardId, type, createdAt)` que ainda não existe.

## Problema

O [`ROADMAP.md`](../../docs/board/ROADMAP.md) diz que, ao cumprir um gate, se registra a data e o número que
o provou. O G4 é "uma semana em que o backlog anda sem você arrastar card". Hoje não dá para responder isso
pelo board: o card guarda só o último `movedByUserId`, os ciclos têm contadores próprios e as runs têm
`endReason`, mas nada junta isso num período. Também não há como ver qual etapa mais falha ou qual motivo
mais aparece, o que diria onde investir antes do próximo gate.

## O que já existe no repo

- `apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:59`: grava `movedByUserId`, só o último.
- `packages/kanban-contract/src/run.ts:11-85`: status e motivos de fim da run (`agent`, `timeout`,
  `no_runner`, `turn_limit`, ...), que a coleção `run` já guarda com `triggeredBy`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cycleCounters.ts:16-34`: contadores e duração, só dentro de um ciclo.
- `packages/kanban-contract/src/cardEvent.ts`: eventos `question` e `answer` na timeline.
- **Lacuna:** nenhuma agregação por período e nenhuma tela de números; as ações humanas que não viram
  evento (mover, aprovar, parar) não são contáveis, e é isso que a `board-activity-log` resolve.

## Referências

- [`ROADMAP.md`](../../docs/board/ROADMAP.md) (gates G2 a G4 e "Quando revisar este arquivo").
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#quanto-custa-rodar): o board não mostra custo; esta spec mostra
  contagens e tempos, não valores.
- [Track Copilot sessions](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/track-copilot-sessions)
  (GitHub Docs, coletado em 2026-12-01) mostra duração por sessão; nenhuma das quatro ferramentas de
  [`DECISIONS.md`](../../docs/board/DECISIONS.md#construir-ou-adotar) documenta métricas de fluxo por etapa
  (não confirmado para Claude Code Projects). Prevalência baixa: o valor vem do gate, não do mercado.

## Proposta — corte de MVP

- [ ] Página "Números" no board, com período de 7 ou 30 dias, mostrando: specs que chegaram a Aguardando PR,
  specs em Concluído, intervenções humanas (respostas, movimentos manuais, "rodar de novo", paradas) e dias do
  período sem nenhuma intervenção.
- [ ] Falhas por etapa e por motivo de fim, e novas tentativas que deram certo.
- [ ] Tempo médio de cada etapa, contando só as runs que terminaram com sucesso.
- [ ] Os números vêm das coleções que já existem mais o registro da `board-activity-log`, calculados sob
  demanda com teto de leitura; qualquer membro com `view` vê.

### Fora do corte

- Gráficos e séries históricas: a primeira versão é uma tabela de números.
- Comparação entre boards e exportação.
- Custo ou tokens: fora do escopo por decisão.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Definição do que conta como intervenção humana, para API e app usarem a mesma regra |
| `packages/sdk` | Leitura dos números de um board por período |
| `apps/api` | Rota de leitura com `requireBoardApi` (`view`); consultas por período |
| `apps/app` | Página Números com estados vazio e carregando |
| Infra/env | Índices compostos por board e data nas coleções consultadas |

## Riscos e trade-offs

- Leitura: um cálculo de 30 dias pode ler centenas de documentos. A cota grátis já estourou uma vez
  (`docs/PRE-PRODUCTION.md`, 2026-11-29); o `/analyze` precisa escolher entre agregado gravado no fim de cada
  run e cálculo com cache.
- "Intervenção" é uma definição de produto; mal definida, o número do G4 mente.

## Sinais de pronto

- Ao fim de uma semana com ciclo agendado, a página mostra quantos dias passaram sem intervenção e esse número
  pode ser copiado para o `ROADMAP.md` como prova do gate.

## Perguntas em aberto

- Responder uma pergunta do agente conta como intervenção? — **recomendação:** contar à parte. O G4 diz que
  pergunta continua valendo e o gate mede se nada travou.
