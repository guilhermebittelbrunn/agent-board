---
slug: stage-verify-command
title: Runner roda os gates do repositório antes de aceitar o sucesso da etapa
task: -
spec: stage-verify-command
branch: feat/stage-verify-command
epic: -
updated: 2026-12-25 01:12
---

# Pipeline: runner roda os gates do repositório antes de aceitar o sucesso da etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 23:24 | analyze/plan.md | `verify` opcional por etapa; hook em `complete_stage` segura o `success`, o processo do runner roda o comando e relata pelo heartbeat, a API só aceita com medição e converte a 2ª falha em `needs_rework` ou `failed`; bloco "Verificação do runner" no relatório |
| develop | done    | 2026-12-25 01:12 | develop/handoff.md | retrabalho: `focus-visible:ring-inset` na caixa "Final da saída"; typecheck, `pnpm check` e 38 testes do relatório passam; efeito visual a verificar no `/test` |
| review  | done    | 2026-12-25 00:39 | review/review.md | sem bloqueante; cinco correções (máscara de segredo lenta, relógio da verificação, buffer, tradução do comando, comentário); 11 itens para o `/test` |
| test    | blocked | 2026-12-25 01:07 | test/report.md  | gate confirmado com runner e `claude -p` reais; falha: anel de foco cortado na caixa "Final da saída" (`StageVerification.tsx:121-126`) |
| observe | pending | -                | -               | - (opcional) |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 18 decisões estão na seção 11 do plano, com a regra
  usada.
- A spec depende de `stage-push-check`, que ainda não foi construída. O plano segue sem ela e não implementa nada dela.
- O hook foi testado com `claude -p` 2.1.356 e um servidor MCP falso (seção 1.1). O `/test` repete com o runner real.
- A API precisa ir ao ar antes do runner atualizado, e o board precisa recarregar a configuração depois do merge.
