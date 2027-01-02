---
slug: preciso-que-voce-melhore-a-2
title: Instalação do runner por sistema operacional, com correções para Linux e Windows
task: -
spec: preciso-que-voce-melhore-a-2
branch: feat/preciso-que-voce-melhore-a-2
epic: -
updated: 2027-01-01 23:53
---

# Pipeline: Instalação do runner por sistema operacional, com correções para Linux e Windows

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2027-01-01 23:53 | analyze/plan.md | Runner: instalador usa `~/.local/bin`, systemd conferido antes de gravar, avisos no `doctor` e recusa no Windows nativo; app: abas por sistema lidas no servidor e 17 problemas comuns |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas. As 21 decisões e a regra de cada uma estão na seção 11 do plano.
- Sem SDK, API, contrato, código de erro, índice, regra do Firestore ou variável de ambiente.
- systemd real, AppArmor e tudo que roda em Windows ou WSL2 não se provam nesta máquina; saem do `/test` como não verificados.
- O QA não usa a pasta real `~/.agent-board-runner` desta máquina, que roda a própria sessão.
