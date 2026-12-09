# Critérios de aceite: discard-pr-copy

Cada critério traz o status e o meio de verificação. 🔒 quer dizer que nenhum teste ou passada no app rodando confirmou o item.

## Critérios

- [x] **Próximo passo em descarte diz Descartados.**
  Com `isDiscarding(card)` e a PR aberta ainda sem poder ser mergeada, o "O que acontece agora" mostra "A PR registra o descarte e espera os checks e o merge. O card vai para Descartados depois do merge." Meio: unitário (`cardNextStep.test.tsx`). ✅ no texto; 🔒 na tela real.

- [x] **Nota do painel da PR em descarte diz Descartados.**
  A nota abaixo do painel termina em "o card vai para Descartados" e o texto com Concluído não aparece. Meio: componente (`cardPullRequest.test.tsx`). ✅ no texto; 🔒 quebra de linha no mobile e nos dois temas.

- [x] **Confirmação do merge em descarte diz Descartados.**
  O diálogo de "Fazer merge" mostra "O GitHub faz o squash de feat/login em main. O card vai para Descartados." com método, head e base preenchidos. Meio: componente. ✅ no texto; 🔒 na tela real.

- [x] **Card comum e card reaberto continuam com Concluído.**
  Com `discard: null` (card comum ou reaberto pelo "Reabrir") e com `pending: false`, os três textos voltam aos de hoje. Meio: unitário e componente. ✅

- [x] **O selo "PR aberta" não muda.**
  `CardTurnBadge` não faz parte do diff e a chave `board.card.turn.pullRequestOpen` continua intacta. Meio: leitura do diff. ✅ (sem teste visual do selo; 🔒 na tela)

- [x] **PR pronta para merge de um card em descarte não promete Concluído.**
  Com checks verdes e mergeability `clean`, o próximo passo vira `nextStep.merge` ("Sua vez: a pull request está pronta. Revise e faça o merge."), sem destino. Meio: unitário (teste novo desta etapa). ✅

- [x] **Nenhuma string solta nem `error.code` novo.**
  As três chaves moram em `boards.ts`, ao lado das originais. O diff não cria `error.code`. Meio: leitura do diff. ✅

- [ ] **Layout sem quebra no mobile, em tema claro e escuro.**
  O texto novo é do mesmo tamanho do antigo, no mesmo `<p>` e no mesmo `AlertDialogDescription`. Meio: passada no app. 🔒 não verificado (ver report).

## Autorização, ownership e erro

Não se aplica: o diff só escolhe copy a partir de `card.discard`, sem rota, guard, `error.code` nem dado novo.

## Roteiro manual

Pré-requisito: board com `discard.via` configurado no `.kanban/board.yml`, com uma etapa que abre PR.

1. Descarte um card na etapa que abre a PR de registro. O detalhe mostra o aviso "Descartando".
2. Com a PR aberta e checks pendentes, leia "O que acontece agora". Esperado: "...O card vai para Descartados depois do merge."
3. Leia a nota abaixo do painel da PR. Esperado: termina em "o card vai para Descartados".
4. Espere os checks passarem. Esperado: "Sua vez: a pull request está pronta. Revise e faça o merge." sem menção a Concluído.
5. Clique em "Fazer merge". Esperado: diálogo com "O GitHub faz o <método> de <head> em <base>. O card vai para Descartados."
6. Repita os passos 2, 3 e 5 em um card comum na mesma etapa. Esperado: Concluído nos três textos; o selo do card diz "PR aberta".
7. Reabra o card descartado pelo "Reabrir". Esperado: os três textos voltam a Concluído.
8. Repita 2, 3 e 5 em tema claro, escuro e viewport de celular (375 px). Esperado: sem texto cortado nem sobreposição.

## Cross-check

- Tema claro × escuro: texto muda, classe não; conferir só a quebra de linha.
- Mobile × desktop: a nota e o diálogo são os dois pontos com texto longo.
- Papéis no board: a confirmação aparece só para quem pode fazer merge; o diff não mexeu nisso.
