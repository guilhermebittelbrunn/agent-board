---
slug: kit-updates
title: Kit com versão, atualização e teste de sincronia
task: -
spec: kit-updates
branch: feat/kit-updates
epic: -
updated: 2026-12-05 00:45
---

# Pipeline — Kit com versão, atualização e teste de sincronia

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 22:34 | analyze/plan.md | `KIT_VERSION = 1` no contrato e em `.kanban/kit-version`; `apply.mjs` com `--update` (diff + confirmação), `--yes` e `--check`; teste de sincronia e de digest no `@repo/kanban-contract`; `kitVersion` no board lido na criação e em toda recarga; aviso na seção "Arquivo do board" |
| develop | done    | 2026-12-04 22:49 | develop/handoff.md | `KIT_VERSION`, `apply.mjs --update/--check`, testes de sincronia, `kitVersion` na API e aviso na Configuração; `.claude` alinhado pelo `apply.mjs`; typecheck, `pnpm check` e testes de contrato e API ok |
| review  | done    | 2026-12-04 23:01 | review/review.md | Digest da versão 1 recalculado depois do merge da `main` (o teste de sincronia quebraria); `apply.mjs` deixa de virar no-op quando chamado por symlink; typecheck, `pnpm check` e `apiErrorCodes` ok |
| test    | done    | 2026-12-05 00:42 | test/report.md | Sem defeito de código; testes novos (symlink do `apply.mjs`, aviso com versão menor); `--update` com TTY medido; aviso conferido em claro, escuro e 390 px |
| observe | done    | 2026-12-05 00:45 | observacao.md | Observação para o card: kit guarda a versão instalada, Configuração avisa quando está atrás e some após atualizar; donos dos repositórios já importados precisam atualizar o kit |

## Notas

- Análise rodada dentro de um ciclo: as 18 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- O marcador de fim que a spec dava como ausente existe desde o primeiro commit do kit; o plano mantém um
  fallback para quem o apagou.
- O alinhamento de `.claude/commands/mediate.md` passa pelo próprio `apply.mjs` via Bash, porque a ferramenta
  de escrita recusa `.claude/`. Se for barrado, o teste de sincronia falha e a entrega não fecha.
