---
slug: runner-secret-scan
title: Runner barra segredo antes do commit do agente
task: -
spec: runner-secret-scan
branch: feat/runner-secret-scan
epic: -
updated: 2026-12-04 22:25
---

# Pipeline: runner barra segredo antes do commit do agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 21:41 | analyze/plan.md | Bloco `secretScan` (ligado por padrão) no board.yml e no job; o hook `PreToolUse` do runner roda o Gitleaks com `--redact` antes de `git commit` (índice, reproduzindo os `git add` da mesma linha num índice temporário) e de `git push` (`--not --remotes`), recusa com arquivo, linha e regra e avisa o card por `post_update`; sem Gitleaks, falha aberta com aviso na nota de início |
| develop | done    | 2026-12-04 22:00 | develop/handoff.md | Bloco `secretScan` no contrato e no job; `secret-scan.ts` e o hook do runner varrem commit e push com o Gitleaks real (smoke 8.30.1 ok), falha aberta com aviso no card; 391 testes do runner e `turbo lint typecheck test` verdes |
| review  | done    | 2026-12-04 22:12 | review/review.md | Corrigido: o hook varria e reproduzia `git add` em repositório fora do clone, rodando filtro/fsmonitor fora do sandbox; agora só varre o clone do card. Typecheck e `pnpm check` limpos; suíte fica para o `/test` |
| test    | done    | 2026-12-04 22:25 | test/report.md | Sem defeito de código: runner 398, api 2026, contrato 523 testes e `stack:run pnpm test` verdes; +7 testes (escopo do clone, `fsmonitor` aninhado); Gitleaks real e sessão do `claude` seguem 🔒 (roteiro manual); relatório em test/report.md |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board dentro de um ciclo: 17 decisões tomadas pela escada do ciclo, listadas em "Decisões tomadas sem você" do plano; nenhuma pergunta em aberto.
- O `/develop` começa pelo smoke do Gitleaks `8.30.1` (passo 0 da seção 10.8 do plano): as flags não foram conferidas nesta análise.
