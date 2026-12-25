# Critérios de Aceite (Checklist)

- [x] **Filtro por vez, estado e ciclo no quadro**
  A barra acima das colunas tem os menus Vez (Sua vez, Vez do runner), Estado (Rodando, Aguardando você, Falhou, PR aberta) e Ciclo. Cada menu aceita vários valores marcados e mostra o número de selecionados no gatilho ("Estado, 2 selecionados"). O menu Ciclo só aparece quando algum card pertence a um ciclo; sem ciclo, a barra mostra só Vez e Estado.

- [x] **Campos diferentes combinam em E, valores do mesmo campo em OU**
  `?vez=voce&estado=falhou` mostra só o card em que é a vez da pessoa e o estado é Falhou. `?estado=falhou,aguardando` mostra os cards em qualquer um dos dois estados. Um campo vazio não restringe nada. "Rodando" segue o turno do runner em execução; um card só enfileirado (`waiting_runner`) entra em "Vez do runner", não em "Rodando".

- [x] **O filtro vale para o quadro e para a lista**
  A mesma URL filtra as duas visões, e alternar entre Kanban e Lista mantém `?vez=…&estado=…`. A lista mostra "Nenhum card neste filtro." nas seções sem resultado e o selo "N de M" em cada seção.

- [x] **O filtro mora na query string e sobrevive a recarga e link colado**
  Marcar valores grava `?estado=falhou%2Cpr-aberta` (a vírgula sai codificada, e a leitura aceita as duas formas) sem recarregar a página e sem criar entrada no histórico. Recarregar ou abrir a URL numa aba nova reaplica o recorte. Dois cliques em sequência rápida deixam os dois valores gravados. Voltar sai do quadro; não desfaz o filtro.

- [x] **Valores inválidos na URL são ignorados**
  `?estado=xyz&vez=` mostra o quadro inteiro e nenhum filtro ativo; tokens desconhecidos nunca chegam ao DOM. `?ciclo=inexistente` mostra o menu Ciclo com "1 selecionado" marcado como "Ciclo encerrado", zero cards e "Limpar filtros".

- [x] **Filtro de ciclo inclui os cards na fila do ciclo**
  Um card de Tarefas que está na fila de um ciclo em andamento (`cycleId` nulo, item `pending`) entra no filtro daquele ciclo. Cards de um ciclo encerrado entram pelo `cycleId`. O menu lista os ciclos em uso, do mais novo ao mais antigo, com o rótulo "Ciclo de {data}".

- [x] **Posição real da fila em Tarefas com filtro ativo**
  Com o filtro de ciclo, o 2º e o 3º cards do backlog continuam mostrando "2" e "3" (`title` "Posição 2" e "Posição 3"), não "1" e "2". O número vem da fila inteira, não da lista recortada.

- [x] **Reordenar fica bloqueado com filtro ativo; mover entre colunas continua**
  Com filtro, o menu de um card de Tarefas perde "Mover para o topo", "Subir" e "Descer" e mantém "Mover para Análise", "Mover para Concluído" e "Descartar…". Sem filtro, o menu volta completo. Soltar um card de Tarefas sobre outro de Tarefas com filtro não deve reordenar, mesmo que o cursor ainda indique soltar.

- [x] **Contagem "N de M" por coluna e no resumo da barra**
  Cada coluna mostra os cards que passam sobre o total da coluna, e a barra mostra o total geral ("2 de 16 cards") em um elemento com papel `status`. Sem filtro, só o total de sempre aparece. A faixa recolhida de Descartados mostra só a contagem filtrada, sem o "de M"; aberta, mostra "N de M".

- [x] **Zero resultado**
  Com filtro e nenhum card passando, a barra troca o resumo por "Nenhum card corresponde aos filtros.", cada coluna mostra "Nenhum card neste filtro." e a dica "Backlog ainda não sincronizado" não aparece. "Limpar filtros" restaura todos os cards, remove os parâmetros da URL e leva o foco para o gatilho "Vez", que continua na tela.

- [x] **Botão "Limpar filtros" só existe com filtro ativo**
  Sem filtro a barra mostra apenas os menus. Com filtro, o botão limpa os três campos de uma vez. O foco não cai no `body` depois da ação.

- [x] **Abrir e fechar o detalhe do card preserva o filtro**
  Em modo página, Voltar devolve o quadro com a mesma query. Em modo janela ou painel, a URL do card não leva a query, então o quadro atrás aparece sem filtro enquanto o detalhe está aberto; Esc ou Voltar restauram `?estado=…` e o recorte.

- [x] **Card que muda de estado sai do recorte na leitura seguinte**
  Quando a leitura incremental traz um card que deixou de passar no filtro, ele some da coluna e o resumo da barra se ajusta (ou vira "Nenhum card corresponde aos filtros."). O filtro roda sobre os cards já carregados, sem chamada nova à API ao marcar ou desmarcar valores.

- [x] **Tema claro e escuro**
  Barra, selos de quantidade, resumo e estados vazios são legíveis nos dois temas. O texto do resumo (12 px) e o botão de limpar ficam acima de 4,5:1 nos dois (estimado pela luminosidade das cores computadas).

- [x] **Mobile (360 px)**
  A barra quebra linha sem rolagem horizontal da página (`scrollWidth` igual a `clientWidth`). Os gatilhos e o "Limpar filtros" têm 44 px de altura, e o menu de checkbox abre pelo toque.

- [x] **Função pura de filtro no contrato**
  `filterCards`, `cardMatchesFilter`, `normalizeCardFilter` e `isCardFilterActive` vivem em `@repo/kanban-contract` e têm testes para E entre campos, OU dentro do campo, campo vazio, token desconhecido e PR aberta × fechada. SDK e API não mudam, e nenhum `error.code` novo foi criado.

- [x] **Autorização e papéis**
  O filtro só esconde o que já chegou ao navegador; quem vê o quadro (qualquer papel) vê o filtro, e nenhuma rota nova nem dado novo é aberto. Não há ownership nem `error.code` a testar nesta feature.

## Roteiro de teste manual

Pré-requisito: board com cards em Tarefas (3, dois deles na fila de um ciclo ativo), um card aguardando resposta, um rodando, um falho, um em PR aberta e um card de ciclo encerrado.

1. Abrir o quadro sem filtro. Esperado: três menus (Vez, Estado, Ciclo), sem "Limpar filtros" e sem "N de M".
2. Abrir `…/boards/<id>?vez=voce&estado=falhou`. Esperado: só o card falho; "Revisando 1 de 1"; as outras colunas "0 de N" com "Nenhum card neste filtro."; "Limpar filtros" visível.
3. Alternar para Lista. Esperado: mesma URL, mesmo recorte.
4. Limpar, abrir Estado e marcar Falhou e PR aberta em sequência rápida. Esperado: URL `?estado=falhou%2Cpr-aberta`, os dois marcados, sem recarregar. Recarregar: o recorte volta. Voltar: sai do quadro.
5. Abrir `?estado=xyz&vez=`. Esperado: quadro completo, sem filtro ativo.
6. Abrir `?ciclo=inexistente`. Esperado: Ciclo com 1 selecionado, zero cards, "Limpar filtros".
7. No menu Ciclo, marcar o ciclo em andamento. Esperado: Tarefas "2 de 3", posições 2 e 3.
8. No menu de ações do card de Tarefas, com e sem filtro. Esperado: com filtro, sem Subir/Descer.
9. Com `?estado=falhou,pr-aberta`, abrir um card em modo janela, olhar o fundo, fechar com Esc e repetir com Voltar. Esperado: fundo sem filtro; ao fechar, URL e recorte de volta.
10. `?vez=voce&estado=rodando` (zero resultado): Tab até "Limpar filtros", Enter. Esperado: URL limpa, foco em "Vez".
11. Com filtro ativo, mude o estado de um card filtrado por fora. Esperado: ele sai do recorte na leitura seguinte.
12. Repetir 2, 4 e 10 em tema claro e em 360 px. Esperado: sem rolagem horizontal, gatilhos de 44 px, texto legível.
