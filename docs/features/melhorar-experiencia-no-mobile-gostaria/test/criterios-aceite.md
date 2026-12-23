# Critérios de Aceite (Checklist)

Viewports: 360 e 390 px para o celular, 1280 px para o desktop. Cada critério vale nos temas claro e escuro.
O status de cada um está em `report.md`.

- [x] **Folha do menu estreita, sem linha com dois itens**
  Abaixo de `md`, o botão flutuante abre uma folha de 72 px de largura (não mais três quartos da tela). Dentro de
  um board ela mostra o botão de fechar, as quatro seções (Quadro, Ciclos, Descobertas, Números) só com ícone e os
  itens da conta (runners, notificações, configuração do board, tema, perfil), um por linha. Nenhum par de itens
  divide a mesma linha, e cada gatilho mede pelo menos 40 × 40 px. As seções em ícone mantêm o nome acessível e
  `aria-current` na página atual. Entre 640 e 767 px a folha continua igual.

- [ ] **Folha fora de um board**
  Na lista de boards, sem `boardId`, a folha mostra só o botão de fechar e os itens da conta. As seções do board e o
  atalho de configuração do board não aparecem, e não sobra separador vazio.

- [ ] **Popovers abertos a partir da folha cabem na tela**
  Runners e notificações abrem inteiros dentro da largura de 360 e 390 px, sem corte nas bordas. O menu do perfil
  também deve abrir; se o gatilho fechar a folha sem abrir o menu, o critério falha para o perfil.

- [x] **Tabela de etapas empilhada**
  Em Configurações > Etapas, abaixo de `md`, cada etapa vira um bloco com a coluna em destaque e as cinco linhas
  "rótulo + valor" abaixo. O cabeçalho some. O documento não ganha rolagem lateral (`scrollWidth <= clientWidth`).
  Títulos longos como "Comando e agente" e "Retrabalho volta para" quebram linha no rótulo sem sobrepor o valor.

- [ ] **Tabela de membros empilhada e ação alcançável**
  Em Configurações > Membros, cada membro vira um bloco, e o gatilho do menu de ações fica ao lado de "Ações", visível
  sem rolar de lado. Texto de linha longa (por exemplo "convidado em 19 de dez. de 2026, 12:25") quebra dentro do
  bloco em vez de ficar cortado. Membro dono mostra "—" em Ações. Lista vazia e carregando seguem o estado da tabela.

- [ ] **Troca de papel de um membro ativo a partir do celular**
  O menu de ações de um membro ativo oferece a troca de papel e funciona a 360 px sem rolagem lateral. Convite
  pendente oferece só "Cancelar convite". Nos dois casos o menu abre dentro da tela.

- [x] **Coluna do kanban com rolagem própria**
  No celular, uma coluna com muitos cards rola por dentro (`scrollHeight > clientHeight` no corpo da coluna) e a
  página não cresce com ela. O snap horizontal entre colunas continua ativo (`scroll-snap-type: x mandatory`) depois de
  rolar uma coluna na vertical. Com banners no cabeçalho, a coluna não fica menor que 24 rem (384 px).

- [x] **Toggle Quadro/Lista e ordenação com 40 px**
  Abaixo de `md`, os itens do toggle Quadro/Lista e da ordenação (Ordem do quadro, Resultado) medem pelo menos
  40 × 40 px e o grupo fica alinhado à busca. A partir de `md`, os itens voltam a 28 px de altura.

- [ ] **Botões de execução do card à esquerda e em largura cheia**
  No detalhe do card como página, abaixo de `md`, os botões de execução ficam à esquerda e dividem a linha; com um
  botão só, ele ocupa a largura toda. Sem botão disponível (card sem ação), a região não aparece e não deixa vão. A
  partir de `md`, os botões voltam para a direita.

- [x] **Progresso do ciclo com coluna da tarefa fixa**
  Na tabela "Andamento" do ciclo, ao rolar na horizontal em 360 px, a coluna da tarefa fica fixa com fundo opaco nos
  dois temas, sem conteúdo aparecendo por baixo. O cabeçalho da coluna fixa não destoa de forma visível do resto do
  cabeçalho. A partir de `md` nenhuma célula é fixa.

- [x] **Métricas legíveis em 360 px**
  Em Números, a tabela "Por etapa" empilha, "Intervenções por tipo" e "Falhas por motivo" ficam dentro da largura e a
  página não ganha rolagem lateral. Com dado de falha (várias linhas, motivo longo), a tabela de falhas ainda cabe.
  Período de 7 e de 30 dias seguem iguais.

- [x] **Desktop sem mudança**
  A 1280 px: barra com seções em texto, gatilho de runners com o resumo em texto, tabelas de Etapas e Membros com
  seis colunas e cabeçalho, coluna do kanban com a mesma altura e sem snap, toggle de 28 px, progresso do ciclo sem
  coluna fixa e botões de execução à direita.

- [x] **Tabelas que não pediram `stackOnMobile` não mudam**
  `BoardCyclesClient` e as tabelas de outros chamadores do `Table` renderizam o mesmo DOM de antes: sem rótulo
  `md:hidden` nas células e sem `class` vazio em `thead` e `tbody`. Um teste automatizado cobre esse caso.

- [ ] **Nenhum texto fora do dicionário e nome acessível nos ícones**
  O botão de fechar, os links em ícone e o gatilho compacto de runners têm nome acessível vindo do dicionário
  (`aria-label` ou `sr-only`). O leitor de tela lê cada valor empilhado junto do rótulo visível; no Safari, a
  semântica de tabela some com `display: block`, então essa leitura precisa de conferência manual.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entrar com GitHub no emulador (popup "Add new account")
com um e-mail e um screen name de QA, importar `agent-board-demo/sample-app` em Novo board e usar "Sincronizar
backlog".

1. Viewport 390 × 844, tema escuro. Abra o board e toque no botão de menu. Esperado: folha de 72 px, cinco ícones da
   conta em coluna, quatro seções em ícone, nenhuma linha com dois itens.
2. Toque em runners e em notificações. Esperado: popovers inteiros dentro da tela. Toque no perfil e anote se o menu
   abre.
3. Troque para 360 × 780, tema claro (`localStorage.theme = "light"` e recarregue). Repita 1.
4. Configurações > Etapas. Esperado: um bloco por etapa, sem rolagem lateral da página.
5. Configurações > Membros. Convide `qa-writer`. Esperado: o bloco do convite mostra todo o texto da linha
   "Conferido" e o gatilho "Ações de qa-writer" fica visível; abra-o pelo teclado e confira que "Cancelar convite"
   cabe na tela. Para trocar papel, use um membro ativo.
6. Quadro: aprove um card, role a coluna "Não prontas" na vertical e depois role o quadro na horizontal. Esperado:
   a coluna rola sozinha, a página não cresce, o snap se mantém.
7. Visão Lista: confira o toggle e "Ordem do quadro / Resultado" com 40 px.
8. Abra um card com ação de execução disponível (runner online). Esperado: botões à esquerda, dividindo a linha.
9. Novo ciclo com um card, abra o ciclo, role "Andamento" para a direita. Esperado: coluna da tarefa fixa e opaca.
10. Números a 360 px. Esperado: "Por etapa" empilhada, sem rolagem lateral.
11. Repita 1, 4, 5 e 9 a 1280 px. Esperado: nada mudou em relação à `main`.
12. No Safari com VoiceOver, percorra a tabela de etapas empilhada e confira que cada valor é lido com o rótulo.
