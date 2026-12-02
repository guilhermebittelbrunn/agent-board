---
slug: runner-service
title: Runner como serviço da máquina e aviso de runner fora do ar
task: -
spec: runner-service
branch: feat/runner-service
epic: -
updated: 2026-12-02 04:04
---

# Pipeline: runner como serviço e aviso de runner fora do ar

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 03:16 | analyze/plan.md | `agent-board-runner service install\|uninstall\|status` (launchd/systemd de usuário), `SIGTERM` gracioso (A36), notificação `runner_offline` para quem disparou e o comando na tela de credenciais |
| develop | done    | 2026-12-02 03:29 | develop/handoff.md | Serviço launchd/systemd, `SIGTERM` gracioso, `runner_offline` e passo no painel; desvio: `install` aceita reinstalar sobre o próprio serviço |
| review  | done    | 2026-12-02 03:45 | review/review.md | Cinco 🟡 corrigidos (uninstall de runner revogado, colisão de id curto, quebra de linha na unit, espera no uninstall, `stage_failed` isolado de falha do aviso novo); branch proposta `feat/runner-service` |
| test    | done    | 2026-12-02 04:04 | test/report.md  | 15 testes novos (runner 220, api 1751), pnpm test 14/14; launchd real: reinstalar, uninstall com etapa e de runner revogado ok; bootout não bloqueia (41 ms); runner_offline no sino; 🔒 systemd e reboot |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito dentro de um `/cycle`, sem perguntas: as dez decisões estão em "Perguntas em aberto" do plano.
- O working tree tem quatro features não commitadas. Este plano toca dois arquivos que elas também editam,
  `packages/internationalization/translations/apps/app/pages/common/boards.ts` e `docs/SETUP.md`, em regiões
  diferentes (lista em 10.7 do plano).
