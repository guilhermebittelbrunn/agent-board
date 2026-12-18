---
id: melhorar-experiencia-no-mobile-gostaria
title: Melhorar a experiência no celular
status: proposed
value: médio
effort: M
audience: time
phase: 2
area: [apps/app, packages/design-system, packages/internationalization]
depends_on: []
contends_on: [apps/app/shared/components/ui/MobileNavMenu.tsx, apps/app/shared/components/ui/SectionMenuLayout.tsx, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx"]
feature: null
updated: 2026-12-18
---

# Melhorar a experiência no celular

> **Resumo**
> - **O quê:** uma passada só de celular (abaixo do breakpoint `md`, 768 px) que troca a navegação lateral por ícones empilhados, reorganiza os menus de configuração e corrige as telas que hoje só se leem rolando de lado.
> - **Por quê:** o gate G3 é acompanhar uma feature com o notebook fechado, e no celular o menu põe cinco ações lado a lado, as tabelas de configuração escondem a coluna de ações fora da tela e uma coluna longa do kanban estica a página inteira.
> - **Status:** `proposed` · valor médio · esforço M · time · quatro perguntas em aberto
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

Quem abre o board no celular encontra três atritos. O menu lateral é uma folha de 3/4 da tela com as seções em
texto e, embaixo, runners, notificações, configurações, tema e perfil numa linha só de ícones sem rótulo. A
página de configurações do board troca o menu de seções por um select, e duas das tabelas dela (etapas e
membros) têm seis colunas, com a de ações fora da tela. No kanban, a coluna só tem rolagem própria a partir de
`md`: no celular, uma coluna com muitos cards estica a página, e ao passar para a vizinha a pessoa cai numa área
vazia. Nada disso quebra o fluxo, mas cada ida ao board pelo celular custa rolagem e toques a mais.

A mudança vale só para o celular. O desktop continua como está.

## O que já existe no repo

- `apps/app/shared/components/ui/Navbar.tsx:40-50`: no celular a barra mostra só a marca, e as seções e ações
  vão para o `MobileNavMenu`.
- `apps/app/shared/components/ui/MobileNavMenu.tsx:56-85`: botão flutuante no canto superior direito que abre um
  `Sheet` à direita, com as seções do board em lista vertical de texto (`BoardSectionNav orientation="vertical"`)
  e, abaixo, `RunnersStatus`, `NotificationsBell`, `BoardSettingsLink`, `ModeToggle` e `ProfileDropdown` numa
  linha (`flex items-center gap-1`, linha 75).
- `apps/app/shared/components/ui/BoardSectionNav.tsx:62-92`: as quatro seções (Quadro, Ciclos, Descobertas,
  Métricas) não têm ícone.
- `packages/design-system/components/ui/sheet.tsx:68`: a folha lateral tem `w-3/4 sm:max-w-sm`.
- `apps/app/shared/components/ui/SectionMenuLayout.tsx:42-81`: no desktop o menu de seções das configurações é uma
  lista com ícone e rótulo; no celular vira um `Select` (`md:hidden`, linha 69). As nove seções estão em
  `.../boards/(pages)/[id]/settings/BoardSettingsClient.tsx:345-398`, todas já com ícone.
- `.../boards/(components)/BoardStagesTable.tsx:39-85`: seis colunas, com `whitespace-nowrap` nas linhas 42, 50 e 61.
- `.../boards/(components)/BoardMembersTable.tsx:150-219`: seis colunas, a última de ações.
- `packages/design-system/components/ui/table.tsx:188`: o `Table` só faz `overflow-x-auto`; não tem modo empilhado.
- `.../boards/(components)/CycleProgressTable.tsx:104`: `min-w-[36rem]`, uma coluna por etapa.
- `.../boards/(components)/FlowMetricsTables.tsx:76-111`: tabela de etapas com cinco colunas numéricas.
- `.../boards/(components)/BoardColumns.tsx:353` e `BoardColumn.tsx:18,207`: a altura da coluna e o
  `overflow-y-auto` do corpo só valem em `md`.
- `.../boards/(components)/BoardViewToggle.tsx:48`: itens do toggle Quadro/Lista com `h-7` (28 px), sem a
  expansão `pointer-coarse` que o `Button` tem (`packages/design-system/components/ui/button.tsx:8`).
- `.../boards/(components)/CardRunControls.tsx:194-198`: no detalhe do card, os botões de execução ficam alinhados
  à direita (`items-end`, `justify-end`) também no celular, onde o cabeçalho já empilhou.
- `.../boards/(components)/useOpenDetail.ts:20-22`: no celular o detalhe abre como página, nunca como overlay.

O que já funciona no celular e esta spec não mexe: snap horizontal das colunas do kanban mostrando um pedaço da
próxima; mover card pelo menu "⋯" em vez de arrastar; textos de sincronizar, pausar e nova spec escondidos abaixo
de `md`; busca como ícone de 40 px; tarefas agendadas e runners já empilham no celular
(`ScheduledTaskTable.tsx:45`, `RunnerList.tsx:238`); `Dialog` e `AlertDialog` empilham o rodapé; nenhuma ação
depende de hover.

- **Lacuna:** não existe navegação pensada para o celular além da folha de texto, nem um modo empilhado para
  tabelas largas.

## Referências

- [`docs/design/README.md`](../../docs/design/README.md) (seção "Celular" e tela `MBoard`): a referência visual
  previa as colunas em lista vertical com atalhos no topo e uma barra inferior com Quadro, Ciclos, Descobertas e
  Mais. A entrega do redesenho ficou com o menu flutuante (decisão D9 e item 3 dos critérios em
  `docs/features/melhorias-na-ui-1-melhorias/analyze/plan.md`).
- [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md) §5: o celular não tem spec própria; cada spec entrega
  sua tela responsiva. Esta spec é a passada transversal que faltava.
- [`docs/board/ROADMAP.md`](../../docs/board/ROADMAP.md): o gate G3 é concluir uma feature com o notebook fechado,
  o que pressupõe acompanhar o board pelo celular.
- Área de toque: o [WCAG 2.2, critério 2.5.8](https://www.w3.org/TR/WCAG22/#target-size-minimum) pede no mínimo
  24 × 24 px; as [diretrizes da Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)
  recomendam 44 × 44 pt (consultados em 2026-12-18). O `Button` do design system já chega perto de 40 px no
  toque; o toggle de 28 px fica abaixo dos dois.

## Proposta — corte de MVP

A navegação segue a resposta da pergunta 1; o escopo além dela, a da pergunta 3.

**Navegação**

- [ ] O menu do celular mostra as seções do board como ícones empilhados, um acima do outro, cada um com nome
  acessível e a seção atual destacada.
- [ ] Runners, notificações, configurações do board, tema e perfil saem da linha única e ficam empilhados no
  mesmo padrão, com o ponto de notificação não lida mantido.
- [ ] Fora de um board (lista de boards), o menu mostra só os itens da conta.

**Configurações do board**

- [ ] No celular, as seções das configurações deixam de ser um select e passam a um menu visível com ícone e
  rótulo, sem esconder as seções atrás de um toque a mais.
- [ ] As tabelas de etapas e de membros viram uma lista empilhada no celular (um bloco por linha, com rótulo em
  cada campo), com a ação de cada membro alcançável sem rolar de lado.

**Demais telas** (se a pergunta 3 confirmar)

- [ ] Coluna do kanban com rolagem própria no celular, sem esticar a página.
- [ ] Toggle Quadro/Lista e ordenação da lista com área de toque de pelo menos 40 px no celular.
- [ ] Botões de execução no detalhe do card alinhados à esquerda e em largura cheia quando o cabeçalho empilha.
- [ ] Progresso do ciclo e tabelas de métricas legíveis em 360 px, empilhados ou com a primeira coluna fixa.

### Fora do corte

- Arrastar cards no toque. Mover pelo menu "⋯" já resolve, e trocar o drag nativo por uma biblioteca com sensor
  de toque é outra mudança.
- Mudanças no desktop, inclusive no menu de seções das configurações.
- PWA, instalação na tela inicial e notificação push no celular.
- Os achados de severidade baixa (texto truncado sem tooltip no toque, abas do detalhe sem rolagem, cabeçalho
  vazio no detalhe do ciclo), salvo se a pergunta 3 escolher "tudo".

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Nenhum |
| `apps/app` | Menu do celular, navegação das seções do board, menu das configurações, tabelas de etapas e membros; conforme a pergunta 3, colunas do kanban, detalhe do card, ciclo e métricas |
| `packages/design-system` | Possível modo empilhado no `Table` e área de toque no `ToggleGroupItem` |
| `packages/internationalization` | Nomes acessíveis dos ícones novos e rótulos da lista empilhada, se as chaves atuais não servirem |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Ícone sem rótulo depende de a pessoa reconhecer o desenho. Seções como Descobertas e Métricas não têm ícone
  óbvio; um rótulo curto sob o ícone reduz o risco ao custo de largura.
- Um trilho fixo de ícones à esquerda tira cerca de 56 px de uma tela de 360 px, justamente onde o kanban mostra
  um pedaço da coluna vizinha.
- Um modo empilhado no `Table` do design system afeta toda tabela que o usar. Fazer por tabela limita o raio, mas
  repete código.
- A validação é visual: o `/test` precisa percorrer cada tela tocada a 360–390 px, em tema claro e escuro.

## Sinais de pronto

- A 390 px, o menu do celular não tem nenhuma linha com dois itens lado a lado.
- Nas configurações a 390 px, a pessoa chega a qualquer seção com um toque a partir do menu visível, e troca o
  papel de um membro sem rolar de lado.
- Nenhuma mudança visível no desktop a 1280 px.

## Perguntas em aberto

1. **Formato da navegação no celular.** Folha lateral estreita, aberta pelo botão atual, com ícones empilhados;
   trilho fixo de ícones à esquerda; barra inferior fixa (a da referência de design); ou a folha atual com ícone
   e rótulo em lista. **Recomendação:** folha estreita com ícones empilhados. Afeta "Navegação" e "Riscos".
2. **Quais "menus de configurações".** Os itens da conta no menu (runners, notificações, configurações, tema,
   perfil), as seções da página de configurações do board, ou os dois. **Recomendação:** os dois. Afeta
   "Navegação" e "Configurações do board".
3. **Escopo além da navegação.** Só navegação e configurações; isso mais os achados de impacto alto e médio; ou
   todos os achados. **Recomendação:** navegação, configurações e os achados de impacto alto e médio. Afeta
   "Demais telas" e "Fora do corte".
4. **Kanban no celular.** Manter o snap horizontal com rolagem própria em cada coluna, ou virar lista vertical
   com atalhos para cada coluna no topo, como na referência `MBoard`. **Recomendação:** manter o snap e dar
   rolagem própria. Afeta "Demais telas".
