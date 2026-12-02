---
slug: run-heartbeat-lease
title: Etapa encerrada quando o runner para de dar sinal
task: -
spec: run-heartbeat-lease
branch: -
epic: -
updated: 2026-12-02 02:08
---

# Pipeline: etapa encerrada quando o runner para de dar sinal

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 01:23 | analyze/plan.md | Run local pega e sem heartbeat há 3 min fecha no tick com `runner_lost` (retentável); `lastHeartbeatAt` na escrita que o heartbeat já faz; motivo no card e no evento de nova tentativa; `finish` de runner perdido não escreve no card |
| develop | done    | 2026-12-02 01:36 | develop/handoff.md | `runner_lost` no contrato, `lastHeartbeatAt` no heartbeat, `findLost` no tick (helper `endRunsWithoutRunner`), `finish` sem nota, copy no card e na descoberta; gates verdes sem `--force` |
| review  | done    | 2026-12-02 01:50 | review/review.md | `findLost` passa a esperar o primeiro heartbeat (clone e install rodam sem heartbeat e derrubavam run saudável); push da sessão antiga vai para backlog; gates verdes sem `--force` |
| test    | done    | 2026-12-02 02:08 | test/report.md  | 10 de 10 critérios; os 7 itens do review medidos com runner real (install de 200 s, `kill -9`, `SIGSTOP`/`SIGCONT`) contra emulador; `runnerLost.emulator.test.ts` novo (4 casos); `pnpm stack:run pnpm test` 14/14 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito dentro de um `/cycle` autônomo. As sete decisões abertas (janela, escrita, notificação, token,
  runs antigas, nomes, copy) foram tomadas sem perguntar e estão em "Perguntas em aberto" do plano.
- A notificação continua sem o motivo: o arquivo dela pertence a outra spec desta rodada (P3 do plano).
