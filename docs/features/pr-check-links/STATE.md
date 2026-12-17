---
slug: pr-check-links
title: Link de cada check da PR no card
task: -
spec: pr-check-links
branch: feat/pr-check-links
epic: -
updated: 2026-12-14 14:57
---

# Pipeline — Link de cada check da PR no card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-14 14:27 | analyze/plan.md | `url` opcional em `PullRequestCheck` (só `https`); status usa `target_url`, suíte usa o `html_url` do run que falhou (ou o primeiro), lido de `check-runs` só quando as suítes mudam; link no painel da PR e no relatório de não corrigíveis |
| develop | done    | 2026-12-14 14:45 | develop/handoff.md | Link do check no painel e no relatório do `/fix-checks`, com `https` validado em 3 pontos; falta a frase do Passo 5 nos dois `fix-checks.md` (edição bloqueada por permissão) |
| review  | done    | 2026-12-14 14:49 | review/review.md | Nenhum bloqueante e nenhuma correção de código; `https` validado em todas as entradas; frase dos dois `fix-checks.md` segue pendente (escrita recusada de novo) |
| test    | done    | 2026-12-14 15:20 | test/report.md | Suítes verdes (app 1871, api 2455, contrato 805, i18n 33, emulador 205); teste novo de markdown; validação visual não executada (painel inalcançável no emulador) e frase do `fix-checks.md` segue pendente |
| observe | done    | 2026-12-14 14:57 | observacao.md   | Observação para o card: o que era (verificações sem caminho até o erro) e o que muda (nome vira link seguro para a página da falha); sem aviso de ação |

## Notas

- Análise rodada dentro de um ciclo: as 13 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- A segunda fatia da spec (link de preview do deploy) ficou fora e vira spec separada.
