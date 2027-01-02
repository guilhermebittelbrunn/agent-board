---
slug: preciso-que-voce-melhore-a-2
title: Instalação do runner por sistema operacional, com correções para Linux e Windows
task: -
spec: preciso-que-voce-melhore-a-2
branch: feat/preciso-que-voce-melhore-a-2
epic: -
updated: 2027-01-02 00:42
---

# Pipeline: Instalação do runner por sistema operacional, com correções para Linux e Windows

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2027-01-01 23:53 | analyze/plan.md | Runner: instalador usa `~/.local/bin`, systemd conferido antes de gravar, avisos no `doctor` e recusa no Windows nativo; app: abas por sistema lidas no servidor e 17 problemas comuns |
| develop | done    | 2027-01-02 00:12 | develop/handoff.md | Runner com fallback no instalador, checagem de systemd, avisos no `doctor` e recusa no Windows; abas por sistema e 17 problemas comuns; `turbo run lint typecheck test` 27/27; nada visto em browser |
| review  | done    | 2027-01-02 00:22 | review/review.md | Sem bloqueante; seis correções (linha de `PATH` antes do login do Claude Code, comandos do `SETUP.md`, textos e `doctor`); dez itens para medir no `/test` |
| test    | done    | 2027-01-02 00:40 | test/report.md   | Sem defeito da tarefa; app 173 e runner 162 testes; tela e Ubuntu 24.04 medidos; Windows, WSL2, systemd real e AppArmor não verificados |
| observe | done    | 2027-01-02 00:42 | observacao.md | Resumo para o card: as abas por sistema, o instalador no Linux, a recusa no Windows nativo e o aviso de QA sobre os cenários não executados |

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas. As 21 decisões e a regra de cada uma estão na seção 11 do plano.
- Sem SDK, API, contrato, código de erro, índice, regra do Firestore ou variável de ambiente.
- systemd real, AppArmor e tudo que roda em Windows ou WSL2 não se provam nesta máquina; saem do `/test` como não verificados.
- O QA não usa a pasta real `~/.agent-board-runner` desta máquina, que roda a própria sessão.
