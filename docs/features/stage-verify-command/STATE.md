---
slug: stage-verify-command
title: Runner roda os gates do repositório antes de aceitar o sucesso da etapa
task: -
spec: stage-verify-command
branch: feat/stage-verify-command
epic: -
updated: 2026-12-25 01:51
---

# Pipeline: runner roda os gates do repositório antes de aceitar o sucesso da etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 23:24 | analyze/plan.md | `verify` opcional por etapa; hook em `complete_stage` segura o `success`, o processo do runner roda o comando e relata pelo heartbeat, a API só aceita com medição e converte a 2ª falha em `needs_rework` ou `failed`; bloco "Verificação do runner" no relatório |
| develop | done    | 2026-12-25 01:12 | develop/handoff.md | retrabalho: `focus-visible:ring-inset` na caixa "Final da saída"; typecheck, `pnpm check` e 38 testes do relatório passam; efeito visual a verificar no `/test` |
| review  | done    | 2026-12-25 01:17 | review/review.md | segunda passada: retrabalho do anel de foco confere por leitura; sem bloqueante e sem correção de código; 4 itens de foco para o `/test` |
| test    | done    | 2026-12-25 01:48 | test/report.md  | segunda passada: anel de foco confirmado em claro, escuro e 390 px; `pnpm test` com emulador e e2e 25/25 passam; 14 de 14 critérios |
| observe | done    | 2026-12-25 01:51 | observacao.md | observação de card com verificação medida pelo runner, avisos de ordem de deploy (API antes do runner) e recarga do board |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 18 decisões estão na seção 11 do plano, com a regra
  usada.
- A spec depende de `stage-push-check`, que ainda não foi construída. O plano segue sem ela e não implementa nada dela.
- O hook foi testado com `claude -p` 2.1.356 e um servidor MCP falso (seção 1.1). O `/test` repete com o runner real.
- A API precisa ir ao ar antes do runner atualizado, e o board precisa recarregar a configuração depois do merge.
