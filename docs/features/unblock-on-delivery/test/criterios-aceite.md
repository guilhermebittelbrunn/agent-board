# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. "Produto" é a pilha local com emuladores e GitHub falso.

- ✅ **Merge recalcula os bloqueios**
  Mergear na base a PR de um card de que outra tarefa depende relê o backlog e regrava os bloqueios como o Sincronizar. PR fechada sem merge, em outra base ou de registro de descarte não provoca leitura. Meio: produto (botão) e unit (webhook, leitura da PR, base e descarte).

- ✅ **Sem dependente, sem leitura**
  Mergear a PR de um card de que ninguém depende não lê o backlog, e a fila termina vazia. Meio: unit.

- ✅ **Aviso de tarefa liberada**
  Cada tarefa que perdeu o último bloqueio gera um aviso por membro com a preferência ligada, com link para o card. Quem desligou o tipo não recebe. Meio: produto.

- ✅ **Oferta de "Começar quando liberar"**
  A opção aparece só no card bloqueado apenas por dependência. Forçar a chamada em card pronto, com frontmatter inválido ou com status fora do fluxo devolve 409 `CARD_START_ON_RELEASE_UNAVAILABLE`. Meio: produto e API direta.

- ✅ **Quem marcou e desfazer**
  A linha e os detalhes mostram o login de quem marcou. Outra pessoa com permissão desfaz, e marcar de novo mantém a primeira pessoa. Meio: produto (duas contas). Duplo clique: unit.

- ✅ **Permissão conferida na API**
  Viewer não vê o botão e recebe 403 `BOARD_ROLE_INSUFFICIENT`. Slug inexistente ou outro board devolve 404, corpo inválido 400, sem sessão 401. A troca de papel leva até 60 s para valer (cache do guard, anterior a esta tarefa). Meio: produto e API direta. O caso "operator com `read` no GitHub" ficou só com o guard existente.

- ✅ **Card marcado começa sozinho**
  Mergear a PR da dependência põe o card na primeira etapa sem clique, com a credencial de quem marcou, mesmo que outra pessoa tenha provocado a liberação. A marca some. Meio: produto.

- ✅ **Fila, limite e pausa**
  Com o board pausado ou a coluna no limite, o card entra na primeira etapa na fila e roda ao retomar ou abrir vaga. Meio: produto.

- ✅ **Spec ainda proposta**
  Entregue a dependência, o card `proposed` vai para "Aguardando aprovação" com "Começa ao ser aprovada". Ao aprovar, entra na primeira etapa e o toast diz que entrou. Meio: produto e hook.

- ✅ **Disparo recusado**
  Quem marcou perdeu o papel: o card fica em Tarefas, o aviso e a linha do tempo dizem o motivo e a marca é limpa. Sem executor e falha temporária do GitHub: só unit.

- ✅ **Linha do tempo**
  O card que começou sozinho tem uma nota com a dependência e quem marcou, uma única vez. Meio: produto.

- ✅ **Uma vez por entrega**
  Repetir o webhook, com o mesmo id ou outro, não cria execução, aviso nem nota. Dois claims concorrentes dão um vencedor. Meio: produto e emulador.

- ✅ **Recuperação**
  Fila com lease vencido é retomada na próxima leitura do board, sem clique. Meio: produto.

- ✅ **Sincronizar manual antes do merge**
  O Sincronizar libera, avisa e dispara; o merge que chega depois não repete nada. Meio: produto (dependência já entregue e card remarcado).

- ✅ **Card de ciclo ativo**
  Item de um ciclo na fila ou rodando não é disparado nem avisado. Meio: unit.

- 🔒 **Ação manual vence a marca**
  Arraste que dispara o card limpa a marca (unit em `planTrigger`). Mover, descartar e reabrir limpam no código do repositório, mas nenhum teste nem passo no produto conferiu.

- ✅ **Comportamento anterior preservado**
  Suítes de API, app, contrato e e2e passam, incluindo agenda de ciclos, Sincronizar e cards sem o campo novo. Meio: unit, emulador e e2e.

- ✅ **Tema, celular e teclado**
  Lista "Não prontas" (quadro e Lista) e detalhes em claro, escuro e 390 px, sem rolagem horizontal. Marcar pelo teclado mantém o foco no botão, e o nome acessível traz o título. Meio: produto.

## Roteiro de teste manual

Preparação: `pnpm stack:up`, entrar no app com uma conta que tenha login do GitHub, importar `agent-board-demo/sample-app` e clicar em "Sincronizar backlog".

| Passo | Entrada | Resultado esperado |
|---|---|---|
| 1 | Em "Não prontas", "Começar quando liberar" em "Histórico de buscas" | "Começa quando liberar · @login" e "Desfazer" |
| 2 | Levar "Busca por texto nos cards" até Aguardando PR, "Marcar como pronta para review" e "Fazer merge" | "Histórico de buscas" entra em Análise; uma nota; aviso "Tarefa liberada" |
| 3 | Voltar ao quadro (recarregar se ele já estava aberto) | Card na etapa, fora de "Não prontas" |
| 4 | Marcar "Avisos de ciclo"; aprovar, rodar e mergear "Avisos no Slack" | Card vai para "Aguardando aprovação" com "Começa ao ser aprovada" |
| 5 | Pausar o board e aprovar "Avisos de ciclo" | Toast "Tarefa aprovada. O card entrou na primeira etapa."; card na fila |
| 6 | Retomar | Card roda |
| 7 | Entrar como `viewer` | Vê o texto da marca, sem botões |
| 8 | Rebaixar quem marcou para `viewer` e entregar a dependência | Card em Tarefas, aviso e nota com o motivo, marca limpa |
| 9 | Desligar "Tarefa liberada" em Conta, Notificações, e repetir uma liberação | Sem aviso para essa conta |
