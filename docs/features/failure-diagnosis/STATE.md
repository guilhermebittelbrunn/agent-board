---
slug: failure-diagnosis
title: Falha da etapa explicada, com a próxima ação sugerida
task: -
spec: failure-diagnosis
branch: feat/failure-diagnosis
epic: -
updated: 2026-12-23 05:22
---

# Pipeline: falha da etapa explicada, com a próxima ação sugerida

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-23 04:28 | analyze/plan.md | `describeFailure` no contrato (causa e ação para os 13 motivos de fim), `cliError` do runner ao `run` e ao `lastRun` pelo `complete_stage`, faixa no card falho com a ação em destaque e a mesma causa na lista de execuções |
| develop | done    | 2026-12-23 04:43 | develop/handoff.md | Contrato, runner, API, faixa no card falho, `?run=` e textos prontos; `pnpm turbo run test` 13/13, sem passada de browser |
| review  | done    | 2026-12-23 04:52 | review/review.md | Sem bloqueante; três correções commitadas (painel remontava e perdia o comentário, `cliError` com o runner interrompendo, frase do erro sem nome) |
| test    | done    | 2026-12-23 05:20 | test/report.md  | 16/17 critérios; CLI real confirmou `error`; aberto: registro oferecido quando a sessão não abriu (risco já aceito no plano) |
| observe | done    | 2026-12-23 05:22 | observacao.md   | Causa e ação sugerida na falha do card, registro da sessão por endereço e aviso de atualizar o runner nas máquinas; falha antes da sessão ainda oferece o registro |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 14 decisões estão na seção 11 do plano, com a regra
  usada.
- As linhas citadas no plano são de `origin/main` em `e793f5d9`. O `/develop` começa pelo merge da base.
- `server_error` e `max_output_tokens` não são `subtype` do resultado da CLI, como a spec supõe: vêm no campo `error`
  da mensagem do assistente (seção 1.1). O `/test` confere com um `claude -p` real.
