---
id: preciso-que-voce-melhore-a
title: Breadcrumb em todas as páginas, kanban preso à tela e volta aos boards pelo menu do celular
status: proposed
value: alto
effort: M
audience: time
phase: 2
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/shared/components/ui/Header.tsx", "apps/app/shared/components/ui/MobileNavMenu.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx"]
feature: null
updated: 2026-12-24
---

# Breadcrumb em todas as páginas, kanban preso à tela e volta aos boards pelo menu do celular

> **Resumo**
> - **O quê:** toda página do app mostra em que board e em que nível a pessoa está, com links para subir, também no celular e no detalhe aberto em modal ou painel. O kanban cabe na tela: a página não rola, as colunas têm a mesma altura e só se movem na horizontal. O menu lateral do celular ganha um item que leva à lista de boards.
> - **Por quê:** no celular, o breadcrumb some em seis páginas do board, e subir um nível depende do voltar do navegador. O kanban fica um pouco mais alto que a tela, e o arraste do dedo mistura rolagem vertical e horizontal.
> - **Status:** `proposed` · valor alto · esforço M · time
> - **Próximo passo:** responder às quatro perguntas em aberto no card.

## Problema

No celular, quem abre um board não vê o nome dele. O breadcrumb existe, mas só aparece a partir de 768 px. Em Ciclos, Descobertas, Números, Configuração e no detalhe de uma descoberta acontece o mesmo: sem o voltar do navegador, resta abrir o menu e escolher uma seção.

No detalhe da tarefa em modal ou painel, a barra do topo tem só o seletor de modo, a navegação entre cards e o botão de fechar. Nada diz de que board ou coluna a tarefa veio.

No kanban, o dedo que desliza para a próxima coluna também arrasta a página para cima ou para baixo, e a pessoa perde a posição. O pedido cita o mesmo incômodo no computador.

Para trocar de board no celular, o único caminho fora do conteúdo é a marca na barra superior. O menu lateral não leva à lista.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardBreadcrumb.tsx:46`: breadcrumb do board com `hidden md:block`, ou seja, invisível no celular. É usado em seis páginas: kanban, Ciclos, Descobertas, detalhe da descoberta, Números e Configuração.
- `apps/app/shared/components/ui/Header.tsx:46-65`: o outro breadcrumb do app. No celular ele troca a trilha por um link "voltar para" o nível de cima. É usado no detalhe da tarefa, no detalhe do ciclo, em Novo ciclo e em Novo board.
- `.../boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx:264-273` e `cycles/new/NewCycleClient.tsx:267-276`: a trilha pula um nível. O item com o nome do board leva à lista de ciclos, e "Ciclos" não aparece.
- `HelpClient.tsx:20`, `AccountClient.tsx:18` e `RunnerQueueClient.tsx:107`: Ajuda, Conta e Fila de runners usam o `Header` só com o título, sem link para subir.
- `.../boards/(components)/DetailOverlay.tsx:61-106`: barra do detalhe em modal e painel, sem breadcrumb.
- `.../boards/(components)/BoardColumn.tsx:18` e `:204`: cada coluna já ocupa a altura do contêiner e rola por dentro, no computador e no celular.
- `.../boards/(components)/BoardColumns.tsx:370`: o contêiner tem altura calculada pela distância até o topo da página (`useFillViewport.ts`). A compensação do espaço no rodapé (`md:-mb-4`) só vale a partir de 768 px. O `/test` de [`melhorar-experiencia-no-mobile-gostaria`](../../docs/features/melhorar-experiencia-no-mobile-gostaria/test/report.md) mediu, a 390 px, um documento 16 px mais alto que a tela.
- Na mesma linha, `max-md:min-h-96` garante 384 px de coluna no celular. Quando avisos ou filtros ocupam espaço acima do quadro, a página cresce e volta a rolar.
- `apps/app/shared/components/ui/Navbar.tsx:33-39`: a marca é um link para `/boards`, e `BrandMark.tsx:18-28` põe o logo e o nome dentro dele. Pelo código, o nome já é clicável; o pedido diz que só o logo funciona, e isso ainda precisa ser testado num aparelho.
- `apps/app/shared/components/ui/MobileNavMenu.tsx:57-100`: menu lateral do celular, com 72 px de largura e só ícones. Tem as seções do board e os itens da conta, sem link para a lista de boards.
- **Lacuna:** nome do board e caminho de volta no celular, trilha completa em ciclos, trilha no modal e no painel, kanban sem rolagem da página e item "Boards" no menu lateral.

## Referências

- Decisão que esta spec reverte: em [`melhorias-na-ui-1-melhorias`](../../docs/features/melhorias-na-ui-1-melhorias/spec.md), item 1, o breadcrumb não aparecia no celular. O pedido de 2026-12-24 pede o contrário.
- Menu lateral estreito, só com ícones: [`melhorar-experiencia-no-mobile-gostaria`](../../docs/features/melhorar-experiencia-no-mobile-gostaria/analyze/plan.md).
- Modos de abertura do detalhe (página, modal, painel): [`preciso-que-voce-faca-melhorias`](../../docs/features/preciso-que-voce-faca-melhorias/spec.md).
- Gate G3 do [`ROADMAP.md`](../../docs/board/ROADMAP.md): uma feature concluída com o notebook fechado, o que inclui acompanhar pelo celular.

## Proposta — corte de MVP

**1. Onde estou e como subo (itens 1 e 2 do pedido)**

- [ ] Toda página autenticada mostra a trilha no topo, em qualquer largura. Dentro de um board, o nome do board sempre aparece nela.
- [ ] As trilhas são:

| Página | Trilha |
|--------|--------|
| Kanban e Lista | Boards › nome do board |
| Tarefa | Boards › nome do board › título da tarefa |
| Ciclos, Descobertas, Números, Configuração | Boards › nome do board › página |
| Detalhe do ciclo e Novo ciclo | Boards › nome do board › Ciclos › página |
| Detalhe da descoberta | Boards › nome do board › Descobertas › página |
| Novo board, Ajuda, Conta, Fila de runners | Boards › página |

- [ ] Cada nível acima do atual é um link para a página que o nome diz. O nome do board leva ao board.
- [ ] No celular, a trilha cabe numa linha a 360 px, sem rolagem lateral da página. Nomes longos são cortados, o nível de cima continua alcançável com um toque e a área de toque tem ao menos 40 px de altura.
- [ ] No modal e no painel, a barra do detalhe mostra a trilha. Tocar no nome do board, ou em Ciclos e Descobertas quando a origem for essa, fecha o detalhe e mostra essa página.
- [ ] A trilha aparece também quando a página falha ao carregar.

**2. Kanban como esteira horizontal (item 3)**

- [ ] No kanban, a página não rola na vertical, no computador nem no celular. Breadcrumb, busca e filtros ficam parados, e as colunas ocupam o resto da tela.
- [ ] Todas as colunas têm a mesma altura, com ou sem cards. O título da coluna fica parado e os cards rolam por dentro.
- [ ] Um gesto na horizontal só troca de coluna, e um gesto na vertical só rola os cards da coluna tocada. O gesto na diagonal segue um eixo só.
- [ ] Chegar ao fim dos cards de uma coluna não arrasta a página.
- [ ] Com avisos acima do quadro (disparos pausados, sem runner, arquivos pulados), as colunas continuam usáveis e a página continua sem rolar.
- [ ] A visão Lista segue rolando na vertical, sem deslocamento lateral.

**3. Volta aos boards (item 4)**

- [ ] O menu lateral do celular tem, no topo, um item que leva à lista de boards, dentro e fora de um board. Na própria lista, ele aparece como página atual.
- [ ] Tocar no logo ou no nome do app, na barra superior, leva à lista de boards em toda página autenticada, no celular e no computador.

### Fora do corte

- Trocar de board por um seletor no próprio breadcrumb: o pedido é voltar à lista.
- Barra de navegação inferior no celular.
- Arrastar cards com o dedo: no celular, mover continua pelo menu do card.
- Mudar a largura das colunas, as cores ou o conteúdo dos cards.
- Mostrar a seção aberta da Configuração como nível da trilha: o menu lateral dela já mostra.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. |
| `packages/sdk` | Nenhum. |
| `apps/api` | Nenhum. |
| `apps/app` | Breadcrumb das páginas e do detalhe em modal e painel, altura e rolagem do kanban, menu lateral do celular, esqueletos de carregamento que imitam o cabeçalho. |
| `packages/internationalization` | Nome acessível do item de boards no menu e descrição do menu. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- A trilha no celular gasta uma linha de altura acima do kanban, onde o espaço para os cards já é curto. A 360 × 640 px, com filtros abertos e um aviso na tela, a coluna pode ficar pequena demais.
- Hoje os 384 px mínimos protegem a coluna e fazem a página rolar. Tirar a rolagem exige que os avisos ocupem menos espaço; a pergunta 3 decide como.
- Rolagem aninhada no toque varia entre Safari no iOS e Chrome no Android. O navegador automatizado do `/test` não reproduz a inércia do dedo, então a conferência final do gesto precisa de um aparelho real.
- A barra de endereço do navegador do celular aparece e some, e muda a altura visível. A medida precisa acompanhar.
- Os dois componentes de breadcrumb têm regras diferentes para o celular. Corrigir só um mantém a diferença entre páginas.
- No modal e no painel, o detalhe abre sobre o histórico do navegador. O link da trilha não pode deixar o botão voltar preso num detalhe já fechado.

## Sinais de pronto

- A 360 e 390 px, a pessoa vai do detalhe de um ciclo à lista de boards só com toques na página, sem usar o voltar do navegador.
- Em todas as páginas da tabela, a 390 e a 1280 px, a trilha aparece e cada link leva à página que o nome diz.
- No kanban, a 390 × 844, 360 × 640, 1280 × 700 e 2560 × 1440, o documento tem a mesma altura da janela, com e sem o aviso de disparos pausados.
- Uma coluna com 20 cards e uma vazia têm a mesma altura.
- Num celular real, deslizar na diagonal sobre o kanban move um eixo só.
- O menu lateral leva à lista de boards a partir de qualquer página, e o toque no nome do app também.

## Perguntas em aberto

1. **Formato da trilha no celular.** Trilha inteira cortada para caber ou só o link para o nível de cima. **Recomendação:** trilha inteira numa linha, com o nome do board sempre visível. Dependem dela o quarto item da frente 1 e o primeiro risco.
2. **Detalhe em modal e painel.** O pedido fala em "diferentes modos de visualização". **Recomendação:** breadcrumb nas páginas e também na barra do modal e do painel. Depende dela o quinto item da frente 1.
3. **Altura do kanban.** O texto "tenha uma alguma fica para todos os status" foi lido como "altura fixa". Falta confirmar a leitura e o que fazer com os avisos acima do quadro. **Recomendação:** mesma altura para todas as colunas, página sem rolagem e avisos reduzidos a uma linha no celular. Depende dela a frente 2 inteira.
4. **Menu lateral do celular.** Só um ícone de início ou também o nome do app. **Recomendação:** só o ícone, no topo, mantendo o menu estreito. Depende dela o primeiro item da frente 3.
