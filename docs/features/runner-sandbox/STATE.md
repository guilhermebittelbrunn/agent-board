---
slug: runner-sandbox
title: Sessões do runner dentro do sandbox do Claude Code
task: -
spec: runner-sandbox
branch: feat/ui-ux-polish
epic: -
updated: 2026-12-03 09:56
---

# Pipeline: sessões do runner dentro do sandbox do Claude Code

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 09:13 | analyze/plan.md | Bloco `sandbox` opt-in no board.yml, leitura negada da pasta do runner sempre, `sandbox_unavailable` sem nova tentativa, `sandboxed` na run e na linha do tempo, seção só leitura na Configuração |
| develop | done    | 2026-12-03 09:26 | develop/handoff.md | Contrato, API, runner, app, i18n, kit e docs; recusa por sandbox antes de clonar; 464/16/1942/296/1291/33 testes, `pnpm check` limpo |
| review  | done    | 2026-12-03 10:02 | review/review.md | `.git/config` e `hooks/` do clone fora do `allowWrite`, `strictAllowlist` na rede, nota "atualize o runner" só com sessão aberta; gates ok |
| test    | done    | 2026-12-03 09:56 | test/report.md  | Suítes ok (api 1944, runner 302, app 1291, emulador 180); 6 sessões reais do `claude` 2.1.321 confirmam leitura, rede, git e precedência do sandbox; recusa por `--dangerously-skip-permissions` vista no board; push ao GitHub e upload à API real não medidos |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Rodada `/cycle`: nove decisões tomadas pela escada do ciclo, listadas em "Perguntas em aberto" do plano.
- Deploy: a API vai para produção antes de qualquer runner atualizado (exit novo `sandbox_unavailable`).
