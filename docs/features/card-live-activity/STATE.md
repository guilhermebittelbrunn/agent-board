---
slug: card-live-activity
title: Card no quadro mostra a última ação do agente
task: -
spec: card-live-activity
branch: feat/card-live-activity
epic: -
updated: 2026-12-19 12:30
---

# Pipeline: Card no quadro mostra a última ação do agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 11:08 | analyze/plan.md | Heartbeat grava `lastAction` mascarado na execução (sem escrita nem leitura a mais); a lista de cards devolve `meta.liveActivity` a partir das execuções que o `tick` já lê; o app copia para o card e mostra uma linha truncada com tempo no Quadro e na Lista |
| develop | done    | 2026-12-19 11:25 | develop/handoff.md | `lastAction` gravado no heartbeat e devolvido em `meta.liveActivity`; linha no Quadro e na Lista; gates estáticos e testes passam, emulador e UI ficam para o /test |
| review  | done    | 2026-12-19 11:33 | review/review.md | Sem bloqueante; relógio da linha só monta com ação e `<time>` sem aviso de hidratação; segredo mascarado, zero leitura por card e revisão do board intacta confirmados por leitura |
| test    | done    | 2026-12-19 12:30 | test/report.md  | 13 critérios passam; 2 testes de emulador e 9 de app novos fecham lacunas do review; Quadro e Lista vistos em claro, escuro e 390 px; latência real com runner e render count ficam abertos |
| observe | pending | -                | -               | - (opcional) |

## Notas

- Análise dentro de um ciclo do agent-board, sem perguntas. As 15 decisões estão na seção 13 do plano; cinco são
  de produto (D9 a D13: forma da linha, texto do tempo, marca de subagente, nome acessível e posição).
- A escolha de guardar na execução, e não no card, vem da conta da seção 2.1: no card, cada heartbeat subiria a
  revisão do board e tiraria o poll do modo `unchanged`.
- O `/test` precisa de runner local com duas etapas rodando para medir a latência real (F1). Sem runner, a linha
  pode ser produzida gravando `lastAction` numa execução ativa pelo emulador.
