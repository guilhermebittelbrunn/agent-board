# Critérios de Aceite (Checklist)

Marcado `[x]` o que foi medido nesta rodada (teste de unidade, ou o app rodando na pilha própria do `/test`).
Os itens sem marca ficaram sem medição e aparecem no `report.md` como não verificados.

- [x] **Robô quando a vez é da IA**
  O selo de status mostra o ícone de robô nos estados em que quem age é o agente: "Rodando" e "Rodando em
  <runner>", "Na fila", "Esperando runner", "Nova tentativa em…" e o selo de limite de uso do Claude
  ("Limite do Claude · volta às <hora>"). No selo de espera o robô ocupa o lugar do relógio antigo, então o
  selo nunca tem os dois ícones. Cor, ponto e texto continuam como estavam.

- [x] **Pessoa quando a vez é sua**
  "Sua vez" e "Falhou" mostram o ícone de pessoa, no quadro e no modo lista. A mesma regra vale para "Aguardando
  você" e "Spec pronta" nos Rascunhos. Um card que a pessoa já resolveu volta ao estado anterior e o ícone some
  junto com o selo.

- [x] **Sem ícone onde ninguém tem a vez**
  "Parado" (card ocioso) e os cards em Concluído não mostram ícone. O selo "Entregue no repositório" também fica
  sem ícone. Um card parado por um ciclo interrompido mostra "Parado" sem ícone.

- [x] **Ícone discreto e acessível**
  O ícone tem 12 px, `aria-hidden="true"`, herda a cor do texto do selo e não encolhe quando o texto trunca. Em
  coluna estreita e em 375 px o selo continua numa linha, sem sobrepor o ponto nem o texto.
  Um nome de runner com 40 ou mais caracteres não foi exercitado.

- [x] **Ícone nos selos do modo lista e da tabela de progresso do ciclo**
  O modo lista usa o mesmo vocabulário das colunas. A tabela "Andamento" da página do ciclo também mostra o
  robô em "Rodando", porque reaproveita o `CardStateBadge`. O ícone no detalhe do rascunho e nos selos de
  Rascunhos só tem teste de unidade; não foi possível criar rascunho no ambiente (sem runner).

- [x] **"Ciclo · na fila" em card pendente de ciclo ativo**
  Todo card cujo item está `pending` num ciclo `queued` ou `running` mostra o selo "Ciclo · na fila", desde a
  criação do ciclo. Com `concurrency: 1` e três specs, a primeira mostra "Ciclo" e as outras duas "Ciclo · na
  fila". O selo aparece nas colunas e no modo lista, em tema claro, escuro e no celular.

- [x] **Selo "Ciclo" do card em execução não muda**
  O card que o ciclo já roda continua com "Ciclo", derivado de `card.cycleId`, sem depender da consulta nova de
  ciclos. Um card com `cycleId` nunca vira "na fila".

- [x] **O selo de pendente some quando o item sai de `pending`**
  Ao parar o ciclo, os itens ficam "pulada" e os dois selos "Ciclo · na fila" desaparecem do quadro na leitura
  seguinte. O mesmo vale para um ciclo `finished` ou `stopped` (derivação coberta por teste). A troca de
  "na fila" para "Ciclo" quando o segundo item começa não foi cronometrada ao vivo.

- [x] **Os dois selos levam à página do ciclo**
  Clicar em "Ciclo" ou em "Ciclo · na fila" abre `/boards/<id>/cycles/<cycleId>`. O link tem `draggable="false"`
  e, pelo teclado, mostra um anel de foco de 2 px na cor de foco do tema. O selo não navega no arrastar.
  Arrastar um card começando pelo selo não abriu o diálogo de disparo no teste com `agent-browser`, enquanto
  arrastar pelo título abriu; o selo não é alça de arraste e isso não é regressão.

- [x] **Aviso no diálogo de disparo**
  Disparar à mão uma spec pendente de ciclo (arrastar, menu "⋯" ou "Rodar de novo") mostra, antes da confirmação,
  o aviso "Esta spec está na fila de um ciclo. Rodar agora tira ela do fluxo do ciclo…". O botão de confirmar
  continua ativo, e confirmar dispara a etapa, porque a API não bloqueia. Sem ciclo pendente, o aviso não
  aparece. O aviso foi conferido no arraste (claro) e no menu "⋯" em 375 px (escuro). O "Rodar de novo" do
  detalhe do card não foi percorrido na tela.

- [ ] **Falha ao ler os ciclos não derruba o quadro**
  `useListBoardCycles` devolve lista vazia com erro e o quadro carrega sem selo de pendente e sem aviso. Só a
  leitura do código sustenta o item; nenhum teste nem execução simula a falha de `GET /boards/<id>/cycles`.

- [ ] **Papel `viewer`**
  Quem só visualiza o board vê ícones e selos, segue o link do ciclo e não vê o menu de disparo. Autorização
  continua na API (`view` para ler ciclos, `trigger` para disparar), sem mudança nesta entrega. Não foi
  exercitado com uma segunda conta.

- [x] **Contraste do ícone em tema claro e escuro**
  O ícone herda a cor do selo (`info`, `warning`, `destructive`, `neutral`) e fica legível nos dois temas nos
  prints desta rodada. A razão de contraste não foi calculada.

- [x] **Sem texto solto nem erro novo**
  As duas chaves novas (`board.card.cycleBadgePending` e `trigger.cyclePending`) vivem em `boards.ts`. Nenhum
  `error.code` novo, então `apiErrors` não muda.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev` (ou `pnpm stack:up`), board `sample-app` importado e
backlog sincronizado.

1. Faça login (no emulador, "Entrar com GitHub" e uma conta nova). Importe `agent-board-demo/sample-app` e clique
   em "Sincronizar backlog". Esperado: três cards em Tarefas.
2. Em `/boards/<id>/cycles/new`, escolha as três specs, "Uma por vez", e inicie o ciclo. Esperado no quadro: a
   primeira spec em Análise com "Rodando" (robô) e "Ciclo"; as outras duas em Tarefas com "Ciclo · na fila".
3. Clique em "Ciclo · na fila". Esperado: abre a página do ciclo; a tabela "Andamento" mostra "Rodando" com robô.
4. Volte ao quadro, abra o menu "⋯" de uma spec "Ciclo · na fila" e escolha "Mover para Análise". Esperado: o
   diálogo mostra o aviso do ciclo. Cancele e confirme o card parado; depois repita e confirme: a etapa dispara.
5. Tab pelo teclado até o selo "Ciclo · na fila". Esperado: anel de foco visível.
6. Na página do ciclo, "Parar o ciclo" e confirme. Esperado: itens "pulada"; no quadro, os selos de pendente
   somem (recarregue se o polling ainda não passou).
7. Aprove outra spec, deixe-a com pergunta (`needs_input`): o selo vira "Sua vez" com pessoa. Uma falha
   definitiva vira "Falhou" com pessoa. Um card parado mostra "Parado" sem ícone.
8. Repita 2 a 7 no tema escuro e em 375 px de largura (modo lista).
9. Com uma conta `viewer`, abra o mesmo quadro. Esperado: ícones e selos aparecem, o link do ciclo abre e o
   menu de disparo não existe.
