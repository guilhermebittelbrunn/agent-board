---
slug: protected-branch-guard
title: Bloqueio de branch protegida aplicado pelo runner
task: -
spec: protected-branch-guard
branch: feat/protected-branch-guard
epic: -
updated: 2026-12-02 03:08
---

# Pipeline — Bloqueio de branch protegida aplicado pelo runner

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 02:36 | analyze/plan.md | Job do claim leva `protectedBranches`; o runner passa por `--settings` um hook PreToolUse que recusa commit, envio para branch protegida e envio forçado, e avisa o card com `post_update`. |
| develop | done    | 2026-12-02 02:47 | develop/handoff.md | Hook `PreToolUse` do runner por `--settings` recusa commit/envio em branch protegida e envio forçado nos dois modos (medido com `claude` real); `disableAllHooks: false` adicionado, contra o plano, porque o do repositório desligava o hook. |
| review  | done    | 2026-12-02 02:58 | review/review.md | Sem bloqueante; parser endurecido (crase, palavras reservadas, `cd`, caixa do `git`), nota de envio forçado sem texto livre e escrita do stdout antes do `exit`; `disableAllHooks: false` mantido e documentado em `DECISIONS.md`. |
| test    | done    | 2026-12-02 03:08 | test/report.md  | 14 critérios passaram, sem defeito; 20 testes novos no runner (parser e hook como processo); `claude` real confirmou recusa, nota no card pela API e hook do repositório no `runJob`. |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito dentro de um `/cycle` autônomo; as decisões estão em "Perguntas em aberto" do plano, com a opção adotada.
- O `/develop` começa por um smoke do `--settings` com o `claude` instalado (passo 0 da seção 10.8 do plano).
- Develop corrigiu a decisão 2 do plano (`disableAllHooks`): ver "Correção do plano" em `develop/handoff.md`. Fica como decisão em aberto para você.
- Review: a branch atual (`guilhermebittelbrunn/chore-claude-run-cycle`) falha no regex; o nome definido para a feature é `feat/protected-branch-guard`, a criar antes do primeiro commit.
