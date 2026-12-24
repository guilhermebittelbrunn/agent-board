# Critérios de Aceite (Checklist)

Status em cada item: aprovado, reprovado ou 🔒 não verificado. "Navegador" é a pilha local com emuladores e o
executor de teste; nenhum agente real rodou.

- [x] **Rascunho pronto oferece "Pedir mudança"**
  Num card em Rascunhos, parado, com a última rodada bem-sucedida e sem pergunta, o botão aparece ao lado de "Aprovar
  tarefa e mandar para Tarefas". Ele não aparece com rodada em andamento, pergunta aberta, falha, interrupção nem em
  board sem executor.
  Status: aprovado (navegador; o caso sem executor só em teste de componente).

- [x] **O diálogo exige o texto**
  O botão abre "Pedir mudança nesta tarefa" com o campo "O que mudar" obrigatório (`aria-required="true"`). Vazio ou só
  com espaços mostra "Escreva o que mudar.", mantém o diálogo aberto, deixa o foco no campo e não chama a API. Modelo,
  esforço e executor continuam opcionais.
  Status: aprovado (navegador e teste de componente).

- [x] **A API recusa o disparo sem texto e não grava nada**
  `POST /boards/<id>/cards/<slug>/runs` com `stageKey: "spec"` num rascunho pronto, sem `feedback`, com `""` ou com
  `"   "`, responde 422 `CARD_DRAFT_FEEDBACK_REQUIRED`. A contagem de runs e de eventos e o `updatedAt` do card ficam
  iguais. Texto com 20.001 caracteres responde 400 `VALIDATION_FAILED`.
  Status: aprovado (API real no emulador, teste de `triggerStage`, teste de rota).

- [x] **O disparo com texto chega ao fim**
  Com texto, a API responde 201, o card entra em rodada com `trigger: "rerun"` e a linha do tempo ganha um comentário
  ligado à rodada, com o texto sem espaços nas pontas.
  Status: aprovado (navegador, documentos do Firestore e teste de `triggerStage`).

- [x] **Refazer depois de falha ou interrupção aceita vazio**
  Com o rascunho em falha ou parado por "Parar", "Rodar de novo" aparece, o campo diz "O que mudar (opcional)", tem
  `aria-required="false"` e confirma sem texto.
  Status: aprovado (navegador e API).

- [ ] **Disparos do board não são afetados**
  Criação do rascunho, resposta a pergunta e retentativa funcionam sem texto. Aceite de proposta, rascunho de sugestão,
  volta do limite de uso e "Continuar" também precisam funcionar.
  Status: aprovado para criação, resposta e retentativa (navegador). 🔒 Aceite de proposta e sugestão, limite de uso e
  "Continuar" não foram percorridos; a prova deles é o teste de `planTrigger`, que não recusa disparo `drag` sem rodada
  anterior nem disparo do próprio board.

- [ ] **O pedido acompanha a rodada até o fim**
  `get_card.feedback.request` traz o mesmo pedido na rodada disparada, na retentativa, na rodada que segue uma resposta,
  na volta do limite de uso e na continuação. Uma rodada nova disparada por pessoa sem texto não herda pedido antigo.
  Status: 🔒 não verificado no produto, porque o executor de teste não chama `get_card`. Os testes de
  `agentCardFeedback` passam nos quatro casos de herança.

- [x] **Aprovar trava e volta**
  Durante a rodada, "Aprovar" fica desabilitado com "Libera quando a rodada atual terminar" e a API responde 409
  `CARD_SPEC_NOT_READY`. Com pergunta aberta, o motivo passa a ser "Libera quando não houver perguntas abertas", e o
  botão só volta depois da rodada da resposta.
  Status: aprovado (navegador e API).

- [x] **Falha não perde a spec**
  Depois de três tentativas com falha, a spec continua na tela, o motivo diz "A última rodada falhou. Rode de novo antes
  de aprovar." e "Rodar de novo" aparece.
  Status: aprovado (navegador).

- [x] **A spec aberta se atualiza**
  Com o card aberto, o fim da rodada provoca nova leitura de `GET .../spec`, sem recarregar a página.
  Status: aprovado (navegador, tempos das requisições). 🔒 Ver o item pedido sumir do texto depende de agente e GitHub
  reais.

- [ ] **O kit diz como tratar o pedido**
  O trecho do `/spec` manda editar a spec existente, define a precedência e limita a regra da proposta à primeira
  escrita. `kit/` e `.claude/` trazem o mesmo texto e `KIT_VERSION` é 10.
  Status: aprovado para o texto e a versão (leitura do diff e `kitSync`). 🔒 O comportamento de um agente real, inclusive
  dois pedidos seguidos num rascunho de proposta, não foi verificado.

- [x] **Papel**
  `viewer` não vê "Pedir mudança" nem "Aprovar", e o `POST` dele responde 403 `BOARD_ROLE_INSUFFICIENT`. O dono vê e
  dispara.
  Status: aprovado (navegador e API). `operator` e `maintainer` cobertos só por teste de componente e do contrato.

- [x] **Disparos simultâneos**
  De dois pedidos com texto ao mesmo tempo, um cria a rodada e o outro recebe 409 `CARD_RUN_ACTIVE`. Na tela, o diálogo
  do recusado continua aberto, com o texto, e um toast explica o motivo.
  Status: aprovado (API e navegador).

- [ ] **Confirmar fica em carregamento durante a requisição**
  Um segundo clique durante o envio não deve criar outra rodada. O diff não mexe nesse comportamento do diálogo.
  Status: 🔒 não verificado; a requisição local é rápida demais para observar o estado.

- [x] **Foco e teclado**
  O foco entra em "O que mudar" ao abrir e ao falhar a validação, volta para "Pedir mudança" ao cancelar ou apertar Esc,
  e cai em "Parar" depois do disparo. "Pedir mudança" tem anel de foco visível nos dois temas.
  Status: aprovado (navegador).

- [ ] **Tema e responsivo**
  Os dois botões aparecem inteiros em qualquer largura e modo de abrir o card, nos temas claro e escuro.
  Status: reprovado. Em 390 px (empilhados) e na página inteira está certo. No detalhe sobre o quadro, o rótulo "Aprovar
  tarefa e mandar para Tarefas" é cortado: no modo "Painel lateral" entre 640 e 800 px e no modo "Janela" entre 768 e
  900 px. Em 768 px no modo "Janela" sobra "Aprovar tarefa".

## Roteiro de teste manual

Preparação: `pnpm stack:up`, entre com uma conta de GitHub do emulador, importe `agent-board-demo/sample-app` e crie
uma tarefa em "Nova tarefa". O executor de teste termina cada rodada em 3 s.

| # | Entrada | Esperado |
|---|---------|----------|
| 1 | Abra o rascunho pronto | "Aprovar tarefa e mandar para Tarefas" e "Pedir mudança" lado a lado |
| 2 | "Pedir mudança" e confirme vazio, depois só com espaços | "Escreva o que mudar.", foco no campo, nenhuma requisição |
| 3 | Cancele ou aperte Esc | Diálogo fecha, foco volta para "Pedir mudança" |
| 4 | Confirme com "tire o item 3" | Card em "Escrevendo", Aprovar travado, pedido na linha do tempo; no fim, os dois botões voltam |
| 5 | `fake-executor.mjs script <boardId> <slug> needs_input success`, peça mudança | Pergunta aberta, sem "Pedir mudança"; Aprovar só volta depois de responder e a rodada terminar |
| 6 | `script ... failed failed failed`, peça mudança e antecipe com `due` duas vezes | "Falhou", "Rodar de novo" confirma sem texto, Aprovar travado |
| 7 | `script ... silent`, rode e clique em "Parar" | "Parado", "Rodar de novo" confirma sem texto |
| 8 | `POST .../runs` com `{"stageKey":"spec"}` num rascunho pronto | 422 `CARD_DRAFT_FEEDBACK_REQUIRED` |
| 9 | Entre como `viewer` | Sem "Pedir mudança" e sem "Aprovar"; `POST` responde 403 |
| 10 | Abra o card sobre o quadro em "Janela" a 768 px | Os dois rótulos inteiros (hoje falha) |
