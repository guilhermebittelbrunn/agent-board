---
slug: branch-por-ciclo-e-ciclos
title: Branch por ciclo e ciclos simultâneos
task: -
spec: branch-por-ciclo-e-ciclos
branch: feat/branch-por-ciclo-e-ciclos
epic: -
updated: 2027-01-02 01:58
---

# Pipeline — Branch por ciclo e ciclos simultâneos

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2027-01-02 01:06 | analyze/plan.md | Quatro partes em 28 blocos: branch `cycle/*` com fila de integração no runner local (run `cycle`), PR única para a `main`, dependências no ciclo, até três ciclos, retirar e reverter tarefa |
| develop | partial | 2027-01-02 01:58 | develop/handoff.md | B1 a B7 de 28 commitados e B8 em parte; próximo: o resto do B8 (integrar a tarefa na branch do ciclo). Nenhum ciclo usa branch até o B14 |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Entrega única, sem épico: a spec vai inteira nesta branch. O `/develop` pode precisar de mais de uma execução e
  retoma pelo primeiro bloco sem commit da tabela de progresso em `develop/handoff.md`.
- Planejado dentro de um ciclo, sem ninguém para responder. As 17 decisões e a regra de cada uma estão na seção 18 do
  plano.
- A documentação do GitHub não foi lida (web sem permissão). A seção 17 do plano lista o que o `/test` precisa medir
  num repositório real.
- Na publicação, a API vai antes do runner: o runner novo anuncia um tipo de execução que a API antiga recusa.
