---
slug: unblock-on-delivery
title: Tarefa bloqueada é liberada e pode começar sozinha quando a dependência é entregue
task: -
spec: unblock-on-delivery
branch: feat/unblock-on-delivery
epic: -
updated: 2026-12-24 14:05
---

# Pipeline: tarefa bloqueada é liberada e pode começar sozinha quando a dependência é entregue

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 13:10 | analyze/plan.md | Fila `releaseQueue` no board, escrita na transação do merge; relê o backlog só se houver dependente, avisa (`card_released`) e dispara os cards com `startOnRelease` pela credencial de quem marcou (gatilho `dependency`); Sincronizar e Aprovar usam a mesma função |
| develop | done    | 2026-12-24 13:30 | develop/handoff.md | Marca "Começar quando liberar", fila de liberação no merge, aviso `card_released` e GitHub falso que entrega a spec; lint, typecheck, testes e emulador passaram; nada percorrido no produto |
| review  | done    | 2026-12-24 13:38 | review/review.md | Aprovado com correções, sem bloqueante: relógio do sync lido depois do GitHub, erro num card não derruba a rodada, texto do aviso e nome acessível dos botões; typecheck, lint e `apiErrors` passaram |
| test    | done    | 2026-12-24 14:05 | test/report.md  | Aprovado sem defeito da tarefa: F1, F3, F4, F6 a F10, papéis e interface medidos no produto; unit, emulador e e2e passaram; quadro parado não se atualiza sozinho (anterior à tarefa, sugestão) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 17 decisões estão na seção 11 do plano, com a regra
  usada.
- O GitHub falso não altera arquivos ao mergear. Sem o ajuste da seção 10.3, o `/test` não consegue percorrer o fluxo.
- Pendência de infra já registrada em `docs/PRE-PRODUCTION.md`: evento `Pull request` do GitHub App.
