# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada prova vem no fim do parágrafo: "pilha" é o app de pé
com emuladores e executor de teste, com as ferramentas do agente chamadas por HTTP.

- [x] **CA1. A etapa termina com partes e sem arquivo** ✅
  Num rascunho em que alguém respondeu a uma pergunta da etapa `spec`, `complete_stage` com `success` e de 2 a 6 partes
  responde `{ ignored: false }` sem ler o GitHub, e o card fica em Rascunhos com as partes na ordem enviada. Com 1 ou 7
  partes a resposta é `400 VALIDATION_FAILED` e a execução continua aberta. Meio: pilha (3, 6 e 2 partes) e rota
  (`agentToolsRoutes`).

- [x] **CA2. Sem resposta de alguém não há divisão** ✅
  Sem resposta na etapa `spec`, a chamada recebe `409 AGENT_SPLIT_NOT_CONFIRMED`. Em ciclo, em outra etapa, com outro
  `outcome` ou em proposta aceita sem refinamento, recebe `409 AGENT_SPLIT_NOT_ALLOWED` com o motivo no `detail`, e nada
  é gravado. Meio: pilha (`NOT_CONFIRMED`) e rota (os quatro motivos).

- [x] **CA3. A ordem das partes é coerente** ✅
  Slug repetido, dependência inexistente e dependência que aponta para a própria parte ou para uma posterior respondem
  `422 AGENT_SPLIT_INVALID` com `reason` e `slug`. Ciclo entre partes cai na mesma regra. Meio: unit
  (`requestSplit`) e rota.

- [x] **CA4. O rascunho mostra as partes** ✅
  O painel lista as partes na ordem, com título, resumo, pedido completo recolhido e "Depende de", todas marcadas.
  Markdown, `<img onerror>` e link `javascript:` no pedido aparecem como texto, sem virar elemento. O viewer vê a lista
  sem caixas, sem botão de criar e sem "Descartar rascunho". Meio: pilha e componente.

- [x] **CA5. A tela diz quanto o clique custa** ✅
  Botão e frase seguem a quantidade marcada, com singular para uma. Com nenhuma, o botão desliga e a tela manda
  descartar o rascunho; o rótulo desligado fica "Criar 0 rascunhos" (achado baixo no relatório). Meio: pilha e
  componente.

- [x] **CA6. Dependência fora da seleção avisa** ✅
  Desmarcar uma parte mostra uma linha para cada parte marcada que depende dela, dentro de uma região `aria-live` que já
  existia vazia. O aviso some ao marcar de novo, sem deixar altura, e não impede a criação. O card criado guarda o
  título em `request.split.missing`. Meio: pilha (aviso) e rota (`missing`).

- [x] **CA7. Criar gera um card por parte marcada** ✅
  Cada card nasce em Rascunhos com o título e o pedido da parte, os anexos do original e "Parte X de Y" com link, e a
  escrita entra na fila na ordem. As não marcadas ficam dispensadas no original. Meio: pilha (2 de 3 e 6 de 6) e unit
  (anexos e ordem da fila; a pilha não tinha anexo).

- [x] **CA8. Clique repetido não repete cards** ✅
  Duas chamadas simultâneas com as seis partes devolveram um `201` e um `409 CARD_SPLIT_ALREADY_DECIDED`, com um só
  conjunto de cards. Numa segunda aba desatualizada, o clique mostrou o toast do erro e releu o card. Meio: pilha e
  emulador.

- [x] **CA9. Falha na criação não deixa metade** ✅
  Slug ocupado entre a checagem e a escrita não grava nenhum card e a API tenta outro, até três vezes. Erro do GitHub
  ou App ausente devolvem o erro e mantêm as partes disponíveis. Meio: unit, rota e emulador. Não foi provocado pela
  tela.

- [x] **CA10. Falha na fila não perde o card** ✅
  Quando a escrita de um card não entra na fila, o card existe, os outros seguem e o toast diz em quantos não começou.
  Meio: unit (`splitDrafts`), rota e hook. A fila do executor de teste não falhou na pilha, então o "Rodar de novo"
  desse caso não foi visto na tela.

- [x] **CA11. O `depends_on` usa slugs finais** ✅
  Com `convite-por-link` ocupado, a parte nasceu `convite-por-link-2`, e `get_card` da segunda devolveu esse slug. O
  `success` sem ele respondeu `422 AGENT_SPEC_DRAFT_INVALID` com `reason: "depends_on_missing"`. Depois de descartar a
  dependência, `dependsOn` veio vazio e a etapa fechou. Meio: pilha.

- [x] **CA12. O original vai para Descartados** ✅
  O motivo é "Dividido em N tarefas", com o login de quem clicou, um link por card criado e "Dispensada" nas outras,
  sem linha da spec nem "spec não encontrada". Com `discard.via` configurado, só a escrita das partes entra na fila.
  Meio: pilha e unit (`discard.via`).

- [x] **CA13. Card dividido não reabre** ✅
  "Reabrir" não aparece no card, na coluna nem na lista, e `POST .../reopen` responde
  `409 CARD_SPLIT_NOT_REOPENABLE`. Mover ou disparar etapa responde `409 CARD_ALREADY_DISCARDED`. Um card descartado
  comum reabriu com `200`. Meio: pilha e rota.

- [x] **CA14. Divisão pendente não se aprova** ✅
  A tela não mostra "Aprovar tarefa" e `POST .../spec/approve` responde `409 CARD_SPEC_NOT_READY`, mesmo com spec de
  rodada anterior. "Descartar rascunho" tira o card do quadro sem criar parte. Meio: pilha e rota.

- [x] **CA15. Só quem dispara etapas cria** ✅
  Viewer recebe `403 BOARD_ROLE_INSUFFICIENT`, chamada sem token válido `401`, board alheio `404 BOARD_NOT_FOUND` e
  slug que não é do board `404 CARD_NOT_FOUND`. Sem executor ou sem GitHub App, nada muda. Meio: pilha e rota.

- [x] **CA16. A ordem aparece no quadro** ✅
  Rascunhos da mesma divisão ficam na ordem das partes no quadro e na lista, e o card do quadro mostra
  "Parte 2 de 2 · depende de ...". A lista mostra só título e selos, como para qualquer rascunho. Meio: pilha e unit.

- [x] **CA17. O ciclo avisa** ✅
  Escolher só a segunda parte em Novo ciclo mostrou "depende de ..., que ainda não está na main". O `dependsOn` do card
  foi semeado no Firestore, porque a spec do executor de teste não tem `depends_on`. Meio: pilha.

- [ ] **CA18. O fluxo de uma spec continua igual** 🔒
  Verificado: `complete_stage` sem `split` segue com as mesmas checagens, e rascunhos sem divisão escrevem, aprovam,
  descartam e reabrem como antes (pilha, suítes e `pnpm e2e`). Não verificado: que um pedido pequeno gere uma spec sem
  pergunta de divisão, o que depende do julgamento de um agente real.

- [x] **CA19. Kit e documentação** ✅
  `.claude/` e `kit/` descrevem a divisão, a versão do kit é 10 nos dois arquivos e `kitSync.test.ts` passa. Meio: unit
  e leitura.

- [x] **CA20. Tema, largura e teclado** ✅
  Painel, resultado e origem ficaram legíveis em claro e escuro, sem rolagem horizontal em 390 px com seis partes de
  texto longo. O axe (WCAG 2.2 AA) não acusou violação em painel, resultado e origem nos dois temas. Depois de criar
  pelo teclado, o foco vai ao título do resultado na página, na janela e no painel lateral. Meio: pilha.

## Roteiro de teste manual

Preparo: `pnpm stack:up` com JDK 21. Entre com "Entrar com GitHub" no emulador (conta nova) e crie o board de
`agent-board-demo/sample-app` pela aba "Colar link". Contas e tokens em `docs/SETUP.md`.

1. Antes de criar a tarefa "Convites e papéis", rode
   `pnpm --filter api fake-executor script agent-board-demo--sample-app convites-e-papeis silent silent`, com as
   variáveis de `.test-stack/env`. Crie a tarefa. Esperado: card em Rascunhos, "Escrevendo".
2. Emita o token com `agent-token`, chame `complete_stage` com `split` de três partes. Esperado:
   `409 AGENT_SPLIT_NOT_CONFIRMED`.
3. Chame `ask` com "Divido em três?" e `complete_stage` com `needs_input`. Responda na tela, emita outro token e repita
   o `success` com as partes (a segunda e a terceira dependendo da anterior). Esperado: "Divisão proposta", três caixas
   marcadas, "Criar 3 rascunhos" e "3 execuções", sem "Aprovar tarefa".
4. Desmarque a primeira. Esperado: aviso de dependência, "Criar 2 rascunhos". Desmarque todas. Esperado: botão
   desligado e a frase que manda descartar o rascunho.
5. Marque a primeira e a segunda e crie só com o teclado. Esperado: foco em "O pedido virou estas tarefas", dois links
   "Rascunho criado", uma "Dispensada", motivo "Dividido em 2 tarefas", sem "Reabrir".
6. No quadro, confira "Parte 1 de 2" acima de "Parte 2 de 2 · depende de ...". Abra a segunda. Esperado: links para o
   pedido original e para a primeira parte.
7. Com uma segunda aba aberta antes do passo 5, clique em "Criar" nela. Esperado: toast "Os rascunhos desta divisão já
   foram criados." e o card relido.
8. Entre como `qa-reader` (convidado como viewer) numa divisão pendente. Esperado: partes visíveis, sem caixa nem
   botão.
9. Com um agente real (`claude -p` no modo local), mande um pedido de três assuntos e outro de um só. Esperado: o
   primeiro pergunta se divide; o segundo escreve a spec sem perguntar.
10. Repita os passos 3 a 6 em claro, escuro e 390 px.
