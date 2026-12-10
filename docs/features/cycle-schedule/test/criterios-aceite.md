# Critérios de Aceite (Checklist)

Marcados `[x]` os critérios que passaram nesta etapa (teste automatizado, emulador ou execução no app). `[ ]` indica
falha ou critério que ficou sem medição; o motivo e o meio de cada um estão em `test/report.md`.

Rodada 2 (reteste após o retrabalho): o critério "Tema e responsivo" passou a `[x]` com contraste medido no app, e o
texto da janela de tolerância foi conferido na tela. Os demais critérios vêm da rodada 1; o diff entre as rodadas só
tocou o estilo do dia marcado e a copy da janela.

- [x] **Ligar a agenda na Configuração**
  Um maintainer ou owner abre Configuração › Ciclo e agenda, liga "Rodar um ciclo sozinho", escolhe horário, dias e
  specs por ciclo e salva. A tela passa a mostrar "Roda com a credencial de @login", o próximo ciclo e o aviso
  "Agenda salva." sem recarregar. O dono da agenda é quem salvou e `armedAt` fica no instante do save.

- [x] **Validação dos campos**
  Hora fora de `00:00`–`23:59`, nenhum dia marcado, dia repetido, specs por ciclo 0 ou acima de 10, fuso que não é
  IANA ou campo desconhecido são recusados com 400 `VALIDATION_FAILED`. No app, o formulário mostra "Marque ao menos
  um dia." no campo e não envia nada; um segundo clique em "Salvar agenda" sem alteração não faz nova chamada porque o
  botão só habilita com o formulário alterado.

- [x] **Só maintainer ou owner edita**
  Operator e viewer veem a seção com campos desabilitados, sem botão de salvar e com o texto "Só maintainer ou owner
  muda a agenda." Um `PUT` direto deles responde 403 `BOARD_ROLE_INSUFFICIENT`; quem perdeu o repositório recebe 403
  `BOARD_REPOSITORY_ACCESS_LOST`. Sem sessão, o guard devolve 401.

- [x] **No horário, o ciclo começa com as primeiras specs de Tarefas**
  Com a agenda ligada e o horário vencido há menos de 3 horas, a primeira leitura do board ou a chamada da rota de
  relógio cria um ciclo com as N primeiras specs prontas de Tarefas, na ordem do board. Cards não prontos, órfãos, com
  etapa rodando ou já em outro ciclo são pulados. O ciclo usa as opções da agenda e `origin: "schedule"`.

- [x] **Nunca duas vezes no mesmo horário**
  Duas reservas simultâneas do mesmo horário deixam só uma vencer (transação). Uma segunda chamada da rota no mesmo
  horário responde 200 com `fired: 0`. Salvar a agenda depois do horário de hoje não dispara o horário de hoje, e a
  reserva recusa qualquer horário anterior ao último save (`armedAt`).

- [x] **Horário perdido**
  Se ninguém leu o board nem chamou a rota até 3 horas depois do horário, o horário é registrado como `missed` e
  nenhum ciclo começa fora de hora. A seção mostra "perdido" e o próximo horário segue normal.

- [x] **Espera o ciclo em andamento**
  Com um ciclo manual rodando ou pausado, o ciclo agendado entra na fila (`queued`) e começa quando o anterior
  termina. Se o ciclo agendado anterior ainda estiver ativo, o novo horário não cria outro e registra
  `previous_active`.

- [x] **Limites de coluna valem**
  As etapas do ciclo agendado respeitam o limite de cards de cada coluna, como um ciclo manual: uma spec espera na
  fila até a vaga. Com o board em pausa de disparos, o ciclo é criado e as etapas esperam a retomada.

- [x] **Credencial de quem ligou**
  As etapas do ciclo agendado registram como disparador o dono da agenda e rodam no executor dele. Se outro maintainer
  salvar a agenda ligada, a tela avisa antes ("Ao salvar, o ciclo agendado passa a rodar com a sua credencial.") e ele
  passa a ser o dono. Quem salva a agenda desligada não muda o dono.

- [x] **Sem credencial válida, não começa e avisa**
  Sem runner online nem tarefa agendada que sirva à primeira etapa, nenhum ciclo é criado; a seção mostra o motivo
  traduzido do código (`RUN_EXECUTOR_UNAVAILABLE`, `RUN_NO_CREDENTIAL_FOR_STAGE` ou `CYCLE_RUNNERS_UNAVAILABLE`) e o dono
  recebe a notificação "Ciclo agendado não começou". A agenda continua ligada para o próximo horário.

- [x] **Dono perde o papel, a agenda desliga**
  Se no horário o dono não é mais membro ativo, ou o papel efetivo dele não dispara etapas, a agenda é desligada com
  `disabledReason: "owner_lost"`, nenhum ciclo começa e os maintainers e o owner são notificados. Falha temporária do
  GitHub não desliga: registra `refused` e tenta no próximo horário.

- [x] **Sem specs prontas**
  Com Tarefas vazia ou sem spec pronta, o horário registra `no_specs` e nenhum ciclo é criado, sem notificação.

- [x] **Rota de relógio protegida**
  Sem `CRON_SECRET` configurado, `GET /cron/cycle-schedules` responde 503 `CRON_NOT_CONFIGURED`. Sem o header ou com
  segredo errado, 401 `CRON_UNAUTHORIZED`. A resposta de sucesso traz só contagens (`boards`, `fired`).

- [x] **Leitura do board sem custo extra**
  Uma leitura do board sem agenda vencida não faz leitura ou escrita a mais no Firestore. Um erro da agenda não derruba
  a leitura do board.

- [x] **Origem visível no ciclo**
  A tela do ciclo criado pela agenda mostra "Iniciado pela agenda de @login"; ciclos manuais e antigos não mostram a
  linha.

- [x] **Atividade do board**
  Ligar ou desligar a agenda aparece na Atividade do board como "{login} ligou/desligou a agenda de ciclos". Mudar só
  horário ou dias não gera entrada.

- [x] **Fuso da linha "Horário de"**
  Quem edita vê na linha o fuso que o envio vai gravar (o de exibição do navegador); quem só lê vê o fuso salvo.
  O `PUT` grava o mesmo fuso que a linha mostrou, mesmo que a agenda salva tenha outro.

- [x] **Notificação do tipo novo**
  `cycle_schedule_failed` tem nível de aviso, abre `/settings` e o switch "Ciclo agendado que não começou" aparece
  ligado por padrão em Conta › Notificações.

- [x] **Tema e responsivo**
  A seção funciona em tema claro e escuro e em 390 px, com os dias da semana quebrando sem rolagem horizontal e rótulo
  acessível em cada dia. O dia marcado usa fundo e texto do tema primário e se distingue do desmarcado com pelo menos
  3:1, inclusive em somente leitura (controles a 50% de opacidade). Medido na rodada 2: editável, 16,0:1 no escuro e
  17,0:1 no claro; somente leitura, 4,8:1 no escuro e 3,3:1 no claro.

- [x] **Janela de tolerância dita na tela**
  A linha "Próximo ciclo" termina em "Pode começar até 3 horas depois do horário.", o mesmo valor de
  `CYCLE_SCHEDULE_CATCH_UP_MS`. Visto no app como maintainer e como operator.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev` (ou `pnpm stack:up`) e `CRON_SECRET` com 32 ou mais caracteres
na API. Entre pelo GitHub do emulador com uma conta de QA (`qa-<feature>@example.com`) e importe `agent-board-demo/sample-app`.

1. **Ligar a agenda.** Configuração › Ciclo e agenda. Ligue "Rodar um ciclo sozinho", ponha o horário 2 minutos à
   frente, deixe 3 specs e os dias de hoje marcados e clique "Salvar agenda". Esperado: toast "Agenda salva.", linha
   "Roda com a credencial de @você" e "Próximo ciclo: <hoje, horário>".
2. **Validação.** Desmarque todos os dias e salve. Esperado: "Marque ao menos um dia." no campo e nenhuma chamada.
   Ponha specs por ciclo 0 ou 11: mensagem de faixa "De 1 a 10".
3. **Disparo pela leitura.** Passado o horário, abra o quadro e depois Ciclos. Esperado: um ciclo "Rodando" com 3
   tarefas, a primeira etapa da primeira spec rodando e as outras "Aguardando a vez" (uma por vez); no detalhe, "Iniciado
   pela agenda de @você". De volta à Configuração: "Último horário (…): ciclo iniciado" com link "Ver ciclo".
4. **Disparo pela rota.** Com a agenda vencida e ninguém lendo o board:
   `curl -i -H "Authorization: Bearer $CRON_SECRET" <api>/cron/cycle-schedules` → 200 `{"data":{"boards":1,"fired":1}}`;
   a segunda chamada → `fired: 0`. Sem header → 401 `CRON_UNAUTHORIZED`. Com a API sem `CRON_SECRET` → 503
   `CRON_NOT_CONFIGURED`.
5. **Papéis.** Em Membros, convide `qa-operator` como Operador, entre com essa conta e abra a mesma seção. Esperado:
   campos desabilitados, nenhum botão "Salvar agenda", texto "Só maintainer ou owner muda a agenda.". Convide um segundo
   maintainer: ao abrir a agenda ligada por outra pessoa, ele vê "Ao salvar, o ciclo agendado passa a rodar com a sua
   credencial."
6. **Fuso.** Com a agenda salva em `America/Sao_Paulo`, abra a seção num navegador em outro fuso (por exemplo
   `Europe/Lisbon`). Esperado: quem edita vê "Horário de Europe/Lisbon."; salvar grava Europe/Lisbon. O operador do passo 5
   continua vendo "Horário de America/Sao_Paulo.".
7. **Dono perde o papel.** Rebaixe o dono a Leitor em Membros, deixe o horário vencer e chame a rota. Esperado: agenda
   desligada com "Desligada porque @login perdeu o papel no board", nenhum ciclo novo e notificação para os maintainers.
8. **Recusa.** Sem runner online nem tarefa agendada para a primeira etapa, deixe o horário vencer. Esperado: nenhum
   ciclo, motivo traduzido na seção ("… não começou. Nenhum runner seu está online…") e aviso no sino com link para
   Configuração.
9. **Visual.** Repita os passos 1 e 3 em tema claro, escuro e 390 px. Esperado: sem rolagem horizontal, foco visível nos
   dias, e dia marcado distinguível do desmarcado (3:1 ou mais, também para quem só lê).
10. **Conta.** Conta › Notificações: o switch "Ciclo agendado que não começou" aparece ligado.
