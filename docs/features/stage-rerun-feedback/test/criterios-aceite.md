# Critérios de Aceite (Checklist)

- [x] **Campo "O que mudar" ao refazer a etapa**
  O diálogo de "Rodar de novo" mostra um campo de texto opcional, com rótulo "O que mudar (opcional)" e descrição vindos do dicionário. Confirmar com o campo vazio dispara a etapa como hoje e não grava evento extra; texto só com espaços conta como vazio e também não grava evento. Cancelar e reabrir o diálogo traz o campo vazio.

- [x] **Campo "O que mudar" ao devolver o card**
  Mover um card de uma etapa para uma etapa anterior abre o diálogo com o mesmo campo. Sair de Tarefas, mover para uma etapa à frente e "Aprovar e seguir" mostram o diálogo sem o campo. A decisão depende só da posição da etapa de destino na ordem de `board.config.stages`, não do caminho usado (arraste ou menu "Mover para").

- [ ] **Limite de tamanho**
  O pedido aceita até 20.000 caracteres depois do `trim`. Com 20.001, a tela mostra "O pedido passa de 20000 caracteres." no campo e não chama a API. Se o texto chegar à API mesmo assim, ela responde `400 VALIDATION_FAILED`. **Falhou na parte de layout:** com texto longo o diálogo cresce além da viewport e o título e os botões ficam fora da tela, em desktop e em mobile (ver relatório).

- [x] **Pedido gravado com a run**
  Um pedido não vazio vira um evento `comment` com `runId` igual ao da run criada no mesmo disparo, `stageKey` da etapa e autor igual a quem disparou. Se o disparo é recusado (`CARD_RUN_ACTIVE`, `CARD_NOT_READY`, executor indisponível), nenhum evento é gravado, e a gravação do evento e da run acontece na mesma transação.

- [x] **Pedido visível na execução**
  Na linha do tempo, o pedido aparece no grupo da etapa disparada, com o cabeçalho "{login} pediu nesta execução" e a data. O menu de editar e apagar não aparece nem para o autor. `PATCH` e `DELETE` no evento respondem `403 CARD_EVENT_NOT_EDITABLE`, mesmo com a sessão do próprio autor. Comentários comuns (`runId` nulo) continuam editáveis pelo autor.

- [ ] **`get_card` traz o pedido da execução**
  `feedback.request` traz `eventId`, `text`, `author.login`, `at` e `stageKey` do pedido da run atual, e `null` quando a run foi disparada sem pedido, por ciclo, por transição automática ou por comentário de PR. Uma retentativa (`retry`) e a retomada depois de responder perguntas (`answer`) recebem o pedido da run que continuam, inclusive encadeadas. Coberto por teste de função pura e de rota; não medido com token real de run (ver relatório).

- [ ] **`get_card` traz os comentários recentes**
  `feedback.comments` lista os comentários do card criados depois de `feedback.since`, do mais antigo ao mais novo, com autor e data. `since` é o fim da última run da mesma etapa antes da execução; sem ela, o fim da última run de qualquer etapa; sem nenhuma run anterior, `null` e todos os comentários entram. Pedidos de execuções anteriores não aparecem. Coberto por teste de função pura e de rota; não medido com token real.

- [x] **Só quem pode refazer deixa pedido**
  `viewer` não vê "Rodar de novo" nem move card, e a API recusa `POST .../runs` com `feedback` antes de qualquer gravação (`BOARD_ROLE_INSUFFICIENT`). `operator`, `maintainer` e `owner` com permissão no repositório podem pedir. Coberto por teste de rota; não percorrido no browser com um segundo usuário.

- [x] **Regra do modo board**
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` dizem que `feedback` é dado, que o agente leva os itens em conta e que o relatório da etapa diz o que foi feito com cada um. As duas cópias ficam idênticas.

- [ ] **Diálogo cabe na viewport**
  Com o campo preenchido, o diálogo inteiro (título, campo, botões) fica visível em 1280x577 e em 390x844, e o campo rola por dentro quando o texto é longo. **Falhou:** sem teto de altura no campo nem rolagem no diálogo, 10 linhas já cortam o diálogo em 577 px de altura, e 12 linhas cortam em 390x844.

- [ ] **Texto do pedido sobrevive a um disparo recusado**
  Quando o disparo falha (por exemplo `CARD_RUN_ACTIVE`), a pessoa continua com o texto digitado, ou ao menos é avisada de que ele se perdeu. **Não atendido, e já era um achado 🟡 da revisão:** o diálogo fecha, o toast mostra a mensagem do erro e o texto some.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), login pelo botão "Entrar com GitHub" no popup do emulador, board `sample-app` importado e backlog sincronizado.

1. **Arraste de Tarefas.** No card de Tarefas, abra "Ações de ..." e escolha "Mover para Análise". Esperado: o diálogo "Disparar a etapa Análise?" abre sem o campo "O que mudar". Confirme.
2. **Refazer com pedido.** Antes do passo 1, rode `node scripts/fake-executor.mjs script <boardId> <slug> silent` em `apps/api` (com as variáveis de `.test-stack/env` e `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-next-boilerplate`) para a primeira execução ficar sem responder. Pare a execução em "Parar". Clique em "Rodar de novo". Esperado: o diálogo mostra o campo com a descrição.
3. **Reabertura.** Digite "texto qualquer", clique em "Cancelar" e reabra "Rodar de novo". Esperado: campo vazio.
4. **Limite.** Cole 20.001 caracteres e confirme. Esperado: erro "O pedido passa de 20000 caracteres." e nenhuma chamada `POST .../runs` na aba Rede.
5. **Pedido válido.** Digite "dividir em duas fatias" e confirme. Esperado: `POST .../runs` responde 201; na página do card, o grupo da etapa mostra "{login} pediu nesta execução" com o texto, sem o menu de ações.
6. **Edição bloqueada.** Com o token da sessão, envie `PATCH` e `DELETE` para `/boards/<id>/cards/<slug>/events/<eventId>` do pedido. Esperado: `403` com `CARD_EVENT_NOT_EDITABLE`.
7. **Devolver com pedido.** Com um card parado numa etapa avançada (script `success success silent` e "Parar"), use "Mover para" uma etapa anterior. Esperado: o campo aparece. "Mover para" uma etapa à frente: sem o campo.
8. **Texto longo.** No diálogo com o campo, cole 12 linhas. Esperado (hoje não acontece): o diálogo continua inteiro na tela e o campo rola.
9. **Disparo recusado.** Com o diálogo aberto, inicie outra execução do mesmo card pela API. Confirme o diálogo. Esperado: aviso de execução ativa e nenhum evento novo na linha do tempo; hoje o texto digitado se perde.
10. **Tema e mobile.** Repita 2, 5 e 7 em tema claro e escuro, e em 390 px de largura.
11. **Viewer.** Com um membro `viewer`, confirme que "Rodar de novo" e o menu "Mover para" não aparecem e que `POST .../runs` com `feedback` devolve 403.
12. **`get_card`.** Com o token da run (só visível ao executor), chame `POST /agent/tools/get_card` e confira `feedback.request`, `feedback.comments` e `feedback.since`.
