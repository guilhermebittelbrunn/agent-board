---
slug: runner-secret-scan
title: Runner barra segredo antes do commit do agente
task: -
spec: runner-secret-scan
branch: feat/runner-secret-scan
epic: -
updated: 2026-12-04 21:41
---

# Pipeline: runner barra segredo antes do commit do agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 21:41 | analyze/plan.md | Bloco `secretScan` (ligado por padrão) no board.yml e no job; o hook `PreToolUse` do runner roda o Gitleaks com `--redact` antes de `git commit` (índice, reproduzindo os `git add` da mesma linha num índice temporário) e de `git push` (`--not --remotes`), recusa com arquivo, linha e regra e avisa o card por `post_update`; sem Gitleaks, falha aberta com aviso na nota de início |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board dentro de um ciclo: 17 decisões tomadas pela escada do ciclo, listadas em "Decisões tomadas sem você" do plano; nenhuma pergunta em aberto.
- O `/develop` começa pelo smoke do Gitleaks `8.30.1` (passo 0 da seção 10.8 do plano): as flags não foram conferidas nesta análise.
