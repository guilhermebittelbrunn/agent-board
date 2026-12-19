---
id: melhorar-experiencia-no-mobile-gostaria
title: Melhorar a experiência no celular
status: in-progress
value: médio
effort: M
audience: time
phase: 2
area: [apps/app, packages/design-system, packages/internationalization]
depends_on: []
contends_on: [apps/app/shared/components/ui/MobileNavMenu.tsx, apps/app/shared/components/ui/BoardSectionNav.tsx, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardMembersTable.tsx"]
feature: melhorar-experiencia-no-mobile-gostaria
updated: 2026-12-19
---

# Melhorar a experiência no celular

> **Resumo**
> - **O quê:** uma passada só de celular (abaixo do breakpoint `md`, 768 px): o menu vira uma folha estreita com ícones empilhados, as tabelas de etapas e membros passam a empilhar, a coluna do kanban ganha rolagem própria e as telas de ciclo, métricas e detalhe do card deixam de exigir rolagem lateral ou toque fino.
> - **Por quê:** o gate G3 é acompanhar uma feature com o notebook fechado, e no celular o menu põe cinco ações lado a lado, as tabelas de configuração escondem a coluna de ações fora da tela e uma coluna longa do kanban estica a página inteira.
> - **Status:** `in-progress` · valor médio · esforço M · time · sem perguntas em aberto
> - **Próximo passo:** `/develop melhorar-experiencia-no-mobile-gostaria` (plano em `docs/features/melhorar-experiencia-no-mobile-gostaria/analyze/plan.md`)

## Problema

Quem abre o board no celular encontra três atritos. O menu lateral é uma folha de 3/4 da tela com as seções em
texto e, embaixo, runners, notificações, configurações, tema e perfil numa linha só de ícones sem rótulo. Nas
configurações do board, as tabelas de etapas e de membros têm seis colunas, e a de ações fica fora da tela. No
kanban, a coluna só tem rolagem própria a partir de `md`: no celular, uma coluna com muitos cards estica a
página, e ao passar para a vizinha a pessoa cai numa área vazia. Nada disso quebra o fluxo, mas cada ida ao board
pelo celular custa rolagem e toques a mais.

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
- `apps/app/shared/components/ui/SectionMenuLayout.tsx:42-81`: no celular, o menu de seções das configurações
  vira um `Select` (`md:hidden`, linha 69). Esta spec não mexe nele (ver "Fora do corte").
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
  `docs/features/melhorias-na-ui-1-melhorias/analyze/plan.md`). Esta spec mantém o menu flutuante e o snap
  horizontal do kanban.
- [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md) §5: o celular não tem spec própria; cada spec entrega
  sua tela responsiva. Esta spec é a passada transversal que faltava.
- [`docs/board/ROADMAP.md`](../../docs/board/ROADMAP.md): o gate G3 é concluir uma feature com o notebook fechado,
  o que pressupõe acompanhar o board pelo celular.
- Área de toque: o [WCAG 2.2, critério 2.5.8](https://www.w3.org/TR/WCAG22/#target-size-minimum) pede no mínimo
  24 × 24 px; as [diretrizes da Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)
  recomendam 44 × 44 pt (consultados em 2026-12-18). O `Button` do design system já chega perto de 40 px no
  toque; o toggle de 28 px fica abaixo dos dois.

## Proposta — corte de MVP

**Navegação**

- [ ] O botão flutuante atual abre uma folha estreita, só com ícones empilhados um acima do outro, no lugar da
  folha de 3/4 da tela.
- [ ] As quatro seções do board (Quadro, Ciclos, Descobertas, Métricas) aparecem como ícones, cada um com nome
  acessível e a seção atual destacada.
- [ ] Runners, notificações, configurações do board, tema e perfil saem da linha única e ficam empilhados no
  mesmo padrão, separados das seções, com o ponto de notificação não lida mantido.
- [ ] Fora de um board (lista de boards), a folha mostra só os itens da conta.

**Configurações do board**

- [ ] As tabelas de etapas e de membros viram uma lista empilhada no celular (um bloco por linha, com rótulo em
  cada campo), com a ação de cada membro alcançável sem rolar de lado.

**Kanban e demais telas**

- [ ] A coluna do kanban tem rolagem própria no celular, sem esticar a página; o snap horizontal entre colunas
  continua como está.
- [ ] O toggle Quadro/Lista e a ordenação da lista têm área de toque de pelo menos 40 px no celular.
- [ ] Os botões de execução no detalhe do card ficam alinhados à esquerda e em largura cheia quando o cabeçalho
  empilha.
- [ ] O progresso do ciclo e as tabelas de métricas se leem em 360 px, empilhados ou com a primeira coluna fixa.

### Fora do corte

- O menu de seções da página de configurações do board continua como `Select` no celular.
- Lista vertical do kanban com atalhos por coluna (a tela `MBoard` da referência de design) e barra inferior
  fixa. Ficam o snap horizontal e o botão flutuante.
- Arrastar cards no toque. Mover pelo menu "⋯" já resolve, e trocar o drag nativo por uma biblioteca com sensor
  de toque é outra mudança.
- Mudanças no desktop.
- PWA, instalação na tela inicial e notificação push no celular.
- Os achados de severidade baixa: texto truncado sem tooltip no toque, abas do detalhe sem rolagem e cabeçalho
  vazio no detalhe do ciclo.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Nenhum |
| `apps/app` | Menu do celular e seções do board com ícone; tabelas de etapas e membros; coluna do kanban; toggle e ordenação da lista; detalhe do card; progresso do ciclo e métricas |
| `packages/design-system` | Possível modo empilhado no `Table`, área de toque no `ToggleGroupItem` e largura da folha estreita no `Sheet` |
| `packages/internationalization` | Nomes acessíveis dos ícones e rótulos da lista empilhada, se as chaves atuais não servirem |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Ícone sem rótulo depende de a pessoa reconhecer o desenho. Descobertas e Métricas não têm ícone óbvio; o nome
  acessível resolve para leitor de tela, mas não para quem olha. Tooltip não aparece no toque, então a escolha do
  ícone pesa.
- Um modo empilhado no `Table` do design system afeta toda tabela que o usar. Fazer por tabela limita o raio, mas
  repete código. A decisão é do `/analyze`.
- Rolagem própria na coluna cria rolagem dentro de rolagem: o gesto vertical na coluna não pode travar o snap
  horizontal entre colunas.
- A validação é visual: o `/test` precisa percorrer cada tela tocada a 360–390 px, em tema claro e escuro.

## Sinais de pronto

- A 390 px, o menu do celular não tem nenhuma linha com dois itens lado a lado, e a folha ocupa menos da metade
  da largura da tela.
- Nas configurações a 390 px, a pessoa troca o papel de um membro sem rolar de lado.
- No kanban a 390 px, uma coluna com 20 cards rola por dentro, e a página não cresce.
- Nenhuma mudança visível no desktop a 1280 px.

## Decisões

Respondidas no card em 2026-12-18:

1. **Formato da navegação:** folha estreita, aberta pelo botão atual, só com ícones empilhados.
2. **"Menus de configurações":** os itens da conta no menu (runners, notificações, configurações, tema, perfil).
   O menu de seções da página de configurações fica como está.
3. **Escopo:** navegação mais os achados de impacto alto e médio; os de impacto baixo ficam de fora.
4. **Kanban:** manter o snap horizontal e dar rolagem própria a cada coluna.

## Perguntas em aberto

Nenhuma.
