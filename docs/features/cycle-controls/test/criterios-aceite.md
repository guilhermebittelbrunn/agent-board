# Critérios de aceite: ciclo, pausar, revisar decisões e avisar dependências

Cada critério tem o resultado esperado e o meio de verificação. O status medido está no `report.md`.

## Pausar e retomar

**1. Pausar com etapa rodando**
A pessoa clica em Pausar durante uma etapa. A tela mostra "Pausando" e, quando a etapa termina, "Pausado por <login> em <data>". O card segue para a próxima coluna com a marca "Ciclo pausado", a run nova fica `queued` e a segunda spec não começa. Meio: e2e + `GET` do ciclo e leitura do Firestore.

**2. Retomar**
Retomar tira a trava (`board.pausedCycleId` volta a `null`), a run segurada começa e o ciclo volta a "Rodando". Dois cliques seguidos não criam segunda run nem erro. Meio: e2e, rota (`boardCyclesRoutes`).

**3. Pausar e retomar são idempotentes**
Pausar um ciclo pausado e retomar um ciclo rodando respondem 200 sem efeito novo. Meio: rota.

**4. Ciclo na fila ou encerrado**
Pausar ou retomar um ciclo `queued` responde 409 `CYCLE_NOT_STARTED`; um ciclo encerrado responde 409 `CYCLE_NOT_ACTIVE`. As duas mensagens aparecem traduzidas. Meio: rota, `apiErrorCodes`.

**5. Parar um ciclo pausado**
Os itens pendentes viram `skipped`, a run segurada para e a trava do board é limpa. Meio: e2e + Firestore.

**6. Papéis**
`viewer` vê o estado de pausa e as revisões, sem botões. `POST` de `pause`, `resume` e `decisions` devolve 403 `BOARD_FORBIDDEN`. Ciclo ou evento de outro board responde 404. Meio: rota (403 e 404); UI do viewer só por componente.

**7. Pausa durante uma promoção**
Pausar no instante em que a etapa seguinte é promovida deixa essa etapa terminar e segura a posterior. Meio: e2e (acontecido por acaso) e emulador.

## Revisar decisões

**8. Concordo**
Concordo grava a revisão, mostra "<login> concordou." e tira a decisão de produto de "Para revisar" e do contador. Meio: e2e, componente.

**9. Mudar: validação e diálogo**
O diálogo mostra a decisão original, a etapa de volta e as etapas refeitas. Resposta vazia mostra "Escreva a nova resposta." e não envia; mais de 1.000 caracteres é recusado. Os botões ficam bloqueados enquanto a requisição roda. Meio: e2e, schema.

**10. Mudar com ciclo em andamento**
O diálogo diz "Quando o ciclo terminar, <spec> volta para <etapa>". Ao fim do ciclo o card volta à etapa mais cedo pedida, a run nasce com `trigger: "answer"` e a linha do tempo ganha o evento `answer` apontando para o `report`. Meio: e2e + Firestore.

**11. Mudar com ciclo encerrado ou parado**
Num ciclo que já soltou o board, o diálogo diz "agora" e a mudança se aplica na hora. Num ciclo parado por pessoa, uma mudança pendente mostra "Não aplicada porque o ciclo foi parado" e Mudar de novo a aplica. Meio: e2e, componente.

**12. Ciclo parado que ainda segura o board**
Parado por falha com outra spec rodando a etapa, o diálogo diz "Quando o ciclo terminar" e só aplica quando essa spec fecha a etapa. Meio: componente (texto), emulador (aplicação).

**13. Mudança que não pode aplicar**
Card em Concluídas ou com run ativa mostra o motivo traduzido (`CYCLE_DECISION_CARD_DONE`, `CARD_RUN_ACTIVE`). Meio: serviço (`cycleDecisions.test.ts`).

**14. Erros da rota de decisões**
Decisão inexistente: 404 `CYCLE_DECISION_NOT_FOUND`. Já aplicada: 409 `CYCLE_DECISION_ALREADY_APPLIED`. Etapa que não existe mais: 422 `CYCLE_DECISION_STAGE_NOT_FOUND`. Corpo inválido: 400. Meio: serviço e emulador (a rota só repassa o código).

## Pendências de infraestrutura

**15. Seção por spec**
As pendências aparecem agrupadas por spec, na ordem do ciclo, cada uma com a etapa. Texto de agente com HTML ou markdown aparece como texto puro. Sem pendência, a seção mostra o estado vazio. Meio: e2e, componente.

**16. Contrato do agente**
`complete_stage` aceita `infraPending` opcional (até 10 textos de até 300 caracteres); agentes antigos continuam válidos. Meio: contrato.

## Aviso de dependência em Novo ciclo

**17. Dependência fora da main**
Escolher uma spec que depende de outra que não está `done` mostra "depende de X, que ainda não está na main". Escolher as duas mostra "que está neste ciclo" e explica que a branch sai da main sem o código. Dependência fora do board mostra "que não está no board". Meio: e2e, componente.

## Transversais

**18. Tema e responsivo**
Cabeçalho com Pausar/Retomar/Parar, linhas de revisão, diálogo, pendências e aviso de dependência legíveis em claro e escuro e a 390 px, sem rolagem horizontal da página. Meio: e2e.

**19. Marca no quadro**
Card de ciclo pausado mostra "Ciclo pausado" no quadro. Meio: e2e.

**20. Cobertura de erros**
Todo `error.code` novo tem copy em `apiErrors`. Meio: `apiErrorCodes`.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`, login pelo botão do GitHub do emulador, board de `agent-board-demo/sample-app` importado e backlog sincronizado.

1. Em Novo ciclo, escolha `search-cards` e `keyboard-shortcuts`, "Uma por vez", e inicie. Esperado: tela do ciclo com "Rodando".
2. Durante a Análise de `search-cards`, clique em Pausar. Esperado: "Pausando", depois "Pausado por <seu login>"; a tarefa 2 segue "Aguardando a vez"; no quadro, "Ciclo pausado" no card pendente.
3. Na aba "Para revisar", clique em Mudar numa decisão, deixe a resposta vazia e confirme. Esperado: "Escreva a nova resposta.". Preencha "Usar a abordagem B" e confirme. Esperado: toast "Mudança registrada.", a linha mostra "Volta para Análise quando o ciclo terminar" e o contador cai.
4. Clique em Concordo em outra decisão. Esperado: "<login> concordou.".
5. Clique duas vezes depressa em Retomar. Esperado: "Rodando"; só uma run nova por etapa.
6. Deixe o ciclo terminar. Esperado: o card da mudança volta à Análise com a run em andamento e o evento "respondeu" na linha do tempo.
7. Inicie outro ciclo, pause, clique em Parar o ciclo e confirme. Esperado: "Parado"; a mudança pendente diz "Não aplicada porque o ciclo foi parado"; Mudar de novo diz "agora" e aplica.
8. Escreva uma pendência de infraestrutura num `report` do ciclo (campo `infraPending`). Esperado: seção agrupada pela spec, com `<b>` e `[link](...)` visíveis como texto.
9. Em Novo ciclo, com uma spec pronta que dependa de uma não entregue, escolha-a. Esperado: aviso "Dependências fora da main". Escolha também a dependência. Esperado: "que está neste ciclo".
10. Repita os passos 2, 3 e 9 em tema escuro e a 390 px.
11. Com um usuário `viewer`, abra o ciclo. Esperado: sem Pausar, Retomar, Concordo e Mudar. `POST` em `pause`, `resume` e `decisions` devolve 403.
