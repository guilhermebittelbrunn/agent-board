# Critérios de Aceite (Checklist)

Legenda: ✅ verificado nesta etapa, ❌ falhou, 🔒 não verificado (a evidência precisa de infra que não existe aqui, ou
a passada não chegou a medir). O meio de cada verificação está entre parênteses.

- [x] ✅ **Pausar exige `operator` ou acima, na API**
  `POST /boards/:id/pause` e `POST /boards/:id/resume` vindos de `viewer` respondem 403 com `BOARD_ROLE_INSUFFICIENT` e
  não mudam o board (medido pela rede, com o token de um leitor convidado; as duas rotas e o corpo vazio deram 403).
  Board que não existe responde 404 `BOARD_NOT_FOUND`. 🔒 Ficou sem medir o `operator` cuja permissão no GitHub é só
  `read` (o cliente falso do emulador dá `admin` a quase todo login) e o não-membro de um board que existe; os dois
  estão só nos testes de rota com guard mockado. Esconder o botão na tela não é a única proteção: o leitor não vê o
  botão e a API recusa mesmo assim.

- [x] ✅ **Board pausado não promove nenhuma run**
  Com o board pausado, o arrasto de um card para Análise criou a run e ela ficou na fila: o cabeçalho passou de
  "1 rodando · 0 na fila" para "1 rodando · 1 na fila" e o card não começou. A checagem dentro da transação de `promote`
  passou no teste de emulador contra o Firestore real (pausa gravada, duas runs ficam `queued`, retomar promove uma
  com WIP 1). Os outros gatilhos (retentativa, comentário, ciclo, descoberta, limite de uso) só têm teste de unidade.

- [x] ✅ **Card esperando mostra "Board pausado"**
  No quadro, o card com run na fila mostra o selo "Board pausado" (claro e escuro). No detalhe, "O que acontece agora"
  diz "Os disparos deste board estão pausados. Análise começa quando alguém retomar." O card que já rodava manteve
  "Rodando". 🔒 A visão Lista não foi aberta na tela; o selo nela tem só teste de unidade.

- [x] ✅ **Confirmação com a opção de parar, desmarcada**
  "Pausar disparos" abre o diálogo com "Parar também as execuções em andamento" desmarcado. Confirmar sem marcar pausou
  e deixou a run rodando. Duplo clique em confirmar fez um único `POST /pause`; o botão mostrou o indicador de
  carregamento durante a requisição. O diálogo reaberto voltar desmarcado está só no teste de unidade.

- [x] ✅ **Parar em lote tem o efeito de parar cada card**
  Com a opção marcada e duas runs rodando, o diálogo mostrou "2 rodando agora. Elas param como se você parasse cada
  card." e o botão virou destrutivo. Depois de confirmar, os dois cards ficaram "Parado" com "Parado por qa-owner." e
  nenhum card novo começou. Com uma run, o texto diz "1 rodando agora. Ela para como se você parasse o card." O
  cancelamento no executor é o executor de teste do emulador, não um runner real.

- [ ] 🔒 **Ciclo durante a pausa**
  Um ciclo `running` deve continuar `running` com o board pausado e retomar junto; com a opção de parar marcada, o
  item que rodava sai como `stopped` e o ciclo não encerra, mesmo com `onFailure: stop`. Não foi percorrido na tela
  de Ciclos nesta passada; só os testes com `stopRun` mockado cobrem.

- [x] ✅ **Faixa visível para todos os membros**
  A faixa mostra "Disparos pausados por qa-owner em 3 de dez. de 2026, 11:08" para o dono e para um leitor. "Retomar"
  aparece só para o dono; o leitor não vê "Retomar" nem "Pausar disparos", e o dono perde "Pausar disparos" enquanto
  pausado. A faixa não tem botão de fechar. Um leitor com o board aberto e uma run rodando viu a faixa aparecer cerca
  de 5 s depois de uma pausa feita pela API e sumir depois da retomada, sem recarregar. Sem run ativa o board não
  faz polling: a faixa só sumiu depois de recarregar (comportamento conhecido do plano).

- [x] ✅ **Retomar libera a fila respeitando o WIP**
  Na tela, "Retomar" (duplo clique, um único `POST /resume`) fez a faixa sumir, "Pausar disparos" voltar e o card da
  fila começar ("2 rodando · 0 na fila"). O limite de WIP 1 com duas runs na fila passou no teste de emulador. 🔒
  Retentativa com `notBefore` vencido ou futuro só tem teste de unidade.

- [ ] 🔒 **Comentários acumulados viram um disparo por card**
  Vários comentários na PR de um card parado devem resultar em uma run `pr_comment` na fila e em um único disparo
  depois de retomar, sem `unhandledCommentAt` marcado. Depende de webhook do GitHub; só os testes de
  `orchestratorPullRequest` cobrem.

- [x] ✅ **Pausar e retomar são idempotentes**
  Segunda pausa respondeu 200 e manteve `pausedAt` e `pausedBy` da primeira (14:08 UTC). Retomar um board não pausado
  respondeu 200. Que as chamadas repetidas não gravam atividade está só no teste de rota; a tela Atividade não foi
  relida depois delas.

- [x] ✅ **Validação do corpo da pausa**
  `stopRuns` como texto, chave a mais, corpo ausente e JSON quebrado responderam 400 `VALIDATION_FAILED`. Corpo de
  120 KB respondeu 413 (o corpo traz `VALIDATION_FAILED`). Nenhum deles pausou o board.

- [ ] 🔒 **Webhook de PR durante a pausa**
  Estado, checks e conflito da PR continuam aplicados ao card com o board pausado; só o disparo espera. Exige webhook
  do GitHub e não foi exercitado.

- [x] ✅ **Registro na Atividade**
  A tela Atividade mostrou "qa-owner pausou os disparos do board", "qa-owner pausou os disparos e parou 2 execuções"
  e "qa-owner retomou os disparos do board". O singular ("parou 1 execução") tem teste de unidade novo; na tela só o
  diálogo no singular foi visto.

- [x] ✅ **Board antigo sem o campo**
  Campo ausente, `null`, não objeto e valor malformado leem como não pausado nos testes do mapper. O board recém
  criado no emulador abriu sem faixa.

- [x] ✅ **Tema e responsivo**
  Faixa e selo em claro e escuro, e a faixa e o diálogo em 390 px, ficaram legíveis. Em 390 px o texto quebra em
  quatro linhas e "Retomar" fica ao lado, sem corte; o login `qa-owner` quebra no hífen mesmo com `translate="no"`
  (detalhe cosmético). Não foram capturados o diálogo em tema claro nem o selo em 390 px.

## Roteiro de teste manual

Ambiente: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), JDK 21. Duas contas: entre com GitHub pelo
popup do emulador como `qa-owner` (vira dono do board) e, em outro navegador, como `qa-reader`.

1. Como `qa-owner`, abra `/boards/new`, escolha `agent-board-demo/sample-app`, "Criar board" e "Sincronizar backlog".
2. Antes de disparar, defina o roteiro `silent` dos cards para a run ficar viva:
   `pnpm --filter api fake-executor script agent-board-demo--sample-app search-cards silent` (idem para
   `keyboard-shortcuts` e `dark-theme`).
3. Pelo menu "Ações de Busca por texto nos cards" escolha "Mover para Análise" e "Disparar Análise". Esperado: card
   "Rodando".
4. Clique "Pausar disparos". Esperado: diálogo com a caixa desmarcada e "1 rodando agora. Ela para como se você
   parasse o card." Confirme sem marcar. Esperado: faixa "Disparos pausados por qa-owner em …" e "Retomar"; o botão
   "Pausar disparos" some; o card segue "Rodando".
5. Mova "Atalhos de teclado no quadro" para Análise. Esperado: selo "Board pausado" no card; no detalhe, "Análise começa
   quando alguém retomar."
6. Clique "Retomar" (tente duplo clique). Esperado: faixa some, o segundo card começa, uma requisição só.
7. Pause de novo, marque "Parar também as execuções em andamento" (botão fica destrutivo, "2 rodando agora").
   Confirme. Esperado: os dois cards "Parado por qa-owner."
8. Em "Atividade": três linhas, incluindo "pausou os disparos e parou 2 execuções".
9. Em "Membros", convide `qa-reader` (papel Leitor). No outro navegador, abra o board pausado. Esperado: faixa sem
   botões.
10. Com o token do leitor, `POST /boards/agent-board-demo--sample-app/pause` com `{"stopRuns":false}`. Esperado: 403
    `BOARD_ROLE_INSUFFICIENT`. Repita com `{"stopRuns":"sim"}` como dono: 400 `VALIDATION_FAILED`.
11. Repita os passos 4 a 6 em tema claro e em 390 px (DevTools).
12. Não coberto aqui: ciclo durante a pausa (tela Ciclos), comentário de PR via webhook, operador com permissão `read`
    no GitHub, visão Lista. Devem ser conferidos num ambiente com GitHub App real ou com o roteiro correspondente.
