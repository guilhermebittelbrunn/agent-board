---
slug: interrupted-stage-resume
title: Etapa interrompida pelo limite de uso ou pelo prazo continua da mesma sessão
task: -
spec: interrupted-stage-resume
branch: feat/interrupted-stage-resume
epic: -
updated: 2026-12-25 00:45
---

# Pipeline: etapa interrompida continua da mesma sessão

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 18:21 | analyze/plan.md | `retry` e `usage_limit` passam a levar `continuation`; a API liga a próxima execução à pasta no fechamento ou no `finish`; soltura 15 min depois da hora marcada; recomeço na mesma execução se a pasta sumiu ou a sessão não abre; uma retomada por prazo |
| develop | done    | 2026-12-24 18:45 | develop/handoff.md | slice completo: contrato, SDK, API, app, i18n e runner; gates e emulador passaram; tela não verificada em browser |
| review  | done    | 2026-12-24 18:56 | review/review.md | segue para o `/test`; seis achados corrigidos (entrega do trabalho no claim, pasta cortada no meio de um merge, "Rodar agora" fora de hora, texto da pasta guardada, docs); gates estáticos passaram; 11 itens para medir |
| test    | done    | 2026-12-25 00:45 | test/report.md  | sem defeito; unitários passaram; 4 falhas de Storage fora do diff; prazo de ponta a ponta não medido |
| observe | done    | 2026-12-25 00:45 | observacao.md   | observação para o card em 2 parágrafos e um aviso de ordem de deploy (servidor antes do programa das máquinas) |

## Notas

- Análise feita dentro de um ciclo, sem perguntas: as 19 decisões estão na seção 11 do plano, oito delas de produto.
- O consumo de uma sessão retomada não foi medido. O procedimento está na seção 4.10 do plano.
- `feat/failure-diagnosis` e `feat/run-steering` mexem nos mesmos arquivos e não estão em `main`. O `/develop` começa com um merge de teste contra as duas e contra `feat/agent-config-from-base`.
- Deploy: a API sobe antes do runner novo.
