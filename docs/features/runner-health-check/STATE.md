---
slug: runner-health-check
title: Runner avisa o board quando o login do Claude vai expirar
task: -
spec: runner-health-check
branch: feat/runner-health-check
epic: -
updated: 2026-12-02 17:40
---

# Pipeline: runner avisa o board quando o login do Claude vai expirar

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 15:37 | analyze/plan.md | `doctor` e checagem periódica no runner (`claude auth status --json`, git, gh, Node), `health` opcional no poll, runner sem login fora da escolha de executor (`no_executor`/`no_runner`), selo "Pronto"/"Não pronto" em Minhas credenciais e `claude setup-token` no `SETUP.md` |
| develop | done    | 2026-12-02 16:05 | develop/handoff.md | Contrato, `health.ts` do runner com `doctor` e monitor, `claim` que não entrega etapa a runner sem login, `isRunnerAvailable` na escolha de executor, selo na `RunnerList`, textos e docs; testes do plano verdes |
| review  | done    | 2026-12-02 16:09 | review/review.md | Sem bloqueante; três correções (aviso de login interativo sem data, conjunto de bloqueio exportado pelo contrato, tempo de liberação no `SETUP.md`) e oito itens para o `/test` medir |
| test    | done    | 2026-12-02 17:40 | test/report.md | Suítes e `pnpm test` do root verdes; pilha própria percorrida (Não pronto, Pronto, aviso sem data, runner antigo, recuperação em ~5 min); só o `503` literal ficou 🔒; relatório em `test/report.md` |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito dentro de um ciclo, sem perguntas: as dezesseis decisões estão na seção 13 do plano, com a regra usada.
- O formato de `claude auth status --json` foi medido com a CLI 2.1.321 (login interativo, token, chave de API e sem
  login). O plano lista só os campos lidos; e-mail e organização não foram gravados.
