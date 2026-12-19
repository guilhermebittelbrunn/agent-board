# Critérios de Aceite (Checklist)

Legenda: `[x]` passou, `[ ]` falhou ou não verificado. O meio de cada verificação está no `report.md`.

- [x] **Até cinco sugestões por etapa, seis recusadas**
  O `complete_stage` aceita `suggestions` com até 5 itens, cada um com `title` de 1 a 140 caracteres e `body` de 1 a 1.000, aparados. Seis itens, título ou corpo vazios, ou acima do limite respondem `400 VALIDATION_FAILED`. Sem o campo, o relatório sai com lista vazia e a tela não mostra bloco algum. Verificado em teste de contrato e de rota; a chamada real com token de execução não foi feita.

- [x] **O relatório mostra cada sugestão como texto puro**
  Cada sugestão aparece com título e corpo no relatório da etapa, abaixo do texto do relatório. Marcação HTML, `<script>` e link `javascript:` no título ou no corpo saem como texto, sem virar elemento. Título de 123 caracteres e corpo de 1.000 quebram linha sem estourar a largura da coluna de atividade.

- [x] **"Criar rascunho" e "Dispensar" só para quem tem `trigger`**
  Quem tem papel `trigger` ou acima vê os dois botões em cada sugestão pendente. O leitor vê as mesmas sugestões sem botão algum, e um `POST` dele nas duas rotas responde `403 BOARD_ROLE_INSUFFICIENT`. Sessão sem perfil ou sem sessão cai no guard (`401`), como nas demais rotas do board.

- [x] **"Criar rascunho" gera um card em Rascunhos com o texto da sugestão**
  O clique cria um rascunho na coluna Rascunhos com `título\n\ncorpo` como pedido, enfileira a escrita da spec e mostra o toast "Rascunho criado em Rascunhos.". O slug sai do título (`cobrir-o-filtro-de-etapa`); título que repete um slug existente ganha sufixo (`-2`). Sem executor disponível, a rota responde `RUN_NO_CREDENTIAL_FOR_STAGE` (409) ou `RUN_EXECUTOR_UNAVAILABLE` (503) sem reservar a sugestão.

- [x] **O rascunho mostra o card de origem e linka para o relatório**
  O cabeçalho do rascunho e a aba "Pedido" mostram "Sugerida no card {título}" como link para `/cards/{slug}#card-event-{eventId}`. Na aba "Pedido" o link fica logo abaixo do título "Seu pedido", antes do texto. Rascunho que não nasceu de sugestão não mostra a linha.

- [x] **O link de origem leva o olhar ao relatório certo**
  Ao abrir o link, a página do card de origem rola até o relatório que sugeriu. Rodada 3, no servidor de desenvolvimento (StrictMode ligado), com 14 relatórios depois do alvo: clicar em "Sugerida no card" a partir do rascunho deixa o painel com `scrollTop` 41 de 4.731 em 1280 px (relatório a 7 px do topo do painel) e 128 de 4.906 em 390 px (relatório na janela, `scrollY` 975), em claro e escuro. A recarga direta da URL com hash dá o mesmo resultado. Comentar e apagar o comentário depois do hash leva o painel ao fim nas duas vezes (4.827 e 4.731, o máximo). Build de produção não medido (um `next build` sobrescreveria o `.next` do servidor da pilha); coberto por teste sem StrictMode. **Passou em desenvolvimento; produção 🔒.**

- [x] **Estado da sugestão depois do clique**
  A sugestão criada mostra "Rascunho criado por {login} em {data}" e o link "Abrir rascunho"; a linha do tempo do card de origem ganha "{login} criou um rascunho a partir de uma sugestão" com o título e o link. A sugestão dispensada mostra "Dispensada por {login} em {data}" e a ação "dispensou uma sugestão". O estado fica gravado no `report`, então sobrevive ao recarregar a página.

- [x] **Duplo clique e chamadas concorrentes criam um rascunho só**
  Dois cliques rápidos em "Criar rascunho" geram uma única chamada (o botão fica em `loading` e todos os botões do bloco ficam desabilitados). Duas chamadas simultâneas à rota para a mesma sugestão devolvem `201` e `409 CARD_SUGGESTION_ALREADY_DECIDED`, com um card novo só. A copy do 409 em pt-br é "Alguém já decidiu essa sugestão. A lista foi atualizada."

- [x] **Falha na criação devolve a sugestão a pendente**
  Se `createSpecDraft` recusa ou lança (slug indisponível, GitHub fora), a reserva é desfeita e a sugestão volta a aceitar "Criar rascunho". Se a fila recusa depois de o rascunho existir, a resposta traz `run: null` e o rascunho permanece. Verificado em teste de rota contra o repositório fake; a falha do próprio `giveBack` continua sem tratamento (ver o `report.md`).

- [x] **Dispensar registra uma vez**
  "Dispensar" marca a sugestão e grava a ação `suggestion_dismissed` no card de origem. Dispensar de novo responde `200` sem escrever e sem ação repetida. Dispensar uma sugestão que já virou rascunho responde `409 CARD_SUGGESTION_ALREADY_DECIDED`, e pedir rascunho de uma dispensada também.

- [x] **Escopo do evento e do índice**
  Evento de outro card, evento que não é `report`, evento apagado, inexistente ou índice dentro de 0..4 mas fora da lista respondem `404 CARD_SUGGESTION_NOT_FOUND`, sem revelar se o evento existe em outro card. Índice fora de 0..4, `eventId` ausente ou corpo vazio respondem `400 VALIDATION_FAILED`.

- [x] **`create_card` saiu do contrato**
  A ferramenta não existe em `AGENT_CONTRACT_TOOLS`, no `tools/list` do MCP nem no `checkToolScope`; a chamada responde `404 AGENT_TOOL_NOT_FOUND`. O `docs/board/CONTRACT.md` só cita `suggestions`. Verificado em teste de contrato, de MCP e de rota do agente.

- [x] **Kit e regra do modo board dizem quando usar `suggestions`**
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` são idênticos e explicam que trabalho fora do escopo vai em `suggestions`, não em Pendências. Os trechos de `/review` e `/test` do kit e de `.claude/commands/` repetem a instrução. `KIT_VERSION` é 9 e `kitSync.test.ts` passa com o digest novo.

- [ ] **Sinal de pronto com agente real**
  Um `/review` real que acha um bug fora do escopo deve terminar com a sugestão no card, e o clique deve produzir o card em Rascunhos. Aqui o relatório foi gravado direto no Firestore, sem rodar o agente, e a rota `complete_stage` não foi chamada com token de execução. **🔒 Não verificado**: depende de uma execução real do runner.

- [ ] **`get_card` de uma run de rascunho devolve `request.followup`**
  O agente que escreve a spec deve receber `{ cardSlug, cardTitle }` da origem, sem `eventId`. Coberto por teste de lib com fixture; a run real de rascunho não foi disparada (o executor do emulador é falso). **🔒 Não verificado** em ponta a ponta.

- [x] **Métricas de fluxo ignoram as ações novas**
  `suggestion_drafted` e `suggestion_dismissed` ficam com grupo `null` em `CARD_ACTION_GROUP`, então não entram em tempo de fila nem de execução. O mapa tem de cobrir todas as ações do contrato, senão o typecheck quebra.

- [x] **Claro, escuro e 390 px sem estouro**
  O bloco de sugestões, os dois botões e o link de origem cabem em 1280 px e 390 px nos dois temas, sem rolagem horizontal (`scrollWidth` igual a `clientWidth` em 390). Contraste medido: link de origem 5,62:1 no claro e 7,59:1 no escuro; corpo da sugestão 6,0:1 e 7,08:1.

- [x] **Foco do teclado depois da ação**
  Depois de criar ou dispensar pelo teclado, o foco vai para o status da sugestão ("Dispensada por …" / "Rascunho criado por …"), que fica visível no painel, com anel de foco de 2 px (`:focus-visible`). Rodada 2: medido em claro e escuro, 1280 e 390 px; o foco chega quando o estado volta do servidor (cerca de 4 s no primeiro rascunho, por causa da criação). Com clique de mouse o foco também vai ao status, sem anel. Rodada 3: repetido pelo teclado em 1280 px escuro (dispensar) e 390 px claro (criar), `:focus-visible` verdadeiro, contorno de 2 px. **Passou.**

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev` (ou `pnpm stack:up`), um board importado de `sample-app` com o backlog sincronizado, e duas contas do emulador do GitHub: uma dona do board e outra convidada como Leitor.

1. Entre como dona, abra o card `search-cards` e faça a etapa fechar com `complete_stage` e `outcome: success` com duas sugestões (título e texto curtos). Esperado: HTTP 200; o relatório aparece na atividade com "Tarefas sugeridas" e os dois pares de botões.
2. Repita com seis sugestões. Esperado: `400 VALIDATION_FAILED`, nenhum relatório novo.
3. Em uma sugestão, clique em "Criar rascunho". Esperado: toast "Rascunho criado em Rascunhos."; a sugestão passa a "Rascunho criado por {login} em {data}" com "Abrir rascunho"; a linha do tempo ganha a ação com o título.
4. Clique em "Abrir rascunho". Esperado: card em Rascunhos com cabeçalho "Sugerida no card {título}"; a aba "Pedido" traz o mesmo link abaixo de "Seu pedido", e o texto começa pelo título da sugestão.
5. Clique no link "Sugerida no card". Esperado: volta ao card de origem com `#card-event-{id}` na URL e o relatório visível no painel. O painel fica no relatório, no clique e na recarga, em desenvolvimento.
6. Na outra sugestão, dê dois cliques rápidos em "Criar rascunho". Esperado: um card só em Rascunhos; no máximo uma chamada `POST .../suggestions/draft` na aba de rede.
7. Numa sugestão nova, clique em "Dispensar". Esperado: "Dispensada por {login} em {data}"; ação "dispensou uma sugestão" na linha do tempo; chamar `dismiss` de novo devolve 200 sem ação repetida.
8. Com o foco do teclado em "Dispensar", aperte Enter. Esperado: o foco vai para "Dispensada por …", visível, com anel de foco.
9. Entre como Leitor e abra o mesmo card. Esperado: as sugestões pendentes aparecem sem botões. Com o token dessa sessão, `POST .../suggestions/draft` e `.../dismiss` respondem `403 BOARD_ROLE_INSUFFICIENT`.
10. Com a sessão da dona, chame a rota `draft` com `{ eventId, index: 4 }` (fora da lista): `404 CARD_SUGGESTION_NOT_FOUND`; com `index: 5`: `400 VALIDATION_FAILED`; sobre uma sugestão dispensada: `409 CARD_SUGGESTION_ALREADY_DECIDED`.
11. Chame `POST /agent/tools/create_card` com um token de execução. Esperado: `404 AGENT_TOOL_NOT_FOUND`.
12. Repita os passos 1 a 4 em tema claro, tema escuro e com a janela em 390 px. Esperado: nada estoura a largura; o par de botões quebra linha se faltar espaço.
