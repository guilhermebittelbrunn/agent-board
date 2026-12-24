---
id: request-split-into-specs
title: Dividir um pedido grande em várias tarefas ligadas
status: in-progress
value: alto
effort: G
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: [packages/kanban-contract/src/agentContract.ts, "apps/api/(shared)/lib/spec-draft.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx"]
feature: request-split-into-specs
updated: 2026-12-24
---

# Dividir um pedido grande em várias tarefas ligadas

> **Resumo**
> - **O quê:** a escrita da spec pode terminar com uma proposta de divisão, de duas a seis partes com a ordem entre elas, e a pessoa escolhe quais viram rascunho.
> - **Por quê:** um pedido grande vira hoje uma spec só, que estoura turnos, gera uma PR difícil de revisar ou é cortada até perder metade do pedido.
> - **Status:** `in-progress` · valor alto · esforço G · time · plano em [`docs/features/request-split-into-specs/analyze/plan.md`](../../docs/features/request-split-into-specs/analyze/plan.md)
> - **Próximo passo:** `/develop request-split-into-specs`

## Problema

A pessoa escreve em "Nova spec" algo do tamanho de "quero convite por link, papéis novos e tela de auditoria". O
agente tem duas saídas: escrever uma spec enorme ou cortar o pedido e deixar o resto em "Fora do corte". Nos dois
casos, quem pediu precisa separar as partes, criar cada rascunho à mão, repetir o contexto e lembrar da ordem. As
dependências acabam sem registro, e o ciclo não sabe o que precisa vir antes.

## O que já existe no repo

- [`spec-authoring`](../../docs/features/spec-authoring/spec.md) e
  [`followup-suggestions`](../../docs/features/followup-suggestions/spec.md): as duas deixaram a quebra de um pedido
  grande fora do corte.
- `packages/kanban-contract/src/agentContract.ts:78`: a sugestão de fim de etapa leva título e texto de até 1.000
  caracteres, sem ordem entre as partes.
- `packages/kanban-contract/src/agentContract.ts:149`: a proposta de descoberta leva slug, spec e dependências, mas só
  existe dentro de uma descoberta.
- `apps/api/(shared)/lib/discovery/discovery-accept.ts:39` e `apps/api/(shared)/lib/suggestion-draft.ts:41`: aceitar uma
  proposta ou uma sugestão já cria o rascunho, com proteção contra clique duplo, e põe a escrita na fila.
- `apps/api/(shared)/lib/spec-draft.ts:354`: aprovar o rascunho copia o `depends_on` da spec para o card, e o ciclo usa
  essa lista para avisar da ordem.
- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:116`: a etapa `spec` só fecha com `success` se houver um arquivo
  de spec válido na branch do card.
- `apps/api/(shared)/repositories/card.repository.ts:749`: descartar um rascunho tira o card do quadro. A coluna
  Descartados recusa cards em Rascunhos (`packages/kanban-contract/src/cardDiscard.ts:77`).
- **Lacuna:** a etapa `spec` de um card não tem como devolver mais de uma spec, e um rascunho não tem como terminar em
  Descartados.

## Referências

- [Copilot: criar e atualizar issues](https://docs.github.com/en/copilot/how-tos/copilot-on-github/copilot-for-github-tasks/use-copilot-to-create-or-update-issues)
  (consultado em 2026-12-23, na descoberta): a partir de um pedido, o Copilot rascunha uma issue pai com sub-issues,
  revisadas antes da criação.
- [`docs/board/DECISIONS.md`](../../docs/board/DECISIONS.md): a quebra de um épico em cards ligados, copiada do Cline
  Kanban. No board, o agente sugere e uma pessoa cria.

## Proposta — corte de MVP

- [ ] Na escrita da spec, o agente que julgar o pedido grande demais pergunta no card se deve dividir, com a divisão
      recomendada como primeira opção.
- [ ] Com o "sim", a etapa devolve de duas a seis partes. Cada uma tem título, resumo, pedido completo e as partes de
      que depende. A etapa fecha com sucesso sem arquivo de spec.
- [ ] O rascunho mostra as partes na ordem, com a dependência de cada uma e uma caixa de seleção.
- [ ] "Criar rascunhos" cria um card por parte marcada, com link para o pedido original. As partes não marcadas ficam
      registradas como dispensadas.
- [ ] Cada rascunho novo passa pela escrita de spec normal, e o `depends_on` da spec sai preenchido com os slugs das
      partes criadas.
- [ ] O card original vai para Descartados com o motivo "dividido em N tarefas" e os links.
- [ ] Partes que dependem de uma parte não marcada avisam antes da criação.
- [ ] Clique duplo não cria cards repetidos, e só quem pode disparar etapas cria os rascunhos.

### Fora do corte

- Card de épico com progresso das partes: primeiro, provar que a divisão é usada.
- Branch de épico com PRs para ela: o board abre PR sempre contra a base.
- Dividir uma spec já aprovada ou durante a Análise.
- Criar cards sem clique.
- Dividir onde o agente não pode perguntar (dentro de um ciclo ou em proposta aceita sem refinamento): ele escreve uma
  spec só, como hoje.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Formato das partes no fim da etapa `spec`, limites, validação da ordem (sem ciclo entre partes) e regra que leva o rascunho dividido a Descartados |
| `packages/sdk` | Partes e pedido de origem no DTO do card; ação de criar rascunhos |
| `apps/api` | Aceitar o fim da etapa sem arquivo quando há partes, gravar as partes, criar os rascunhos ligados, fechar o card original |
| `apps/app` | Lista das partes no rascunho e link para o pedido de origem |
| `packages/internationalization` | Textos da lista, do aviso de dependência e dos erros novos |
| `kit/` | Trecho do modo board do `/spec` com o critério de divisão; versão nova do kit |
| Infra/env | Nenhum |

## Riscos e trade-offs

- O agente pode dividir demais. O teto de seis partes, a pergunta antes e a seleção manual limitam o estrago.
- Seis rascunhos são seis execuções da etapa `spec`. A tela diz quantas execuções o clique vai criar.
- Slugs das partes só ficam definitivos quando os cards nascem. A dependência precisa usar o slug final, não o
  sugerido.
- A criação pode falhar no meio. As partes já criadas continuam ligadas ao pedido, as outras voltam a ficar
  disponíveis, e o card original só vai para Descartados quando todas as marcadas existirem.
- Reabrir um card de Descartados o leva para a etapa de onde saiu ou para Tarefas, e o card dividido não tem spec para
  rodar ali. Ele não oferece "Reabrir".
- Um repositório com kit antigo não conhece a divisão e segue gerando uma spec por pedido.

## Sinais de pronto

- Um pedido com três assuntos termina com três rascunhos no quadro, na ordem certa, e o segundo mostra que depende do
  primeiro.
- Um pedido pequeno continua gerando uma spec, sem pergunta sobre divisão.
- Aprovadas as specs, Novo ciclo avisa quando a segunda parte entra sem a primeira.

## Perguntas em aberto

Nenhuma. O destino do card original ficou com a recomendação da proposta: Descartados, com os links, porque o texto do
pedido continua sendo a origem das partes.
