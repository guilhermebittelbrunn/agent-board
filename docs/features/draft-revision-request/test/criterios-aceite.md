# Critérios de Aceite (Checklist)

Cada item traz o status: ✅ aprovado, ❌ reprovado ou 🔒 não verificado. "Navegador" e "API real" são a pilha local com
emuladores e o executor de teste; nenhum agente real rodou. "1ª passada" marca o que não foi medido de novo.

- [x] **Rascunho pronto oferece "Pedir mudança"**
  Num card em Rascunhos, parado, com a última rodada bem-sucedida e sem pergunta, o botão aparece junto de "Aprovar
  tarefa e mandar para Tarefas". Ele não aparece com rodada em andamento, pergunta aberta, falha, interrupção nem em
  board sem executor.
  Status: ✅ (navegador; o caso sem executor só em teste de componente).

- [x] **O diálogo exige o texto**
  O botão abre "Pedir mudança nesta tarefa" com o campo "O que mudar" obrigatório (`aria-required="true"`). Vazio ou só
  com espaços mostra "Escreva o que mudar.", mantém o diálogo aberto, deixa o foco no campo e não chama a API. Modelo,
  esforço e executor continuam opcionais.
  Status: ✅ (navegador e teste de componente).

- [x] **A API recusa o disparo sem texto e não grava nada**
  `POST /boards/<id>/cards/<slug>/runs` com `stageKey: "spec"` num rascunho pronto, sem `feedback`, com `""` ou com
  `"   "`, responde 422 `CARD_DRAFT_FEEDBACK_REQUIRED`. A contagem de runs e de eventos e o `updatedAt` do card ficam
  iguais. Texto com 20.001 caracteres responde 400 `VALIDATION_FAILED`.
  Status: ✅ (API real e teste de `triggerStage`).

- [x] **O disparo com texto chega ao fim**
  Com texto, a API responde 201, o card entra em rodada com `trigger: "rerun"` e a linha do tempo ganha um comentário
  ligado à rodada, com o texto sem espaços nas pontas.
  Status: ✅ (navegador e API real).

- [x] **Refazer depois de falha ou interrupção aceita vazio**
  Com o rascunho em falha ou parado por "Parar", "Rodar de novo" aparece, o campo diz "O que mudar (opcional)", tem
  `aria-required="false"` e confirma sem texto. A rodada nova não herda o pedido anterior.
  Status: ✅ (navegador e API real depois de "Parar"; depois de falha, 1ª passada).

- [ ] **Disparos do board não são afetados**
  Criação do rascunho, resposta a pergunta e retentativa funcionam sem texto. Aceite de proposta, rascunho de sugestão,
  volta do limite de uso e "Continuar" também precisam funcionar.
  Status: ✅ criação, resposta e retentativa (navegador). 🔒 aceite de proposta e de sugestão, limite de uso e
  "Continuar": só o teste de `planTrigger`.

- [ ] **O pedido acompanha a rodada até o fim**
  `get_card.feedback.request` traz o mesmo pedido na rodada disparada, na retentativa, na rodada que segue uma resposta,
  na volta do limite de uso e na continuação. Uma rodada nova disparada por pessoa sem texto traz `request: null`.
  Status: ✅ rodada disparada, retentativa, resposta e rodada sem texto (API real, com o token da execução). 🔒 limite de
  uso e continuação: só o teste de `agentCardFeedback`.

- [x] **Aprovar trava e volta**
  Durante a rodada, "Aprovar" fica desabilitado com "Libera quando a rodada atual terminar" e a API responde 409
  `CARD_SPEC_NOT_READY`. Com pergunta aberta, o motivo passa a ser "Libera quando não houver perguntas abertas", e o
  botão só volta depois da rodada da resposta.
  Status: ✅ (navegador e API real).

- [x] **Falha não perde a spec**
  Depois de três tentativas com falha, a spec continua na tela, o motivo diz "A última rodada falhou. Rode de novo antes
  de aprovar." e "Rodar de novo" aparece.
  Status: ✅ (1ª passada).

- [x] **A spec aberta se atualiza**
  Com o card aberto, o fim da rodada provoca nova leitura de `GET .../spec`, sem recarregar a página. Ver o item pedido
  sumir do texto depende de agente e GitHub reais.
  Status: ✅ a nova leitura (1ª passada). 🔒 a mudança no texto.

- [ ] **O kit diz como tratar o pedido**
  O trecho do `/spec` manda editar a spec existente, define a precedência e limita a regra da proposta à primeira
  escrita. `kit/` e `.claude/` trazem o mesmo texto e `KIT_VERSION` é 10.
  Status: ✅ texto e versão (leitura do diff e `kitSync`). 🔒 o comportamento de um agente real, inclusive dois pedidos
  seguidos num rascunho de proposta.

- [x] **Papel**
  `viewer` não vê "Pedir mudança" nem "Aprovar", e o `POST` dele responde 403 `BOARD_ROLE_INSUFFICIENT`. O dono vê e
  dispara.
  Status: ✅ (navegador e API real). `operator` e `maintainer` só em teste de componente e do contrato.

- [x] **Disparos simultâneos**
  De dois pedidos com texto ao mesmo tempo, um cria a rodada e o outro recebe 409 `CARD_RUN_ACTIVE`. Na tela, o diálogo
  do recusado continua aberto, com o texto, e um toast explica o motivo.
  Status: ✅ (API real; o comportamento na tela é da 1ª passada).

- [x] **Confirmar fica em carregamento durante a requisição**
  Um segundo clique durante o envio não cria outra rodada: o botão de confirmar fica desabilitado, com `aria-busy`. O
  "Cancelar" continua habilitado, como no diálogo de antes.
  Status: ✅ (navegador, com a requisição retida).

- [x] **Foco e teclado**
  O foco entra em "O que mudar" ao abrir e ao falhar a validação, volta para "Pedir mudança" ao cancelar ou apertar Esc,
  e cai em "Parar" depois do disparo. Tab vai do Aprovar para "Pedir mudança", com anel de foco visível.
  Status: ✅ (navegador).

- [x] **Tema e responsivo**
  Os dois botões aparecem inteiros em qualquer largura e modo de abrir o card, nos temas claro e escuro. Com o painel
  abaixo de 448 px eles empilham com largura total; a partir daí dividem a linha. Quando nem a largura toda basta, o
  rótulo do Aprovar quebra em duas linhas.
  Status: ✅ (navegador, de 390 a 1440 px, nos três modos).

## Roteiro de teste manual

Preparação: `pnpm stack:up`, entre com uma conta de GitHub do emulador, importe `agent-board-demo/sample-app` e crie uma
tarefa em "Nova tarefa". O executor de teste termina cada rodada em 3 s.

| # | Entrada | Esperado |
|---|---------|----------|
| 1 | Abra o rascunho pronto na página do card, em 1280 px | "Aprovar tarefa e mandar para Tarefas" e "Pedir mudança" lado a lado |
| 2 | "Pedir mudança" e confirme vazio, depois só com espaços | "Escreva o que mudar.", foco no campo, nenhuma requisição |
| 3 | Cancele ou aperte Esc | Diálogo fecha, foco volta para "Pedir mudança" |
| 4 | Confirme com "tire o item 3" | Card em "Escrevendo", Aprovar travado, pedido na linha do tempo; no fim, os dois botões voltam |
| 5 | `fake-executor.mjs script <boardId> <slug> needs_input success`, peça mudança | Pergunta aberta, sem "Pedir mudança"; Aprovar só volta depois de responder e a rodada terminar |
| 6 | `script ... failed failed failed`, peça mudança e antecipe com `due` duas vezes | "Falhou", "Rodar de novo" confirma sem texto, Aprovar travado |
| 7 | `script ... silent`, rode e clique em "Parar" | "Parado", "Rodar de novo" confirma sem texto |
| 8 | `POST .../runs` com `{"stageKey":"spec"}` num rascunho pronto | 422 `CARD_DRAFT_FEEDBACK_REQUIRED` |
| 9 | Entre como `viewer` | Sem "Pedir mudança" e sem "Aprovar"; `POST` responde 403 |
| 10 | Abra o card sobre o quadro em "Janela" a 768 px | Botões empilhados; "Aprovar tarefa e mandar para Tarefas" em duas linhas, inteiro |
| 11 | Em "Painel lateral", em 640, 768 e 800 px | Botões empilhados, rótulos inteiros |
| 12 | Em "Painel lateral", em 900 px | Botões lado a lado |
| 13 | Repita 1, 10 e 11 no outro tema e em 390 px | Mesmo resultado; em 390 px, empilhados |
