---
id: conflict-free-spec-closing
title: Fechar uma spec sem gerar conflito no BACKLOG.md
status: done
value: alto
effort: M
audience: dx
phase: 3
area: [apps/api, packages/kanban-contract, .claude, kit]
depends_on: []
contends_on: ["apps/api/(shared)/lib/card-sync.ts", ".claude/skills/spec-audit/SKILL.md", "packages/kanban-contract/src/specBacklog.ts"]
feature: conflict-free-spec-closing
updated: 2026-12-24
---

# Fechar uma spec sem gerar conflito no BACKLOG.md

> **Resumo**
> - **O quê:** o fechamento de uma spec mexe só nos arquivos dela, e o board descobre o que foi entregue lendo as pastas.
> - **Por quê:** duas branches que fecham spec ao mesmo tempo conflitam quase sempre no mesmo arquivo de índice.
> - **Status:** `done` · valor alto · esforço M · dx
> - **Próximo passo:** nenhum; entregue

## Problema

Cada card fecha a própria spec na branch. Para isso, edita o `specs/BACKLOG.md` (fila, tabela de entregues, contadores) e o `specs/reference/AUDIT.md`. Quando duas PRs estão abertas, a primeira a entrar deixa a segunda em conflito.

Medição feita neste repositório em 2026-12-24 com `git merge-tree`, nos merges de `main` para branches de card desde 2026-12-07, sem as do Dependabot:

| Medida | Valor |
|--------|-------|
| Merges da base em branches de card | 75 |
| Com conflito | 46 |
| Com conflito só em `specs/` | 32 |
| Que envolvem `BACKLOG.md` | 39 |
| Que envolvem `AUDIT.md` | 32 |
| Próximo arquivo mais frequente | 3 |

Cada conflito custa uma execução de `/resolve-conflicts` ou uma resolução manual, e a PR só volta a ficar pronta depois que os checks rodam de novo. Ciclos e vagas em paralelo aumentam o número de PRs abertas ao mesmo tempo, e o conflito cresce junto.

O índice também sai errado dessas resoluções. Hoje ele diz "73 specs arquivadas" no texto e "entregues 76" nos contadores, e a tabela tem 80 linhas, o mesmo número de specs arquivadas em disco.

## O que já existe no repo

- `.claude/skills/spec-audit/SKILL.md:297`: o passo de fechamento já pede "mudança mínima" no índice e conta com branches editando linhas diferentes. A medição mostra que isso não bastou.
- `specs/BACKLOG.md:106`: a tabela de entregues existe porque o board a lê para saber que uma dependência foi entregue.
- `apps/api/(shared)/lib/card-sync.ts:125`: `readBacklog` lê o índice e só os arquivos que ele cita, até 200 por sincronização (`:29`). O status de cada spec já vem do arquivo, não da tabela.
- `apps/api/(shared)/lib/card-sync.ts:318`: `writeOrphans` marca como órfão o card cuja spec saiu do índice. Os cards criados no board ficam de fora (`:335`).
- `apps/api/(shared)/lib/github/github-client.ts:138`: o cliente já lê a árvore de uma branch numa chamada, com o aviso `truncated` quando o GitHub corta a lista. As entradas trazem caminho, tipo e modo, sem o sha.
- `packages/kanban-contract/src/boardConfig.ts:103`: o `board.yml` já diz onde moram as specs abertas (`specAuthoring.path`, padrão `specs/features/{slug}.md`), e `featuresDir` diz onde ficam as features.
- `.kanban/board.yml:70`: `autoResolveConflicts` resolve o conflito depois que ele acontece, com uma execução do agente.
- **Lacuna:** a entrega de uma spec depende de uma linha num arquivo que todas as branches editam. Spec sem linha no índice é invisível para a sincronização: hoje três specs `in-progress` em `specs/features/` estão assim (`cycle-contention-aware`, `melhorar-experiencia-no-mobile-gostaria` e `pr-check-links`).

## Referências

- [Ciclo de vida das specs](../../../specs/README.md).
- [Importação e `board.yml`](../../board/IMPORT.md).
- [`backlog-sync-audit`](../backlog-sync-audit/spec.md): a auditoria completa disparada pelo board, em branch própria.
- Sem referência externa: a evidência é a medição no histórico do próprio repositório.

## Proposta — corte de MVP

- [x] A sincronização descobre as specs pelas pastas da branch base: as abertas na pasta de specs e as entregues na pasta de features. O índice continua valendo para a ordem da fila; spec fora dele entra depois das que ele lista.
- [x] Uma spec que saiu do índice, mas existe numa das pastas, não vira card órfão.
- [x] Um link do índice para uma spec que já foi arquivada não aparece como arquivo não encontrado no aviso da sincronização.
- [x] `/spec --sync <slug>` passa a mexer só na spec: status, mudança de pasta e links que apontavam para ela em outros documentos. A evidência da entrega fica na pasta da feature, não no `AUDIT.md`.
- [x] `BACKLOG.md` e `AUDIT.md` passam a ser escritos só pela auditoria completa, que já roda numa branch própria. O cabeçalho do `BACKLOG.md` diz a data da última auditoria e avisa que o board mostra o estado atual.
- [x] Dependência entregue é reconhecida pelo status do arquivo, sem precisar da tabela de entregues.
- [x] O kit leva a mesma regra numa versão nova, e um repositório com kit antigo continua funcionando com o índice.

### Fora do corte

- Gerar o `BACKLOG.md` automaticamente a cada merge: exigiria um commit do board na base, que é protegida.
- Estratégia `union` de merge do git para esses arquivos: junta as linhas sem conflito, mas duplica contadores e itens da fila em silêncio.
- Conflitos que envolvem arquivos fora de `specs/`: são 14 dos 46 casos, espalhados, sem uma causa única.
- Sincronizar sozinho depois do merge: a leitura continua saindo do botão Sincronizar.
- Mover o histórico atual do `AUDIT.md`: ele fica onde está, e só as entregas novas passam a morar na pasta da feature.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Regra de quais caminhos são spec aberta e spec entregue; ordem pelo índice; versão do kit |
| `packages/sdk` | Nenhum |
| `apps/api` | Leitura por árvore na sincronização, com o sha de cada arquivo; regra de órfão; leitura só dos arquivos que mudaram |
| `apps/app` | Nenhum |
| Skill, comandos e kit | Passo de fechamento, `/spec`, `/test`, `/cycle`, regra do modo board e versão nova do kit |
| Documentação | `specs/README.md`, `docs/TASK-PIPELINE.md` e `docs/board/IMPORT.md` descrevem o fechamento e a leitura do índice |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- O `BACKLOG.md` fica atrasado entre uma auditoria e outra: uma spec entregue ainda aparece na fila do arquivo, com link quebrado. O board mostra o estado certo depois de sincronizar, mas quem lê só o arquivo depende do aviso no cabeçalho.
- Ler por pasta aumenta o número de arquivos se nada for reaproveitado. O sha de cada arquivo na árvore permite pular os que não mudaram, e o limite de 200 deveria contar só os arquivos lidos: este repositório já tem 80 specs entregues.
- Na primeira sincronização, specs que estavam fora do índice podem virar cards em Tarefas. O status delas decide se aparecem prontas ou em "Não prontas".
- Se o GitHub devolver a árvore cortada, tratar a lista como completa marcaria cards como órfãos por engano. Nesse caso a sincronização precisa voltar ao índice.
- A mudança de regra pega branches abertas no meio. Elas ainda conflitam uma última vez.
- Alguns repositórios guardam documentos sem frontmatter nas mesmas pastas. A sincronização precisa continuar ignorando esses arquivos, como hoje.

## Sinais de pronto

- Duas branches que fecham specs diferentes entram em `main` uma depois da outra sem conflito em `specs/`.
- Depois do merge e da sincronização, o card fica em Concluído e as specs que dependiam dele saem do bloqueio, sem edição no índice.
- A mesma medição, refeita duas semanas depois da entrega, mostra queda nos conflitos só em `specs/`.
- Um repositório com kit antigo sincroniza como antes.

## Perguntas em aberto

Nenhuma. As duas dúvidas da proposta ficaram resolvidas pela recomendação que veio com elas, e as duas já estão no corte acima:

- Quem atualiza o `BACKLOG.md` depois dos merges é a auditoria completa que já existe, disparada quando a pessoa quiser a fila do arquivo em dia.
- O histórico atual do `AUDIT.md` não muda de lugar.

## Entrega

Conferida em 2026-12-24 na branch `feat/conflict-free-spec-closing`, item a item do corte.

| Item do corte | Evidência |
|---------------|-----------|
| Descoberta pelas pastas, índice dando a ordem | `apps/api/(shared)/lib/backlog-read.ts:186` e `:225`; `packages/kanban-contract/src/specBacklog.ts:98` |
| Spec fora do índice não vira órfã | `apps/api/(shared)/lib/backlog-read.ts:230-234`; `apps/api/(shared)/lib/card-sync.ts:168` |
| Link de spec arquivada fora do aviso | `apps/api/(shared)/lib/backlog-read.ts:267-274` |
| Fechamento mexe só na spec | `.claude/skills/spec-audit/SKILL.md:287` (§9); `kit/commands/test.md:18-20` |
| `BACKLOG.md` e `AUDIT.md` só na auditoria completa, com data no cabeçalho | `.claude/skills/spec-audit/SKILL.md:287`; `specs/BACKLOG.md:8` |
| Dependência entregue pelo status do arquivo | `packages/kanban-contract/src/backlogApproval.ts:56-59`, alimentado pela leitura das pastas |
| Kit novo, com kit antigo funcionando pelo índice | `packages/kanban-contract/src/kit.ts:1` (versão 10); `apps/api/(shared)/lib/backlog-read.ts:359-381` |

`/test`: 22 critérios aprovados, nenhum reprovado ([`test/criterios-aceite.md`](test/criterios-aceite.md)).

🔒 A queda nos conflitos só em `specs/` só se mede depois de semanas de uso. A árvore cortada pelo GitHub real exige um
repositório grande o bastante.

Ficou aberto: `.claude/cycle-policy.md:126-127` ainda oferece o `AUDIT.md` como destino de pendência durante um ciclo.
A correção foi recusada nesta execução porque o arquivo é protegido contra edição.
