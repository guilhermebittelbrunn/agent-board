# Critérios de Aceite (Checklist)

Feature: `ui-ux-polish`. Sem roteiro manual (o usuário dispensou). O status de cada item, com o meio usado,
está em [`report.md`](report.md).

## Quadro e estado de interface (F1, F3)

- [ ] **Arrastar move e reordena como antes**
  Arrastar um card de Tarefas para uma etapa abre a confirmação de disparo; arrastar para Concluído ou de volta para Tarefas move sem confirmação; arrastar dentro de Tarefas reordena. A coluna-alvo ganha realce enquanto o card passa sobre ela e o realce some ao soltar ou ao sair da coluna. Quem não pode priorizar não consegue soltar, e um card rodando não arrasta.

- [ ] **Soltar fora do quadro e trocar de board limpam o arraste**
  Soltar o card fora de qualquer coluna dispara `dragend` e zera a coluna realçada. Sair do board no meio de um arraste, ou com a confirmação de disparo aberta, não leva realce nem diálogo para o próximo board, porque as stores do board são zeradas ao desmontar.

- [ ] **Busca ⌘K em todas as abas**
  ⌘K (ou Ctrl+K fora da Apple) abre a busca no Quadro, Ciclos, Descobertas, Membros, Configuração, Atividade, Credenciais e no detalhe do card; o gatilho abre a mesma busca. Esc fecha e devolve o foco ao gatilho. O campo não tem autocomplete nem corretor (`autocomplete="off"`, `spellcheck="false"`), e digitar não reconstrói a lista de itens a cada tecla.

- [ ] **Renderização do quadro só toca o que mudou**
  No teste de contagem (6 colunas, 10 cards por coluna): iniciar o arraste re-renderiza só o card arrastado; passar sobre três colunas não re-renderiza card nenhum; soltar re-renderiza o card e as duas colunas envolvidas; um poll que muda um card re-renderiza só esse card. Anunciar uma ação e abrir a confirmação de disparo pela store não re-renderizam coluna nem card.

- [ ] **Diálogos de disparo, parada e Nova spec devolvem o foco**
  Disparar, parar e "Rodar agora", abertos pelo arraste, pelo menu "⋯" ou pelos botões do card, devolvem o foco ao card (ou ao controle do card que abriu o diálogo) ao fechar com Esc, Cancelar ou depois de confirmar. O diálogo "Nova spec", aberto pelo botão do cabeçalho ou pelo "+" de Rascunhos, devolve o foco ao botão que o abriu ao fechar com Esc, Cancelar ou Fechar, com o anel de foco visível em claro e escuro. Se o botão saiu da página antes de o diálogo fechar, o foco não volta para ele e a store descarta a referência. Duplo clique em "Rodar agora" durante o envio não dispara duas vezes.

- [ ] **Anúncios do leitor de tela**
  Mover, reordenar, disparar e parar geram um anúncio numa região `aria-live="polite"`, com o mesmo texto de antes (por exemplo, "Busca por texto nos cards: Análise disparada."). O anúncio não re-renderiza o quadro.

- [ ] **Poll sem piscar os outros cards**
  Com um run ativo, o poll atualiza o card que mudou e os outros cards mantêm a mesma instância. Um card que chega a outra coluna pelo poll não ganha o fade de chegada.

## Navegação, erro e vazios (F2)

- [ ] **Cabeçalho na largura cheia**
  Em Configuração, detalhe da descoberta e nas demais abas, a navegação do board ocupa a mesma largura a 1440 px; nenhuma aba aparece cortada e a página não muda de largura ao trocar de aba. Só o corpo das páginas estreitas fica em 848 px.

- [ ] **Voltar no celular**
  A 390 px, toda página com trilha mostra "‹ <pai>" como link, com nome acessível "Voltar para <pai>", e o clique leva ao pai (no card, ao quadro; no novo ciclo e no detalhe do ciclo, a Ciclos). A lista de boards mostra o título. Não há rolagem horizontal da página.

- [ ] **404 de board e de card**
  `/pt-br/boards/nao-existe` mostra "Board não encontrado", uma frase e "Voltar aos boards", sem abas, sem trilha do board e sem código de requisição. `/pt-br/boards/<id>/cards/nao-existe` mostra "Card não encontrado" e "Voltar ao quadro" com o `href` do board. Ciclo e descoberta inexistentes mostram o 404 do board. O status HTTP dessas URLs é 200: toda rota do board fica dentro de um `loading.tsx`, então o Next já começou a transmitir a resposta quando a página chama `notFound()`, e a partir daí ele só troca o conteúdo pela página de 404 e marca `noindex`. Como o app é privado e nenhum robô chega lá, o 200 com `noindex` é aceito. Board de outra pessoa (a API responde `BOARD_NOT_FOUND` 404) cai na mesma página.

- [ ] **Erro que não é 404 continua no estado de erro**
  Um 500, ou o 403 de quem perdeu acesso ao repositório, no prefetch da página não vira 404: a página mostra o `LoadErrorState` com a mensagem traduzida do `error.code`.

- [ ] **Status de spec traduzidos**
  A prévia das colunas no novo board e a coluna "Não prontas" não mostram status crus do frontmatter: aparecem "Aprovada", "Proposta" e "Adiada". A contagem do grupo ("2 specs") fica numa linha só.

- [ ] **Atividade do ciclo com markdown e links na branch do card**
  A atividade do ciclo desenha `code` e negrito como a linha do tempo do card. Um link relativo de uma entrada abre o arquivo na branch do card dessa entrada; quando o card não tem branch, usa a branch base.

- [ ] **Estados vazios com a mesma forma**
  Atividade, decisões do ciclo, histórico de descobertas, Credenciais sem runner, Ciclos e colunas vazias mostram a nota tracejada no topo da região, com a copy nova. A primeira etapa diz "Arraste um card de Tarefas para cá." e as seguintes dizem que o card chega quando a etapa anterior termina. Um `EmptyState` com ação e sem título mostra a descrição e a ação.

- [ ] **PR aberta**
  Card em Aguardando PR com PR aberta mostra o selo "PR aberta" e a caixa "O que acontece agora" com a frase de espera pelo merge, no card e no quadro, sem a linha solta "Aguardando o merge".

- [ ] **Nova descoberta com grupos nomeados**
  Os grupos "Onde procurar", "Foco" e "Quantas propostas" têm nome acessível pelo rótulo. A 390 px as opções quebram linha sem rolagem horizontal.

- [ ] **Novo ciclo sem spec**
  Sem spec escolhida, o botão principal fica desabilitado e diz "Escolha ao menos uma spec"; com uma spec, vira "Iniciar ciclo com 1 spec".

## Motion e acessibilidade (F4)

- [ ] **Recolher e expandir**
  As seções da Lista, o grupo de entregues de "Não prontas" e os primeiros passos do runner abrem em 200 ms e fecham em 150 ms com a curva `--ease-out`. O `overflow-hidden` do conteúdo não corta o anel de foco de controles na borda.

- [ ] **Reduced motion**
  Com `prefers-reduced-motion: reduce`, o collapsible abre e fecha sem animar altura, o ícone de tema e o polegar do switch trocam sem deslocamento (a opacidade e a cor continuam) e o card movido aparece sem fade.

- [ ] **Fade do card movido**
  O card que a pessoa move (por arraste ou pelo menu "⋯") aparece na coluna nova com fade e escala de 150 ms; os outros cards e o card que o poll move não animam. Cancelar a confirmação de disparo não deve deixar animação pendente que toque depois.

- [ ] **Barra do ciclo e realce da coluna**
  A barra de progresso do ciclo cresce por `scaleX` a partir da esquerda; em percentual baixo as pontas não devem parecer quebradas. O realce da coluna-alvo aparece e some em 150 ms.

- [ ] **Novo board como link**
  "Novo board" é um link com `href` `/pt-br/boards/new`: abre com clique, Cmd/Ctrl+clique e clique do meio em nova aba, e o leitor de tela anuncia link.

- [ ] **Anel de foco por teclado**
  O painel das abas do card e da conta mostra anel de 2 px no token `--ring` quando recebe foco pelo Tab. O "Fechar" dos diálogos mostra anel só pelo teclado, não no clique.

- [ ] **Regiões vivas da descoberta e do ciclo**
  A mudança "Pesquisando" → "N para decidir" na descoberta e o avanço do contador do ciclo são anunciados uma vez por mudança; um poll sem mudança não repete o anúncio.

- [ ] **Autocomplete na conta**
  Nome tem `autocomplete="name"`, telefone `tel` e o campo de URL da foto `url`, sem capitalização nem corretor.

- [ ] **Credenciais sem relógio de 1 s**
  Depois de gerar o código de registro do runner, a página mostra "Vale até <hora>" e não re-renderiza a cada segundo. Na hora da expiração o código passa a expirado sem recarregar. Data inválida ou expiração além de 2^31-1 ms (cerca de 24,8 dias) não marca o código como expirado.

## Transversais

- [ ] **Temas e celular**
  Todas as telas tocadas foram vistas em claro, escuro e a 390 px, sem rolagem horizontal da página, com contraste AA e anel de foco visível nos links e botões novos (link de voltar, botões do 404).

- [ ] **Copy pelo dicionário**
  O diff não tem string de UI fora de `@repo/internationalization`, inclusive `aria-label` do link de voltar, textos do 404 e rótulos acessíveis novos.

- [ ] **Store só com estado de interface**
  Nenhuma store guarda resposta da API; todo componente lê store por seletor; as stores do board são zeradas ao trocar de board.

- [ ] **Bundle sem bibliotecas pesadas no quadro**
  Nenhum chunk de cliente leva `recharts`, `embla-carousel`, `react-day-picker` ou `fuse.js`.
