# Critérios de Aceite (Checklist)

- [ ] **Ações só nas tarefas pendentes**
  Num ciclo rodando ou pausado, cada tarefa pendente tem "Subir", "Descer" e "Tirar do ciclo" na coluna "Fila". Tarefa rodando, terminada, parada ou tirada não tem botão. A primeira pendente mostra "Subir" desativado e a última mostra "Descer" desativado, e o clique nelas não envia nada.

- [ ] **Subir e descer trocam só entre pendentes**
  A tarefa troca de lugar com a pendente mais próxima na direção escolhida, e quem está rodando ou terminou fica onde estava. O que já roda não é interrompido, e a ordem nova vale na próxima vaga. A posição nova é anunciada para leitor de tela.

- [ ] **Cliques seguidos não geram recusa**
  Três cliques em "Subir" no mesmo instante movem a tarefa uma vez. O clique feito enquanto a requisição anterior não respondeu é ignorado, sem mensagem de erro.

- [ ] **Confirmação antes de tirar**
  "Tirar do ciclo" abre um diálogo que diz que o card fica onde está e pode entrar em outro ciclo. O foco começa em "Manter no ciclo". Esc ou "Manter no ciclo" fecham sem escrever nada.

- [ ] **Aviso de dependência**
  Se outra tarefa do ciclo depende da que sai, o diálogo cita o título dela, e o texto faz parte da descrição que o leitor de tela anuncia. O aviso não bloqueia a retirada.

- [ ] **Estado da tarefa tirada**
  A tarefa continua listada no fim da tabela, sem número, com o título apagado e o selo "Tirada por <login>". Ela não mostra etapa, não conta como falha e sai do total do ciclo, da lista de ciclos e do aviso de fim. Um login de 39 caracteres quebra linha no celular sem alargar a primeira coluna.

- [ ] **Card livre depois de tirado**
  O card continua em Tarefas, na mesma ordem, sem o selo do ciclo. Ele aparece em Novo ciclo e pode entrar em outro ciclo na hora. O ciclo antigo não mostra etapa, decisão nem atividade do que a tarefa fizer no ciclo novo, e o selo do card leva ao ciclo novo.

- [ ] **Última pendente encerra o ciclo**
  Tirar a última pendente sem nada rodando, com o ciclo rodando ou pausado, deixa o ciclo "Concluído". Sai um único aviso de fim, com o total sem as tiradas, e o próximo ciclo da fila começa. Com uma tarefa ainda rodando, o ciclo continua.

- [ ] **Recusa quando a tarefa já começou**
  Se a tarefa começou entre abrir a tela e clicar, a API responde 409 `CYCLE_ITEM_STARTED`, a tela mostra "Esta tarefa já começou a rodar." e relê o estado. Uma tarefa que já terminou ou saiu responde 409 `CYCLE_ITEM_LEFT`.

- [ ] **Recusa com a tela desatualizada**
  Se a vizinha que a pessoa viu não é mais a vizinha real, a API responde 409 `CYCLE_ORDER_CHANGED`. A tela mostra "A ordem da fila mudou. Confira a ordem atual e tente de novo." e atualiza a tabela.

- [ ] **Edição concorrendo com o avanço do ciclo**
  Uma retirada disparada junto com o avanço nunca deixa a tarefa tirada ganhar execução. O resultado é um dos dois: ela sai e a seguinte começa, ou a resposta é `CYCLE_ITEM_STARTED` e ela roda normalmente.

- [ ] **Recusas de escopo e de estado**
  Ciclo inexistente ou de outro board responde 404 `CYCLE_NOT_FOUND`, e tarefa que não está no ciclo responde 404 `CYCLE_ITEM_NOT_FOUND`. Ciclo na fila responde 409 `CYCLE_NOT_STARTED`, ciclo terminado responde 409 `CYCLE_NOT_ACTIVE` e corpo inválido responde 400 `VALIDATION_FAILED`. Nenhuma dessas respostas escreve no ciclo.

- [ ] **Permissão**
  Quem tem `trigger` edita a fila, mesmo sem ter iniciado o ciclo. `viewer` não vê a coluna "Fila", e um `POST` direto responde 403 `BOARD_ROLE_INSUFFICIENT`.

- [ ] **Registro na atividade**
  Cada mudança aparece na atividade do ciclo com autor, hora e posições, em ordem de horário entre as entradas dos agentes. O ciclo guarda as 20 mudanças mais recentes.

- [ ] **Foco no teclado**
  Depois de subir ou descer, o foco fica no botão da mesma tarefa, inclusive quando ela chega à ponta. Depois de cancelar, ele volta ao botão que abriu o diálogo. Depois de tirar, ou de cancelar quando o botão já não existe, ele vai para o título "Andamento". Vale na página inteira e no painel lateral, que continua aberto.

- [ ] **Celular e temas**
  Em 390 px e em 360 px a coluna "Fila" aparece sem rolar, e os três alvos de toque têm 40 px e não se cruzam. O título e o selo da linha tirada têm contraste de pelo menos 4,5:1 nos temas claro e escuro.

## Roteiro de teste manual

Preparação: `pnpm stack:up`, entre com GitHub pelo emulador (o primeiro usuário vira dono), importe `agent-board-demo/sample-app` e sincronize o backlog. Para a primeira tarefa continuar rodando, rode `pnpm --filter api fake-executor script <boardId> <slug> silent` apontando para os emuladores da pilha.

| # | O que fazer | Resultado esperado |
|---|-------------|--------------------|
| 1 | Novo ciclo com 3 ou mais tarefas, uma por vez, e abrir a tela do ciclo | Coluna "Fila" só nas pendentes; "Subir" da primeira pendente e "Descer" da última desativados |
| 2 | Na terceira linha, apertar "Subir" pelo teclado | Ela vira a segunda, o foco fica no botão dela e a atividade mostra "mudou da 3ª para a 2ª posição" |
| 3 | Clicar três vezes seguidas em "Subir" numa tarefa mais abaixo | Sobe uma posição e nenhum erro aparece |
| 4 | "Tirar do ciclo" numa tarefa da qual outra depende, depois Esc | O diálogo cita a dependente; ao fechar, nada muda e o foco volta ao botão |
| 5 | Repetir e confirmar | Linha no fim, sem número, "Tirada por <seu login>"; total diminui em um; foco em "Andamento" |
| 6 | Abrir Tarefas e Novo ciclo | O card está no lugar, sem selo, e pode ser escolhido |
| 7 | Criar um ciclo com a tarefa tirada | Entra na fila; o selo do card leva ao ciclo novo |
| 8 | Abrir o diálogo, fazer a tarefa começar e confirmar | "Esta tarefa já começou a rodar." e a tabela atualiza |
| 9 | Com duas pessoas no mesmo ciclo, reordenar numa tela e clicar na outra antes da releitura | "A ordem da fila mudou. Confira a ordem atual e tente de novo." |
| 10 | Pausar, parar a execução da tarefa rodando e tirar todas as pendentes | Ciclo "Concluído", um aviso com o total sem as tiradas, próximo ciclo rodando |
| 11 | Entrar como membro `viewer` | Sem coluna "Fila" |
| 12 | Repetir os passos 1 e 4 em 390 px, nos temas claro e escuro | Três botões visíveis sem rolar e textos legíveis |
