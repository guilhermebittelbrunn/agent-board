# Critérios de aceite: resultado da etapa no card

Cada critério traz o status da rodada de teste e o meio que o provou. Legenda: ✅ passou, ❌ falhou, 🔒 não
verificado (motivo na linha).

- [x] **`complete_stage` aceita `result` opcional** — ✅ (rota com mock, schema, HTTP real no emulador)
  Uma chamada com `result: { label, tone }` válido fecha a etapa como antes e grava o resultado no card. Sem
  `result`, o card fica como ficaria sem esta mudança. `label` vazio, só com espaços ou com mais de 40 caracteres
  depois do `trim`, e `tone` fora de `positive`, `caution`, `negative` e `neutral` voltam 400 `VALIDATION_FAILED`.
  Medido: com um run vivo, `label` de 41 caracteres, `tone: "bogus"` e `label` só com espaços voltaram 400
  `VALIDATION_FAILED`; `label` de 40 caracteres com `tone: "neutral"` voltou 200 `ignored: false` e gravou o
  resultado. A parte "a etapa continua aberta depois do 400" só está provada porque a chamada válida logo depois
  fechou a etapa.

- [x] **Último resultado por etapa** — ✅ (emulador Firestore, HTTP real)
  Um novo `complete_stage` com `result` da mesma etapa substitui o anterior dela. Um `complete_stage` sem `result`
  não apaga resultado de nenhuma etapa. Um `complete_stage` repetido depois do fechamento (`ignored: true`) não
  muda nada.
  Medido: a etapa `develop` do card de teste trocou de "Teste · 12/35" (negativo) para o rótulo neutro de 40
  caracteres, e `analyze` ficou intacta. O caso do emulador `keeps the last result of each stage…` passou com o
  `pnpm test` do root (JDK 21). Reabrir o card e sincronizar o backlog não apagar o mapa: não exercitado, o código
  só escreve `stageResults.<etapa>` e nunca o remove.

- [x] **Selo no card do quadro** — ✅ (componente, e2e)
  O card mostra o resultado mais recente como selo abaixo do título, com a cor do `tone`. O `title` é "Etapa:
  rótulo" e o leitor de tela lê "Resultado de Etapa: rótulo". Card sem resultado não mostra selo nem espaço vazio.
  Medido: no quadro, "Teste · 12/35" vermelho em Executando e "Teste · 30/35" verde em Aguardando PR, só o mais
  recente de cada card, ao lado do selo de PR. O texto acessível "Resultado de Análise:" aparece antes do rótulo na
  árvore de acessibilidade. Cards sem resultado não têm linha extra.

- [x] **Selo em Concluído e Descartados** — ✅ (componente, e2e)
  Um card comum em Concluído e um card em Descartados mostram o selo, mesmo sem outros selos de status. Em
  Descartados o selo aparece junto do motivo.
  Medido: "Enxugar o fork do boilerplate" em Concluído mostra o selo neutro; "Tema escuro" em Descartados mostra
  "Teste · 8/35" e, abaixo, "Motivo: Substituída por outra ideia".

- [x] **Coluna e ordenação na Lista** — ✅ com ressalva (componente, e2e)
  Cada linha da Lista com resultado tem o selo na mesma posição. O alternador "Ordem do quadro · Resultado" só
  aparece quando algum card tem resultado. Com "Resultado", as seções ficam em positivo, atenção, negativo,
  neutro e sem resultado; Tarefas e não prontos mantêm a ordem da fila. Um quadro sem resultado não reserva
  coluna.
  Medido: o alternador aparece e o slot existe só no quadro com resultado (testes novos cobrem os dois lados).
  Ressalva: o selo de "Teste · 12/35" começou em x=1013 e o de "Teste · 30/35" em x=1003, 10 px de diferença,
  porque o grupo de selos à direita muda de largura entre as linhas e o slot encosta nele. O alinhamento em colunas
  é aproximado, não exato. A ordem por `tone` com vários cards numa seção ficou coberta só por teste de unidade;
  a passada visual tinha um card por seção.

- [x] **Bloco de resultados no detalhe** — ✅ (componente, e2e)
  O detalhe mostra "Resultados" no topo, com o último resultado de cada etapa na ordem das colunas e a data. Etapa
  que saiu do `board.yml` aparece no fim. Sem resultado e em Rascunhos, o bloco não aparece.
  Medido (página): Análise "Teste · 30/35" e Executando "Teste · 12/35", nessa ordem, cada um com data e hora.
  Modal e Rascunhos: 🔒 não percorridos; o teste do componente cobre a ordem e a ausência sem resultado.

- [x] **Rótulo é texto puro** — ✅ (componente, e2e)
  Um `label` com `<b>`, `**` ou link aparece literal. Rótulo longo é cortado com reticências e o `title` mostra o
  texto inteiro.
  Medido: "Revisão manual · <b>sem nota</b> · neutro…" (gravado direto no Firestore, 80 caracteres) saiu com `<b>`
  literal e cortado em 40 pelo mapper ("…<b>sem nota</b> · neutr"); no quadro o selo termina em reticências dentro
  do card. A string de 80 caracteres só chega ao card por escrita direta; pela API o limite é 40.

- [x] **Kit 7** — ✅ (teste) / 🔒 (aviso de kit atrasado)
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` documentam o `result`; `KIT_VERSION` e os dois
  `kit-version` valem 7; `kitSync.test.ts` passa. Um repositório com kit 6 continua fechando etapas sem `result`
  e o board mostra o aviso de kit atrasado.
  Medido: `kitSync` passou (kanban-contract, 766 testes). O aviso de kit atrasado na Configuração não foi
  aberto: 🔒 sem repositório com kit 6 no seed.

- [x] **MCP expõe o campo** — ✅ (rota com mock)
  `tools/list` traz `result` no `inputSchema` do `complete_stage`, com `maxLength: 40` no `label` e o `enum` do
  `tone`, e a descrição cita o `result`. Coberto por `agentMcp.test.ts`, que passou na suíte da API (2379).

- [x] **Tema e tela pequena** — ✅ (e2e, contraste medido)
  Nos temas claro e escuro, o texto do selo tem contraste AA. A 390 px, quadro, Lista e detalhe não rolam na
  horizontal e o selo trunca.
  Medido (razão de contraste, texto sobre fundo composto): positivo 4,86 a 5,05 claro e 7,18 a 7,71 escuro;
  negativo 5,06 a 5,25 claro e 5,56 a 5,95 escuro; neutro 5,36 claro e 6,46 escuro. A variante `caution` não
  apareceu em nenhum card ao fim da passada (o card que a tinha foi sobrescrito), então a medida dela é 🔒.
  Em 390 px, `scrollWidth` 375 contra `innerWidth` 390 (a diferença é a barra de rolagem) no detalhe, na Lista e no
  quadro: sem rolagem horizontal da página. O quadro Kanban rola horizontalmente dentro de si, como já fazia.

- [ ] **Leitura com papel `viewer`** — 🔒
  Quem tem `viewer` vê os selos; quem não é membro continua recebendo 404 `BOARD_NOT_FOUND`. Não verificado: a
  passada usou só a conta dona do board. As rotas de card não mudaram de guard no diff.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed` e `pnpm dev` (ou `pnpm stack:up`), um board importado de
`sample-app` pelo login do GitHub do emulador e o backlog sincronizado.

1. Em um terminal, rode `node apps/api/scripts/fake-executor.mjs script <boardId> keyboard-shortcuts success
   needs_rework`. Esperado: a mensagem "The next 2 runs … report: success, needs_rework".
2. No quadro, abra "Ações de Atalhos de teclado no quadro", escolha "Mover para Análise" e confirme "Disparar
   Análise". Esperado: em cerca de 10 s o card sai da Análise, passa por Executando e para ali com o selo vermelho
   "Teste · 12/35".
3. Abra o card (clique no título). Esperado: bloco "Resultados" acima de "Detalhes", Análise com "Teste · 30/35"
   verde, Executando com "Teste · 12/35" vermelho, cada um com data e hora.
4. Volte ao quadro e abra o card de "Busca por texto nos cards" depois de levá-lo pelas etapas sem script:
   Esperado: selo verde "Teste · 30/35" em Aguardando PR.
5. Descarte um card com a ação "Descartar…" e o motivo "Substituída por outra ideia". Abra "Descartados".
   Esperado: o selo continua, com "Motivo: …" abaixo.
6. Troque para "Lista". Esperado: o alternador "Ordem do quadro · Resultado" aparece; cada linha com resultado
   mostra o selo antes dos outros selos. Clique "Resultado": positivo, atenção, negativo, neutro, sem resultado;
   Tarefas não muda. Clique "Ordem do quadro": volta ao original.
7. Com `node apps/api/scripts/agent-token.mjs <boardId> <slug>` num card com run vivo, chame `POST
   /agent/tools/complete_stage` com um `label` de 41 caracteres. Esperado: 400 `VALIDATION_FAILED`. Repita com
   40 caracteres e `tone: "neutral"`: 200 e selo neutro no card.
8. Alterne tema claro e escuro e reduza a janela para 390 px. Esperado: texto do selo legível nos dois temas, sem
   rolagem horizontal da página, selo longo com reticências.
9. Entre com uma conta `viewer` do board. Esperado: mesmos selos, sem menu de mover; conta de fora do board recebe
   a página de não encontrado.
