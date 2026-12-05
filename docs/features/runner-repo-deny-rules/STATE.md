---
slug: runner-repo-deny-rules
title: Sessões do runner respeitam as regras deny do repositório
task: -
spec: runner-repo-deny-rules
branch: feat/runner-repo-deny-rules
epic: -
updated: 2026-12-04 21:36
---

# Pipeline: sessões do runner respeitam as regras deny do repositório

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 21:04 | analyze/plan.md | `readDenyList` lê `permissions.deny`, que entra no `--disallowedTools` em toda etapa e nos dois modos; regra nas duas listas sai do `--allowedTools`; log com a contagem; medição com `claude` real (M1 a M5) encomendada ao `/test` |
| develop | done    | 2026-12-04 21:12 | develop/handoff.md | `readDenyList` + `--disallowedTools` nos dois modos, regra negada sai do `--allowedTools`, log com a contagem; 357 testes do runner passando; M1 a M5 ficam para o `/test` |
| review  | done    | 2026-12-04 21:16 | review/review.md | Nada bloqueante; duas frases do `CONTRACT.md` corrigidas; filtro de `-`, união com as negações do runner e `--disallowedTools` nos dois modos conferidos por leitura; M1 a M5 ficam para o `/test` (expectativa do M5 no plano está errada) |
| test    | done    | 2026-12-04 21:36 | test/report.md | M1/M2/M5 e Read medidos com `claude` 2.1.337 (a CLI já aplicava o `deny` do arquivo; a flag do runner nega em `acceptEdits` e `skip`); M3/M4 só no nível do `argv` e de `runJob`; 362 testes do runner (5 novos), `pnpm check` e `stack:run pnpm test` verdes |
| observe | pending | -                | -               | - (opcional) |

## Notas

- Análise feita em modo board dentro de um ciclo, sem perguntas; as decisões estão na seção "Decisões tomadas sem
  você" do plano.
- Pela documentação do Claude Code, o `deny` do `.claude/settings.json` não espera a confiança no workspace. A medição
  M1/M2 do `/test` confirma ou derruba isso; a cópia do runner fica de qualquer jeito (ver plano, pergunta 3).
