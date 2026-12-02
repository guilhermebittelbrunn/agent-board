# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada medição vem entre parênteses (unit, e2e = app dirigido com `agent-browser`, manual).

## Detalhe em página, modal ou painel

- [ ] ❌ **Modal e painel abrem e ficam abertos ao clicar num card**
  Com o modo Janela ou Painel lateral escolhido, clicar no título de um card do Quadro deve abrir o detalhe por cima do board e manter a URL do card. No código commitado isso não acontece: a URL muda para `/boards/<id>/cards/<slug>`, mas nada aparece e o board continua como estava, nos dois modos e em todas as entradas que passam pelo provider. A causa está em `BoardDetailOverlayProvider.tsx:71`: o `pushState` faz o Next atualizar o `usePathname` numa transição, depois do primeiro commit do overlay, e nesse primeiro commit o efeito vê o pathname antigo e chama `update(null)`. Com um patch local (o efeito só fecha quando o pathname muda, aplicado e depois revertido) o overlay abre e os critérios abaixo passam. (e2e; unit com `it.fails` registra o defeito.)

- [ ] 🔒 **Voltar fecha, Avançar reabre e recarregar mostra a página inteira**
  Cada abertura empilha uma entrada de histórico: Voltar fecha o overlay e devolve a URL do board, Avançar reabre, e um reload na URL do detalhe renderiza a página inteira sem overlay. Medido só com o patch local: um Voltar fecha, Avançar reabre, reload mostra `h1` do card e zero diálogos. No código commitado não dá para exercitar porque o overlay não abre. (unit: popstate fecha e reabre; e2e com patch.)

- [ ] 🔒 **Painel não bloqueia o board e trocar de card troca o conteúdo**
  O painel não tem fundo escurecido, o `body` segue com `pointer-events: auto`, e clicar em outro card com o painel aberto troca o conteúdo sem empilhar histórico (um Voltar fecha). Com o patch local: sem `[data-slot=sheet-overlay]`, clicar em "Atalhos de teclado" trocou o `h1` do painel e um Voltar fechou. Arrastar um card até uma coluna visível ao lado do painel (viewport 1920) abre o diálogo "Disparar a etapa Análise?" e o painel continua aberto. A 1440 px o painel (44 rem) cobre os botões de ação do card em Tarefas e a coluna Análise. (unit: painel sem overlay; e2e com patch.)

- [ ] 🔒 **Modal fecha por Esc, pelo X e fora; o foco volta ao card**
  Com o patch local o X fecha e Esc fecha, mas o primeiro Esc é gasto pelo tooltip "Janela" que abre sozinho no foco do seletor de modo; o segundo fecha. Depois de fechar, `document.activeElement` fica no `body`, não no card que abriu. Clique fora não foi exercitado de forma isolada. (e2e com patch.)

- [ ] ✅ **"Abrir em página inteira" é um link comum**
  O botão da barra do overlay é um `<a href>` com a URL do detalhe, para a navegação recarregar e não deixar o overlay por cima. Ctrl/Cmd+clique abre nova aba. (unit.)

- [ ] ✅ **A preferência de modo persiste**
  O valor fica em `localStorage` (`agent-board:detail-open-mode`), com padrão Página inteira, e sobrevive a reloads. Storage bloqueado devolve o padrão sem erro. (unit `detailOpenPreference`, e2e: vários reloads mantiveram o modo.)

- [ ] 🔒 **Entradas que abrem o overlay: busca, Nova tarefa, lista de ciclos, tabela do ciclo, lista de descobertas**
  Com o patch local, o link da lista de ciclos abriu o ciclo no painel e o título da tarefa na tabela do ciclo trocou o painel para o card. Busca (Ctrl+K), Nova tarefa recém-criada e lista de descobertas não foram exercitadas. (e2e parcial.)

- [ ] 🔒 **Detalhe em tela cheia abaixo de `md`**
  A 390 px o painel ocupa a largura toda (375 px úteis, 844 de altura) com a barra de modo e o X visíveis. Medido com o patch local. (e2e com patch.)

- [ ] 🔒 **Overlay com erro de carga mostra só a mensagem**
  Exige abrir o overlay com um slug inexistente, o que a interface não oferece; seria preciso rota interceptada. Não verificado.

## Detalhe da tarefa, ciclo e descoberta

- [ ] ✅ **Abas Tarefa, Pedido e Artefatos**
  Card sem pedido mostra só Tarefa e Artefatos; rascunho com pedido mostra Tarefa, Pedido e Artefatos, nessa ordem. Perguntas pendentes ficam acima das abas. (unit `cardContentTabs`, e2e.)

- [ ] ✅ **Atividade em formato de chat, à direita e rolada ao fim**
  Na página inteira a Atividade fica na coluna lateral abaixo de Detalhes, com rolagem própria já no fim (`scrollTop` 1183 de 1183 ao abrir) e eventos do mais antigo ao mais novo. No overlay ela desce para baixo das abas, com o campo "Comentar no card" no pé. (unit `activityPanel`, e2e.)

- [ ] ❌ **Campo de comentário visível em janela baixa (1280x700)**
  Na página inteira a 1280x700 o campo de comentário fica em y=823 a 887, abaixo da dobra, e precisa de rolagem da página. A caixa da Atividade só limita a altura da lista, não o bloco todo à janela. Severidade baixa: no overlay (modal) o campo aparece no pé. (e2e.)

- [ ] ✅ **Ciclo: abas Decisões e Para revisar com contagem e atividade à direita**
  As contagens do rótulo batem com as listas (Decisões (2) mostra 2 itens, Para revisar (1) mostra 1). O título da tarefa na tabela é link. (e2e.)

- [ ] ✅ **Descoberta: título da proposta aceita é link e o interruptor esconde as já iniciadas**
  O título da proposta aceita aponta para `/cards/<slug>`. O interruptor "Ocultar tarefas já iniciadas" começa desligado; ligado com a tarefa ainda em Rascunhos, a proposta continua visível; depois de aprovar a tarefa (saiu de Rascunhos) ela some e aparece só a mensagem "Nenhuma proposta aceita fora das tarefas já iniciadas.", sem caixa vazia. Observação fora do corte: o selo da proposta continua "Aceita · em Rascunhos" depois da aprovação. (unit `decidedProposalList`, e2e.)

## Nova tarefa e Convidar

- [ ] ✅ **O rascunho de Nova tarefa persiste, é descartável e avisa sobre anexo**
  O texto é guardado por board no `localStorage` com debounce, reaparece ao reabrir, é limpo ao criar a tarefa e pelo botão "Descartar rascunho" (que só aparece com texto). Fechar com anexo mostra "Os anexos não ficam guardados; o texto sim." e fechar sem anexo não mostra nada. (unit `newSpecDialogDraft`, e2e.)

- [ ] 🔒 **Descartar rascunho dentro do overlay fecha o overlay**
  Depende do overlay abrir (defeito do primeiro critério) e de um card em rascunho. Não verificado.

- [ ] ✅ **Convidar fica alinhado ao campo e ao seletor**
  Campo de login, seletor de papel e botão têm o mesmo `top` (299 px, altura 32) a 800, 1100 e 1440 px, com e sem erro de validação; a 640 px empilham. A mensagem de erro aparece abaixo do campo. (e2e.)

## Cabeçalho, menu e faixa do Board

- [ ] ❌ **A faixa do Board entre 768 e 1280 px mantém ações e busca legíveis**
  O defeito já derrubado na rodada anterior continua. Em 1440 px as três partes cabem. Em 1280 px as ações (Kanban/Lista, Sincronizar, Nova tarefa) quebram em duas linhas; em 1024 e 768 px, em três. A 768 px o seletor Kanban/Lista fica cortado ("Lista" pela metade) e o botão Sincronizar passa da borda direita do contêiner; o breadcrumb da barra superior encolhe para "B… > sa…". A causa está em `BoardClient.tsx:212`: a coluna central fixa em 24 rem sobra pouco para as laterais. (e2e, com alturas e posições medidas.)

- [ ] ✅ **Barra superior com as seis seções centralizadas e a seção ativa marcada**
  A navegação aparece no centro da barra em todas as seções que a usam, com `aria-current` na ativa; a busca vira a lupa nas seções fora do Quadro. (unit, e2e.)

- [ ] ✅ **Menu compacto abaixo de `md` navega por teclado**
  A 390 px o gatilho mostra o nome da seção ativa, abre por clique, lista as seis seções, e ArrowDown, ArrowDown, Enter levou a Ciclos. Os itens são links com a seção ativa marcada. (unit `boardSectionNav`, e2e.)

- [ ] ❌ **O nome acessível do gatilho do menu bate com o texto visível**
  O botão mostra "Quadro" e anuncia "Escolher seção do board". Quem usa controle por voz e diz "Quadro" não o encontra (WCAG 2.5.3). Severidade baixa, já registrada na revisão. (e2e, snapshot de acessibilidade.)

- [ ] ✅ **O `h1` do nome do board existe só para leitores de tela**
  O board não mostra o nome como título visível, e o `h1` `sr-only` "sample-app" está na árvore de acessibilidade. (e2e.)

- [ ] ✅ **Nenhum "spec" nos textos do dicionário que aparecem na UI**
  As ocorrências visíveis vêm de títulos de cards do seed. (unit de i18n, e2e.)

## Configuração e Credenciais

- [ ] ✅ **Menu lateral e `?section=` em Configuração e Credenciais**
  Em `md+` as categorias ficam num menu lateral com ícones; clicar atualiza a URL (`?section=flow`), recarregar mantém a categoria e `?section=invalido` cai na primeira. Abaixo de `md` vira um `Select`. (unit `sectionMenuLayout`, e2e.)

- [ ] ✅ **Ajuda curta com tooltip abre por foco e por mouse**
  "Runners locais", "Como as execuções rodam", "Tarefas agendadas" e "Arquivo do board" mostram uma frase curta e um botão "Mais sobre esta seção"; o texto completo abre ao focar e ao passar o mouse. (unit `settingsHelp` e `scheduledTaskSection`, e2e.)

- [ ] 🔒 **Ícones de status nas linhas de runner**
  Nenhum runner estava registrado na pilha de teste, então a linha não apareceu. Os ícones `aria-hidden` e o texto de status estão cobertos por teste unitário; a conferência visual (ponto e ícone lado a lado) fica aberta.

## Tema e responsivo

- [ ] ✅ **Claro, escuro e 390 px nas telas percorridas**
  Quadro, detalhe da tarefa, ciclo, descoberta, Nova tarefa, Membros, Configuração e Credenciais foram vistos em claro e escuro; Quadro, menu, Ciclos, Configuração e detalhe da tarefa a 390 px, sem rolagem horizontal da página (largura útil 375). O contraste do selo "Sua vez" e dos botões fantasma não foi medido. (e2e.)

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`), rode o seed da API com as variáveis de `.test-stack/env` e entre com a conta de seed do emulador; importe o repositório de exemplo pelo login GitHub do emulador e sincronize o backlog.
2. No Quadro, a 1440, 1280, 1024 e 768 px, olhe a faixa abaixo da barra. Esperado: uma linha com resumo, busca e ações. Hoje: quebra a partir de 1280 px.
3. Em "Como abrir os detalhes", escolha Janela e clique num card. Esperado: janela sobre o board e URL do card. Hoje: só a URL muda.
4. Repita com Painel lateral; com o painel aberto, arraste outro card até uma coluna visível e clique em outro título. Esperado: diálogo de disparo e troca de conteúdo.
5. Aperte Voltar, depois Avançar, depois recarregue. Esperado: fecha, reabre, página inteira.
6. Abra Nova tarefa, digite, anexe um arquivo e feche. Esperado: aviso de anexo; ao reabrir, o texto está lá; "Descartar rascunho" limpa.
7. Em Membros, deixe o login vazio e clique em Convidar. Esperado: campo, seletor e botão alinhados, erro abaixo.
8. Em Configuração e Credenciais, troque de categoria, recarregue com `?section=` e passe o foco pelos ícones de ajuda.
9. A 390 px, abra o menu de seções e navegue por teclado. Repita tudo em tema escuro.
