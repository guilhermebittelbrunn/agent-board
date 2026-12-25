---
slug: run-data-retention
title: Prints de cards fora do fluxo expiram sozinhos
task: -
spec: run-data-retention
branch: feat/run-data-retention
epic: -
updated: 2026-12-16 01:27
---

# Pipeline: Prints de cards fora do fluxo expiram sozinhos

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 00:53 | analyze/plan.md | `retention.imageDays` no `board.yml` (padrão 90, `0` desliga), cron diário `GET /cron/artifact-retention` que apaga os prints de cards em Concluído/Descartados há mais que o prazo (pelo `movedAt`), marca `artifact.expiredAt` e tira a capa; galeria e linha do tempo mostram "Print expirado" |
| develop | done    | 2026-12-16 01:02 | develop/handoff.md | Contrato, SDK, rota `/cron/artifact-retention`, varredura, galeria e chip "Print expirado" e docs prontos; testes unitários passam, teste de emulador escrito e não executado (JDK 17) |
| review  | done    | 2026-12-16 01:09 | review/review.md | Aprovado sem correção: cron com o mesmo desenho do `cycle-schedules`, varredura idempotente, índice existente; 4 sugestões 🟢 e teste de emulador ainda não executado (JDK 17) |
| test    | done    | 2026-12-16 01:24 | test/report.md | Cron medido ao vivo (cards: 2, images: 4, segunda rodada zerada, card no fluxo intacto), emulador 209 testes ok com JDK 21, "Print expirado" visto em claro, escuro e 390 px; 2 critérios 🔒 (imagem viva bloqueada pelo CSP da pilha; cron da Vercel) |
| observe | done    | 2026-12-16 01:27 | observacao.md | Prints de cards fora do fluxo expiram após 90 dias (prazo por board); aviso ao CTO sobre CRON_SECRET, armazenamento e primeira rodada sem carência |

## Notas

- Análise feita dentro de um ciclo, sem perguntas. As decisões estão na seção 12 do plano; as de produto são
  D1 (nome da chave), D5 (copy "Print expirado") e D10 (cards e boards apagados fora da varredura).
- Sem índice novo (reaproveita `card (boardId, lane, movedAt DESC)`), sem regra nova e sem variável nova. O
  cron novo no `apps/api/vercel.json` depende do `CRON_SECRET` que a agenda de ciclos já pede.
