---
slug: usage-limit-pause
title: Etapa espera o limite da assinatura voltar em vez de falhar
task: -
spec: usage-limit-pause
branch: feat/usage-limit-pause
epic: -
updated: 2026-12-02 15:28
---

# Pipeline: etapa espera o limite da assinatura voltar em vez de falhar

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 14:28 | analyze/plan.md | Motivo `usage_limited` e disparo `usage_limit` no contrato; parser de limite no runner; espera pelo `notBefore` sem gastar tentativa (60 min uma vez sem hora); trava `usageLimitedUntil` nos runners da pessoa com adiamento no `claim`; rota `run-now`; selo e botões no card |
| develop | done    | 2026-12-02 14:54 | develop/handoff.md | Motivo `usage_limited` ponta a ponta: parser no runner, espera com `notBefore` sem gastar tentativa, trava `usageLimitedUntil` nos runners da pessoa, rota `run-now`, selo e botões no card; gates verdes |
| review  | done    | 2026-12-02 15:02 | review/review.md | Sem bloqueante; parser passa a ler "will reset at" e "Rodar agora" ganha trava de duplo clique; selo sem data para reset além de 24 h fica para decisão |
| test    | done    | 2026-12-02 15:28 | test/report.md | Testes verdes (app 1132, api 1794, runner 254, emulador 175); 3 testes novos; selo, Rodar agora e Cancelar espera percorridos em claro, escuro e 390 px; selo sem data além de 24 h segue para decisão |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- A spec foi aprovada no board e passou para `in-progress`, com `feature: usage-limit-pause`.
- Análise feita dentro de um ciclo, sem perguntas: as 14 decisões estão na seção 12 do plano.
- A referência 57096 da spec não foi lida (fetch recusado na sessão). As fixtures do parser saem da doc oficial
  de erros do Claude Code.
- Deploy: a API sobe antes de instalar o runner novo.
