# Critérios de Aceite (Checklist)

- [x] **Mover um card deixa evento com autor e hora**
  Ao mover um card para Tarefas ou Concluído pela rota `move`, a timeline mostra no grupo de destino a frase "<login> moveu para <Tarefas|Concluído>" com a hora. Mover para a mesma posição (`decision.unchanged`) não grava evento, e as recusas (`CARD_RUN_ACTIVE`, `CARD_DRAFT_NOT_APPROVED`, `CARD_NOT_FOUND`) também não. Visto no app: "qa-act-owner moveu para Concluído · 2 de dez. de 2026, 17:06", sozinho no grupo Concluído.

- [x] **Disparar, rodar de novo e aprovar a etapa viram eventos distintos**
  A rota `runs` grava `trigger` quando o card entra numa etapa, `rerun` quando roda a mesma etapa de novo e `approve_stage` quando aprova uma etapa que esperava aprovação. Disparos que não são de pessoa (`cycle`, `retry`, `answer`, `pr_comment`) não gravam evento `action`, e as recusas (`CARD_RUN_ACTIVE`, `RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE`) também não. O disparo foi visto no app; `rerun`, `approve_stage` e os gatilhos sem evento só no teste de rota.

- [x] **Parar uma etapa deixa evento**
  A rota `stop` grava "<login> parou a etapa" no grupo da etapa em que o card estava. Parar um card sem run ativa devolve `CARD_RUN_NOT_ACTIVE` e não grava. Visto no app: "qa-act-owner parou a etapa" no grupo Testando.

- [ ] **Aprovar e descartar spec deixam evento**
  Aprovar um rascunho ou uma spec do backlog grava "<login> aprovou a spec" no grupo Tarefas. Descartar um rascunho grava o evento no card e uma linha na Atividade com o título e o slug da spec, porque o card sai do board. A aprovação foi vista no app (grupo Tarefas). O descarte só foi coberto pelo teste de rota: a pilha não tinha rascunho para descartar.

- [x] **Mudança de limite de WIP e gate de aprovação aparece na Atividade**
  Salvar `stage-settings` grava uma linha com cada campo que mudou, com valor antes e depois; `wipLimit` `null` aparece como "sem limite". Salvar sem mudar nada não grava, e um `PATCH` recusado (`VALIDATION_FAILED`, `BOARD_ROLE_INSUFFICIENT`) também não. Visto no app: "Limite de WIP de Executando: sem limite → 3". O gate foi coberto só por teste.

- [ ] **Mudança de fluxo e de descoberta aparece na Atividade**
  `flow-settings` grava `maxStageRetries` e `autoResolveConflicts` que mudaram; voltar ao valor do arquivo (`null`) aparece como "o valor do board.yml". `discovery-settings` grava a troca de `webSearch` só quando o valor muda. Coberto só por teste de rota e de componente; a troca de `webSearch` não foi feita no app.

- [ ] **Recarga do board.yml aparece na Atividade só quando muda o board**
  `reload` com `outcome: "updated"` grava uma linha com o sha curto e as etapas adicionadas, removidas e alteradas. `unchanged`, `missing`, `invalid` e `BOARD_RELOAD_STAGE_HAS_CARDS` não gravam. Coberto só por teste de rota: o fixture do GitHub falso não permite mudar o arquivo.

- [ ] **Membros e papéis aparecem na Atividade**
  Convite grava login e papel. Mudança de papel grava login, papel anterior e novo, e não grava quando o papel enviado é o atual. Remoção grava login e papel, com texto diferente para convite pendente cancelado e membro ativo removido. Recusas (`BOARD_MEMBER_ALREADY_EXISTS`, `BOARD_MEMBER_CHANGE_FORBIDDEN`, `BOARD_MEMBER_ROLE_NOT_ALLOWED`, `BOARD_MEMBER_NOT_FOUND`) não gravam. Os convites foram feitos no app, mas as linhas não foram conferidas na tela; a cobertura vem do teste de rota.

- [ ] **Credencial registrada sem segredo**
  Salvar ou remover a tarefa agendada de uma etapa grava só a chave da etapa e a ação. O documento gravado, a resposta da Atividade e a tela não têm URL de disparo, token nem os últimos caracteres de nenhum dos dois. Os erros `CREDENTIALS_ENCRYPTION_NOT_CONFIGURED`, `CREDENTIAL_STAGE_NOT_FOUND`, `CREDENTIAL_STAGE_NOT_CLOUD`, `CREDENTIAL_FIRE_URL_INVALID` e `CREDENTIAL_NOT_FOUND` não gravam. Coberto por teste de rota e pelo teste novo de `recordBoardActivity`, que recusa um `detail` com campo a mais. Não percorrido no app.

- [x] **Atividade só para maintainer ou acima**
  `GET /boards/:id/activity` responde 200 para `owner` e `maintainer`, 403 `BOARD_ROLE_INSUFFICIENT` para `operator` e `viewer`, 403 `BOARD_REPOSITORY_ACCESS_LOST` para quem perdeu o repositório e 404 para quem não é membro. No app a aba some para quem não pode ver, e a URL digitada à mão mostra "Seu papel neste board não permite esta ação.". Visto com as quatro contas: dono e mantenedor veem a aba; operador e leitor não, e a URL direta mostra o erro traduzido. O 404 de não-membro e o `BOARD_REPOSITORY_ACCESS_LOST` ficaram no teste de rota.

- [x] **Atividade paginada da mais recente para a mais antiga**
  A primeira página traz até 20 linhas em ordem decrescente de criação, com `nextCursor` quando há mais. "Carregar mais" traz a seguinte sem repetir nem pular linha, inclusive com linhas no mesmo milissegundo, e o botão some na última página. Dois cliques seguidos no botão não duplicam a página. `limit` acima de 100 é reduzido a 100; cursor malformado ou de documento apagado responde 400 `PAGINATION_CURSOR_INVALID`; sem o índice, 503 `PAGINATION_INDEX_MISSING`. Visto no app com 46 linhas (20, 40, 46, sem repetição). O corte em 100 não foi medido por mim.

- [x] **Linha legível mesmo com a etapa removida ou o registro estranho**
  Coluna de uma etapa que saiu do `board.yml` aparece pela chave. Um `detail` que não passa no schema aparece com autor, hora e um texto genérico, sem quebrar a página. Coberto por teste de componente e de mapper.

- [x] **Registro com prazo de expiração**
  Toda linha da Atividade e todo evento `action` gravam `expiresAt` 180 dias depois de `createdAt`; comentários, perguntas, respostas, relatórios e atualizações ficam com `expiresAt: null`. O `firestore.indexes.json` declara a política de TTL nas duas coleções. Medido contra o emulador do Firestore: diferença exata de 180 dias nas duas coleções e `null` no comentário. A expiração real pelo TTL não é observável no emulador.

- [x] **Falha ao registrar não derruba a ação**
  Se a gravação do registro falhar, a ação da pessoa responde como antes (mesmo status e corpo) e a API loga `activity-log` só com o nome do erro, sem caminho de documento nem payload. Um `detail` fora do contrato não é gravado e gera `board-activity-invalid`. Coberto por teste unitário de `activity-log`.

- [ ] **Outra tela aberta vê o evento novo**
  Com o card aberto em outra sessão, a ação de uma pessoa deveria aparecer na timeline da outra sem recarregar, pela mudança do `updatedAt` do card. Não acontece com o card parado: a tela só relê o card enquanto há run ativa (`activeRunRefetchInterval`), e só então a mudança de `updatedAt` recarrega os eventos. Com o leitor numa página de card parado e o dono movendo o card, o evento não apareceu em 27 segundos nem depois de mais 15.

- [x] **Tema e responsivo**
  A Atividade e os eventos `action` da timeline ficam legíveis em light e dark, e em 390 px a aba nova é alcançável pela navegação e as linhas quebram sem rolagem horizontal. Visto em dark e light a 1280 px, e em 390 px (largura útil 375 px): sem rolagem horizontal, a aba Atividade ocupou x=229 a 311 e o evento `action` não deixou espaço vazio abaixo dele.

## Roteiro de teste manual

Preparo: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`). Entre pelo botão "Entrar com GitHub": o emulador abre um seletor de contas; use "Add new account" e informe login, por exemplo, `qa-act-owner`. Importe o repositório `agent-board-demo/sample-app` em Boards > Novo board e use "Sincronizar backlog". Convide `qa-act-maint` (Mantenedor), `qa-act-operator` (Operador) e `qa-act-viewer` (Leitor) em Membros; cada um entra numa janela anônima própria.

1. Como dono, abra Atividade. Esperado: aba presente e estado vazio "Nenhuma mudança registrada".
2. No quadro, abra "Ações de Busca por texto nos cards" > "Mover para Concluído". Abra o card. Esperado: no grupo Concluído, "<login> moveu para Concluído" com hora.
3. Em Configuração, mude o limite de "Executando" para 3 e salve; salve de novo sem mudar nada. Esperado: Atividade mostra uma linha "Limite de WIP de Executando: sem limite → 3" e nenhuma linha nova no segundo salvamento.
4. No quadro, aprove "Avisos no Slack quando um card espera você". Esperado: o card vai para Tarefas e a timeline dele mostra "<login> aprovou a spec" no grupo Tarefas.
5. Mova "Atalhos de teclado no quadro" para Análise e confirme "Disparar Análise"; abra o card e pare a execução. Esperado: "disparou a etapa" no grupo Análise e "parou a etapa" no grupo em que ela estava.
6. Com um mantenedor, abra Atividade. Esperado: aba presente e as mesmas linhas.
7. Com operador e leitor, olhe a navegação do board e abra a URL `/pt-br/boards/<id>/activity` à mão. Esperado: sem aba; a tela mostra "Seu papel neste board não permite esta ação."
8. Com mais de 20 linhas, abra Atividade, role até o fim e clique duas vezes em "Carregar mais". Esperado: 20, depois 40 linhas, sem repetição, e o botão some quando acabam.
9. Alterne claro/escuro no botão do cabeçalho e repita em 390 px de largura. Esperado: sem rolagem horizontal, aba Atividade alcançável, linhas quebrando.
10. Em Credenciais, salve e remova a tarefa agendada de uma etapa (precisa de `CREDENTIALS_ENCRYPTION_KEY` na API). Esperado: duas linhas só com a coluna; nenhuma URL nem token na tela nem na aba Network.
11. Em Descobertas, descarte um rascunho de spec. Esperado: linha na Atividade com título e slug.
12. Em um card com run ativa, abra a página numa segunda janela e peça a ação na primeira. Esperado: o evento chega na segunda sem recarregar. Com o card parado, ele só aparece depois de recarregar.
