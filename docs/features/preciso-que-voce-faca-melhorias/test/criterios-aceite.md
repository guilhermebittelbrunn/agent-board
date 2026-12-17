# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada medição vem entre parênteses (unit, e2e = app dirigido com `agent-browser` numa pilha própria, manual). Rodada 3 do `/test`: tudo que dependia do overlay foi medido de novo, sem patch local.

## Detalhe em página, modal ou painel

- [x] ✅ **Modal e painel abrem e ficam abertos ao clicar num card**
  Com o modo Janela ou Painel lateral escolhido, clicar no título de um card do Quadro abre o detalhe por cima do board e a URL vira `/boards/<id>/cards/<slug>`. O defeito da rodada anterior (o overlay fechava logo depois de abrir) não aparece mais: o modal e o painel continuaram abertos depois de vários segundos, a 1920, 1440 e 390 px. (e2e; unit `boardDetailOverlayProvider`, que agora cobre o caminho que atrasa e depois alcança o `href`.)

- [x] ✅ **Voltar fecha, Avançar reabre e recarregar mostra a página inteira**
  Cada abertura grava uma entrada de histórico. Voltar fecha o overlay e devolve a URL do board, Avançar reabre o mesmo detalhe, e um reload na URL do detalhe mostra o `h1` do card sem nenhum diálogo. Depois do reload, Voltar leva ao board. (e2e.)

- [x] ✅ **Painel não bloqueia o board e trocar de card troca o conteúdo**
  O painel não tem `[data-slot=sheet-overlay]` e o `body` fica com `pointer-events: auto`. Arrastar um card até a coluna Análise com o painel aberto abre "Disparar a etapa Análise?" e o painel continua aberto depois de cancelar. Clicar em outro título troca o conteúdo sem empilhar histórico (um Voltar fecha) e a aba volta para Tarefa, mesmo quando a anterior era Pedido. (e2e.)

- [x] ✅ **Modal fecha por Esc, pelo X e clicando fora**
  O X fecha, o clique no fundo fecha, e Esc fecha. A nota de acessibilidade está no critério seguinte. (e2e, com a aba visível.)

- [ ] ❌ **Esc direto e foco de volta ao card ao fechar o modal**
  O primeiro Esc é gasto pelo tooltip "Janela", que abre sozinho no foco inicial do seletor de modo; o segundo fecha. Depois de fechar, `document.activeElement` é o `body`, não o card que abriu. Severidade baixa, já registrada nas duas rodadas anteriores e fora do corte pedido. (e2e.)

- [x] ✅ **"Abrir em página inteira" e o seletor em "Página inteira" recarregam a página do detalhe**
  O botão da barra do overlay é um `<a href>`: o clique carrega a página do card sem overlay por cima, e Voltar leva ao board. O seletor em "Página inteira" dentro do modal faz o mesmo e grava a preferência `page`. (unit `detailOverlay`, e2e.)

- [x] ✅ **A preferência de modo persiste**
  O valor fica em `localStorage` (`agent-board:detail-open-mode`), com padrão Página inteira. Sobreviveu a reloads e à troca de sessão do navegador (estado salvo e carregado numa sessão nova). Storage bloqueado devolve o padrão. (unit `detailOpenPreference`, e2e.)

- [x] ✅ **Entradas que abrem o overlay: busca, Nova tarefa, lista de ciclos, tabela do ciclo, lista de descobertas, título da proposta aceita**
  Ctrl/Cmd+K abriu a busca e Enter no resultado abriu o card no painel. A tarefa recém-criada em Nova tarefa abriu no painel. O link da lista de ciclos abriu o ciclo no painel, o título da tarefa na tabela do ciclo abriu o card, a lista de descobertas abriu a descoberta no painel e o título da proposta aceita abriu o card no modal. (e2e. Ctrl/Cmd+clique para nova aba: unit `useOpenDetail`; não repetido no browser.)

- [x] ✅ **Detalhe em tela cheia abaixo de `md`**
  A 390 px o modal mede 390 x 844, com a barra de modo e o X visíveis e sem rolagem horizontal da página. (e2e.)

- [ ] 🔒 **Overlay com erro de carga mostra só a mensagem**
  Exige abrir o overlay com um slug inexistente, o que a interface não oferece (o `open` só recebe cards que o app já listou). Ficaria como rota interceptada. O ramo `embedded` está lido e coberto por teste de render, mas a aparência com erro não foi vista.

- [x] ✅ **Descartar rascunho dentro do overlay fecha o overlay**
  Num rascunho aberto no painel, "Descartar rascunho" abre a confirmação, "Descartar" apaga o card e o painel fecha: a URL volta ao board e o card some de Rascunhos. (e2e.)

## Detalhe da tarefa, ciclo e descoberta

- [x] ✅ **Abas Tarefa, Pedido e Artefatos**
  Card sem pedido mostra Tarefa e Artefatos; rascunho criado por Nova tarefa mostra Tarefa, Pedido e Artefatos, nessa ordem. Perguntas pendentes ficam acima das abas. (unit `cardContentTabs`, e2e.)

- [x] ✅ **Atividade em formato de chat, à direita e rolada ao fim**
  Na página inteira a Atividade fica na coluna lateral abaixo de Pull request e Detalhes, com rolagem própria e eventos do mais antigo ao mais novo. No overlay ela desce para baixo das abas, com o campo "Comentar no card" no pé. (unit `activityPanel`, e2e.)

- [ ] ❌ **Campo de comentário visível em janela baixa (1280x700)**
  Na página inteira a 1280x700 o campo de comentário fica em y=1371 a 1435, 670 px abaixo da dobra, e a página precisa rolar cerca de 740 px até ele. A altura máxima só limita a lista de eventos (330 px visíveis de 1864), não o bloco todo à janela, e o bloco da Pull request sobe a Atividade para baixo. O risco já estava na spec ("a altura máxima precisa considerar a altura da janela"). No overlay o campo aparece no pé. Severidade baixa, mas sem correção desde a primeira rodada. (e2e.)

- [x] ✅ **Ciclo: abas Decisões e Para revisar com contagem e atividade à direita**
  As contagens do rótulo batem com as listas (Decisões (12) mostra 12 itens, Para revisar (2) mostra 2). O título da tarefa na tabela é link. Na página inteira a Atividade fica à direita. (e2e.)

- [x] ✅ **Descoberta: título da proposta aceita é link e o interruptor esconde as já iniciadas**
  O título aponta para `/cards/<slug>`. O interruptor "Ocultar tarefas já iniciadas" começa desligado. Com a tarefa em Rascunhos a proposta continua na lista; depois de aprovada (saiu de Rascunhos) ela some com o interruptor ligado e aparece só "Nenhuma proposta aceita fora das tarefas já iniciadas.", sem lista vazia. Desligar traz a proposta de volta. (unit `decidedProposalList`, e2e.)

## Nova tarefa e Convidar

- [x] ✅ **O rascunho de Nova tarefa persiste, é descartável e avisa sobre anexo**
  O texto é guardado por board no `localStorage` (`agent-board:new-task-draft:<board>`), reaparece ao reabrir depois de Cancelar, e a chave some ao criar a tarefa. O botão "Descartar rascunho" só aparece com texto. O aviso de anexo foi coberto por unit; no browser foi visto só o fluxo sem anexo. (unit `newSpecDialogDraft`, e2e parcial.)

- [x] ✅ **Convidar fica alinhado ao campo e ao seletor**
  Campo de login, seletor de papel e botão têm o mesmo `top` (299 px, altura 32) a 800, 1100 e 1440 px, com e sem erro de validação; a 640 px empilham. A mensagem de erro aparece abaixo do campo. (e2e.)

## Cabeçalho, menu e faixa do Board

- [x] ✅ **A faixa do Board mantém ações e busca legíveis entre 768 e 1535 px**
  Medido a 1536, 1440, 1280, 1024 e 768 px, sem rolagem horizontal. A partir de 1536 px as três partes (status, busca ao centro, ações) ficam numa linha, com Kanban/Lista, Sincronizar e Nova tarefa no mesmo `top` (112 px). Abaixo disso a faixa empilha em três blocos; as ações ficam numa só linha (`top` 185 px, altura 32, Nova tarefa termina em x=505), sem botão cortado. A 390 px a busca vira só a lupa. (e2e.)

- [x] ✅ **Barra superior com as seis seções centralizadas e a seção ativa marcada**
  Em Quadro, Ciclos, Descobertas, Membros, Configuração, Credenciais e no detalhe da descoberta, a 768, 1024 e 1440 px: os seis links numa linha só, `aria-current` na seção ativa, nav termina antes da lupa (sem sobreposição) e centrada a 1440 px (x=440 a 1000). (e2e.)

- [ ] ❌ **O nome acessível do gatilho do menu compacto bate com o texto visível**
  O botão mostra o nome da seção (por exemplo "Descobertas") e anuncia "Escolher seção do board". Quem usa controle por voz e diz o nome visível não o encontra (WCAG 2.5.3). Severidade baixa, aberta desde a rodada 2. (e2e, snapshot de acessibilidade.)

- [x] ✅ **Menu compacto abaixo de `md` abre e navega por teclado**
  A 390 px: Enter abre, Esc fecha e devolve o foco ao gatilho, Espaço reabre, ArrowDown duas vezes e Enter leva à seção (Quadro para Descobertas). Lista as seis seções como itens de menu. (unit `boardSectionNav`, e2e.)

- [x] ✅ **Ctrl/Cmd+K abre a busca; a lupa das outras seções também**
  Cmd+K (a plataforma do navegador é Apple) abriu o diálogo "Buscar no board" no Quadro. A lupa aparece nas outras seções (coordenadas medidas acima); o clique nela não foi exercitado. (e2e parcial.)

- [x] ✅ **O `h1` do nome do board existe só para leitores de tela**
  O Quadro não mostra o nome como título visível, e o `h1` `sr-only` "sample-app" está na árvore de acessibilidade. (e2e.)

- [x] ✅ **Nenhum "spec" nos textos do dicionário que aparecem na UI**
  Só aparece "spec" em títulos e textos vindos do seed (por exemplo "Depende de uma spec fora do índice", "Spec sem status") e no corpo markdown dos cards. (unit de i18n, e2e.)

## Configuração e Credenciais

- [x] ✅ **Menu lateral e `?section=` em Configuração e Credenciais**
  Em `md+` as categorias ficam num menu lateral com ícones; clicar em Fluxo atualiza a URL (`?section=flow`), recarregar mantém a categoria, e `?section=invalido` cai na primeira ("Arquivo do board"). A 390 px vira um `Select`, sem o menu lateral. (unit `sectionMenuLayout`, e2e.)

- [x] ✅ **Ajuda curta com tooltip abre por foco**
  "Arquivo do board" (Configuração), "Com que credencial cada disparo roda", "Segredos" e "Nuvem: tarefas agendadas" mostram uma frase curta e um ícone de ajuda; o texto completo abre ao focar, com 320 px de largura (`max-w-xs`) e legível em claro. Abertura por mouse: coberta por unit, não repetida nesta rodada. (unit `settingsHelp`, e2e.)

- [ ] 🔒 **Ícones de status nas linhas de runner**
  Nenhum runner está registrado na pilha de teste (a barra mostra "Nenhum runner online"), então a linha não aparece. Ícones `aria-hidden` e texto de status estão cobertos por `runnerListStatusIcons`; a conferência visual (ponto e ícone lado a lado, claro e escuro) segue aberta.

## Tema e responsivo

- [x] ✅ **Claro, escuro e 390 px nas telas percorridas**
  Claro e escuro: Quadro, modal, painel, ciclo, descoberta, Nova tarefa, Membros, Configuração e Credenciais. 390 px: Quadro (claro e escuro), modal (claro), menu, Ciclos, Configuração e Credenciais, sem rolagem horizontal. O contraste do selo "Sua vez" e dos botões fantasma não foi medido. (e2e.)

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`, com o JDK 21 no `PATH`), entre pelo login GitHub do emulador, importe `agent-board-demo/sample-app` e sincronize o backlog.
2. Em "Como abrir os detalhes" escolha Janela e clique num card. Esperado: janela sobre o board e URL do card. Aperte Esc duas vezes (a primeira fecha o tooltip). Esperado: a janela fecha e a URL volta ao board.
3. Escolha Painel lateral, abra um card, arraste outro até uma coluna visível, cancele o diálogo e clique em outro título. Esperado: diálogo "Disparar a etapa", painel aberto, conteúdo trocado, um Voltar fecha.
4. Com o painel aberto, aperte Voltar, depois Avançar, depois recarregue. Esperado: fecha, reabre, página inteira.
5. Abra Nova tarefa, digite, clique em Cancelar e reabra. Esperado: o texto continua. Crie a tarefa: ela abre no modo escolhido; "Descartar rascunho" dentro do overlay fecha o overlay.
6. No Quadro, a 1536, 1440, 1280, 1024 e 768 px, olhe a faixa abaixo da barra. Esperado: uma linha a 1536 px; abaixo disso três blocos, sem botão cortado.
7. Em Membros, deixe o login vazio e clique em Convidar. Esperado: campo, seletor e botão alinhados, erro abaixo.
8. Em Configuração e Credenciais, troque de categoria, recarregue com `?section=` e passe o foco pelos ícones de ajuda.
9. A 390 px, abra o menu de seções e navegue por teclado. Repita tudo em tema escuro.
10. Numa janela de 1280x700, abra um card em página inteira e procure o campo "Comentar no card". Esperado hoje: só aparece depois de rolar a página.
