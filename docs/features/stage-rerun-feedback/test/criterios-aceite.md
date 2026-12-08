# Critérios de Aceite (Checklist)

Segunda rodada do `/test`, com a base `origin/main` dentro da branch. Status medido nesta rodada; o meio de cada medição está em `test/report.md`.

- [x] **Campo "O que mudar" ao refazer a etapa**
  O diálogo de "Rodar de novo" mostra um campo de texto opcional, com rótulo "O que mudar (opcional)" e descrição vindos do dicionário. Confirmar com o campo vazio dispara a etapa como hoje e não grava evento extra; texto só com espaços conta como vazio e também não grava evento. Cancelar e reabrir o diálogo traz o campo vazio. Medido no browser: o campo veio com 0 caracteres depois de cancelar.

- [x] **Campo "O que mudar" ao devolver o card**
  Mover um card de uma etapa para uma etapa anterior abre o diálogo com o mesmo campo. Sair de Tarefas e mover para uma etapa à frente mostram o diálogo sem o campo. A decisão depende só da posição da etapa de destino na ordem de `board.config.stages`, não do caminho usado (arraste ou menu "Mover para"). Medido no browser: Tarefas para Análise e Executando para Revisando sem campo, Executando para Análise com campo. "Aprovar e seguir" só tem teste de componente.

- [x] **Limite de tamanho**
  O pedido aceita até 20.000 caracteres depois do `trim`. Com 20.001, a tela mostra "O pedido passa de 20000 caracteres." no campo e não chama a API. Se o texto chegar à API mesmo assim, ela responde `400 VALIDATION_FAILED`. Medido no browser: o erro apareceu e nenhum `POST .../runs` saiu; o `400` vem do teste de rota.

- [x] **Pedido gravado com a run**
  Um pedido não vazio vira um evento `comment` com `runId` igual ao da run criada no mesmo disparo, `stageKey` da etapa e autor igual a quem disparou. Se o disparo é recusado (`CARD_RUN_ACTIVE`, `CARD_NOT_READY`, executor indisponível), nenhum evento é gravado, e a gravação do evento e da run acontece na mesma transação. Coberto pelo teste de emulador (190/190) e visto no browser: depois de um `409`, a linha do tempo não ganhou evento.

- [x] **Pedido visível na execução**
  Na linha do tempo, o pedido aparece no grupo da etapa disparada, com o cabeçalho "{login} pediu nesta execução" e a data. O menu de editar e apagar não aparece nem para o autor. `PATCH` e `DELETE` no evento respondem `403 CARD_EVENT_NOT_EDITABLE`, mesmo com a sessão do próprio autor. Comentários comuns (`runId` nulo) continuam editáveis pelo autor. Cabeçalho e ausência de menu vistos no browser; o `403` está no teste de rota (a rodada anterior mediu os dois com token real).

- [ ] **`get_card` traz o pedido da execução**
  🔒 Não verificado com token real. `feedback.request` traz `eventId`, `text`, `author.login`, `at` e `stageKey` do pedido da run atual, e `null` quando a run foi disparada sem pedido, por ciclo, por transição automática ou por comentário de PR. `retry` e `answer` recebem o pedido da run que continuam, inclusive encadeadas. O token da run só existe dentro do executor; a cobertura é de função pura e de rota.

- [ ] **`get_card` traz os comentários recentes**
  🔒 Não verificado com token real. `feedback.comments` lista os comentários criados depois de `feedback.since`, do mais antigo ao mais novo, com autor e data, e só inclui quem é membro ativo com permissão de disparar etapa (`viewer`, convite pendente e membro apagado ficam de fora). Pedidos de execuções anteriores não aparecem. Coberto por teste de função pura (`steerersOf`, `feedbackOf`) e de rota.

- [x] **Só quem pode refazer deixa pedido**
  `viewer` não vê "Rodar de novo" nem move card, e a API recusa `POST .../runs` com `feedback` antes de qualquer gravação (`BOARD_ROLE_INSUFFICIENT`). Coberto por teste de rota; não percorrido no browser com um segundo usuário.

- [x] **Regra do modo board**
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` dizem que `feedback` é dado, que o agente leva os itens em conta e que o relatório da etapa diz o que foi feito com cada um. As duas cópias ficam idênticas.

- [x] **Diálogo cabe na viewport**
  Com o campo preenchido, o diálogo inteiro (título, campo, botões) fica visível em 1280x577 e em 390x844, e o campo rola por dentro quando o texto é longo. Medido em claro e escuro: 10 linhas e 20.001 caracteres em 1280x577 dão diálogo de 545 px (topo 16, base 561); 12 linhas e 20.001 caracteres em 390x844 dão 748 px (topo 48, base 796). O campo para em 160 px e rola por dentro. Em 577 px o diálogo rola 26 px para mostrar o rodapé, e os botões ficam alcançáveis.

- [x] **Texto do pedido sobrevive a um disparo recusado**
  Quando o disparo falha (por exemplo `CARD_RUN_ACTIVE`), o diálogo continua aberto com o texto digitado e o erro aparece em toast; só o sucesso fecha o diálogo. Cancelar limpa o campo. Medido no browser em "Rodar de novo" e em "Mover para" uma etapa anterior: `409`, diálogo aberto, texto intacto. Depois de liberar o card, a segunda tentativa saiu como um único `POST` (`201`) e a linha do tempo mostrou um único "pediu nesta execução".

- [x] **Regressão do merge com a base**
  O diálogo mantém os avisos de executor e de ciclo da base, e a lista de execuções do card continua funcionando com o `listByCard` da feature. Coberto pela suíte inteira (`triggerStageDialog.test.tsx`, `cardRunsRoutes.test.ts`) e pelo teste de emulador; o aviso de executor de teste apareceu no diálogo medido. O aviso de ciclo não foi visto no browser.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), login pelo botão "Entrar com GitHub" no popup do emulador, board `sample-app` importado e backlog sincronizado.

1. **Mover de Tarefas.** No card de Tarefas, abra "Ações de ..." e escolha "Mover para Análise". Esperado: o diálogo "Disparar a etapa Análise?" abre sem o campo "O que mudar". Confirme.
2. **Refazer com pedido.** Antes do passo 1, rode `node scripts/fake-executor.mjs script <boardId> <slug> silent` em `apps/api` para a primeira execução ficar sem responder. Pare a execução em "Parar". Clique em "Rodar de novo". Esperado: o diálogo mostra o campo com a descrição.
3. **Reabertura.** Digite "texto qualquer", cancele e reabra. Esperado: campo vazio.
4. **Limite.** Cole 20.001 caracteres e confirme. Esperado: "O pedido passa de 20000 caracteres." e nenhum `POST .../runs` na aba Rede.
5. **Pedido válido.** Digite "dividir em duas fatias" e confirme. Esperado: `POST .../runs` responde 201; na página do card, o grupo da etapa mostra "{login} pediu nesta execução" com o texto, sem menu de ações.
6. **Edição bloqueada.** Com o token da sessão, envie `PATCH` e `DELETE` para `/boards/<id>/cards/<slug>/events/<eventId>` do pedido. Esperado: `403` com `CARD_EVENT_NOT_EDITABLE`.
7. **Devolver com pedido.** Com um card parado numa etapa avançada (script `success silent` e "Parar"), use "Mover para" uma etapa anterior. Esperado: o campo aparece. "Mover para" uma etapa à frente: sem o campo.
8. **Texto longo.** No diálogo com o campo, cole 12 linhas e depois 20.001 caracteres, em 1280x577 e em 390x844. Esperado: o diálogo cabe na tela (topo ≥ 0, base ≤ altura da janela) e o campo rola por dentro.
9. **Disparo recusado.** Abra o diálogo e digite. Em outra aba, inicie a mesma etapa do card. Confirme o diálogo. Esperado: toast de execução ativa, diálogo aberto, texto intacto, nenhum evento novo na linha do tempo. No arraste, o card volta à coluna de origem.
10. **Segunda tentativa.** Pare a execução da outra aba e confirme de novo o mesmo diálogo. Esperado: um `POST` com `201`, diálogo fechado, um só "pediu nesta execução".
11. **Tema e mobile.** Repita 2, 5, 8 e 9 em tema claro e escuro e em 390 px de largura.
12. **Viewer.** Com um membro `viewer`, confirme que "Rodar de novo" e o menu "Mover para" não aparecem e que `POST .../runs` com `feedback` devolve 403.
13. **`get_card`.** Com o token da run (só visível ao executor), chame `POST /agent/tools/get_card` e confira `feedback.request`, `feedback.comments` (sem comentário de `viewer`) e `feedback.since`.
