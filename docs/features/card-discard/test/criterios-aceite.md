# Critérios de Aceite (Checklist)

- [ ] **Coluna Descartados recolhida no fim do board**
  O board mostra Descartados depois de Concluído, recolhida, com a contagem visível mesmo quando é 0. Clicar
  abre a lista dos cards descartados, o mais recente primeiro, e o botão do cabeçalho recolhe de novo; o
  estado não persiste ao recarregar. Nenhum card pode ser solto na coluna, nem pelo arrasto nem pelo menu
  "Mover para".

- [ ] **Card descartado fica fora do fluxo**
  Um card em Descartados não mostra controles de run, não aparece em "Não prontas", não entra como candidato
  de ciclo e não conta em Concluído. Mover, arrastar ou disparar etapa nele pela API responde 409
  `CARD_ALREADY_DISCARDED`.

- [ ] **Pessoa descarta com motivo**
  Operator ou acima vê "Descartar…" no menu de um card em Tarefas ou numa etapa, sem run ativa e sem PR
  aberta. O motivo é obrigatório: vazio ou só espaços mostra "Escreva o motivo." e a API responde 400
  `VALIDATION_FAILED`; 300 caracteres passa, 301 mostra "O motivo passa de 300 caracteres.". Duplo clique no
  confirmar manda uma requisição só; se a API recusar, o motivo continua no campo.

- [ ] **Descarte recusado nos casos-limite**
  Card em Rascunhos ou Concluído responde 409 `CARD_NOT_DISCARDABLE`; card com run ativa responde 409
  `CARD_RUN_ACTIVE`; card com PR aberta responde 409 `CARD_HAS_OPEN_PULL_REQUEST`; card já descartado ou
  descartando responde 409 `CARD_ALREADY_DISCARDED`. Slug de outro board responde 404 `CARD_NOT_FOUND`, e
  viewer é recusado pelo guard (403) nas duas rotas.

- [ ] **Agente descarta só com permissão**
  Com `discard.byAgent: true`, `complete_stage` com `outcome: "discarded"` leva o card a Descartados (ou à
  etapa de registro), com o motivo tirado da primeira linha do `summary`, cortado em 300 caracteres. Sem a
  permissão, a ferramenta responde 403 `AGENT_DISCARD_NOT_ALLOWED`, o relatório aparece como `failed` com a
  nota do board e o board não repete a etapa sozinho. Run de rascunho, descoberta ou auditoria recebe a mesma
  recusa. A etapa de registro de um descarte já pendente pode terminar com `discarded` sem `byAgent`.

- [ ] **Descarte com registro (`discard.via`)**
  Com `discard.via`, o descarte da pessoa ou do agente dispara a etapa de registro com `run.trigger:
  "discard"`, e o `get_card` traz `card.discard.reason`. O card aparece na etapa com o selo "Descartando" e a
  faixa no detalhe. Sem PR na etapa, o sucesso dela leva a Descartados com `recorded: true`; com PR, o card
  espera o merge, e o merge leva a Descartados, nunca a Concluído.

- [ ] **PR de registro fechada sem merge**
  Se a PR da etapa de registro fecha sem merge, o card vai para Descartados com `recorded: false`, a linha
  do tempo diz "PR fechada sem merge: o card foi para Descartados sem o registro." e a faixa do detalhe avisa
  que o descarte não entrou na base. O comportamento é o mesmo pelo webhook, pelo sync e pelo botão do board.

- [ ] **Reabrir volta para a etapa de origem, parado**
  "Reabrir" no card descartado devolve o card à etapa de onde saiu, `idle`, com `reworkLoops` e `retries` em
  0, a mesma branch e o botão "Rodar de novo" disponível. A alternativa Tarefas põe o card no fim da fila. Se
  a etapa de origem não existe mais no `board.yml` ou o card saiu de Tarefas, só Tarefas é oferecido, sem o
  aviso de etapa removida quando o card nunca teve etapa.

- [ ] **Reabrir recusado nos casos-limite**
  Card que não está descartado nem descartando responde 409 `CARD_NOT_DISCARDED`; card descartando com run
  ativa responde 409 `CARD_RUN_ACTIVE`; card descartando com PR aberta responde 409
  `CARD_HAS_OPEN_PULL_REQUEST`. `target` fora de `stage` e `tasks` responde 400 `VALIDATION_FAILED`.

- [ ] **Card guarda e mostra o descarte**
  O card descartado guarda motivo, etapa de origem, autor (login da pessoa ou o agente da etapa) e data. O
  detalhe mostra a faixa no topo com esses dados enquanto ele está descartado ou descartando, e a faixa some
  depois de reabrir. A linha do tempo ganha o evento `discarded` com o motivo e o `reopened` com o destino, no
  grupo Descartados.

- [ ] **Ciclo**
  Descartar um card que estava num ciclo, pela pessoa ou pelo agente, fecha o item como `stopped` e o ciclo
  segue com os outros. A etapa de registro, quando existe, roda fora do ciclo.

- [ ] **Sync do backlog não mexe no descartado**
  Um card descartado cuja spec continua `approved` ou passou a entregue no índice fica em Descartados depois
  do sync; o sync atualiza título, spec e bloqueios, mas não muda a raia.

- [ ] **Config do board**
  `discard` ausente vale `byAgent: false` e sem `via`. `discard.via` com uma key que não é etapa recusa o
  `board.yml` com a mensagem traduzida de `discard_via_invalid`.

- [ ] **Lista, busca e notificação**
  A visão Lista tem a seção Descartados recolhida; a busca mostra o card com o subtítulo "Descartados"; a
  notificação de card movido diz "Descartados" quando o agente leva o card até lá.

- [ ] **Tema e responsivo**
  Coluna recolhida e aberta, diálogos e faixa legíveis em tema claro e escuro, no desktop e a 390 px, sem
  texto cortado no título vertical nem no motivo (o motivo longo no card da coluna aparece truncado com
  reticências, e inteiro na faixa do detalhe). O foco volta ao botão da coluna ao abrir e recolher, e Esc
  fecha os diálogos.

- [ ] **Kit documenta o outcome novo**
  O `board-mode.md` do kit (versão 5) e o deste repositório listam `discarded`, quando usar, que depende de
  `discard.byAgent` e onde vai o motivo; o `kit/.kanban/board.yml` traz o bloco `discard` comentado.

## Roteiro de teste manual

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev` (ou `pnpm stack:up`). Entre pelo botão "Entrar com
GitHub" do emulador com uma conta nova (`qa-carddiscard@example.com`); o e-mail `user@example.com` do seed
serve para e-mail e senha, mas só a conta do popup importa o repositório. Importe `agent-board-demo/sample-app`
em `/pt-br/boards/new` e clique em "Sincronizar backlog".

1. **Coluna vazia.** No quadro, role até o fim. Esperado: botão "Mostrar descartados (0)". Clique: a coluna
   abre com cabeçalho "Descartados 0" e o botão vira "Recolher descartados".
2. **Descartar sem motivo.** Menu "Ações de Busca por texto nos cards" → "Descartar…" → "Descartar" sem
   digitar. Esperado: "Escreva o motivo." e nenhuma requisição.
3. **Motivo longo.** Cole 301 caracteres. Esperado: "O motivo passa de 300 caracteres.". Troque por
   "Ideia reprovada na triagem: nota 3 de 10." e clique duas vezes rápido em "Descartar". Esperado: o diálogo
   fecha, Tarefas passa de 3 para 2, "Mostrar descartados (1)", e o log da API mostra um `POST .../discard`.
4. **Coluna com card.** Abra a coluna. Esperado: o card com "Motivo: …" e a branch. O menu dele não oferece
   "Mover para Descartados" em nenhum outro card.
5. **Detalhe.** Abra o card. Esperado: faixa "Descartado" com motivo, "Descartado por @login em <data>", botão
   "Reabrir", status "Parado em Descartados", "Nada pendente agora." e nenhum botão de rodar. Linha do tempo
   com o grupo "Descartados" e o evento.
6. **Reabrir para Tarefas.** "Reabrir" → só "Voltar para Tarefas", sem aviso de etapa removida → "Reabrir".
   Esperado: a faixa some e o card volta ao fim de Tarefas.
7. **Agente descarta.** Com o card "Atalhos de teclado no quadro", grave `outcomes: ["discarded"]` em
   `fakeExecutorScript/<boardId>__keyboard-shortcuts` (o CLI `fake-executor.mjs` ainda não aceita esse valor)
   e dispare Análise pelo menu. Esperado: em poucos segundos o card vai para Descartados com "Descartado pelo
   agente de Análise".
8. **Reabrir para a origem.** "Reabrir" → "Voltar para Análise, parado" marcado → "Reabrir". Esperado: card em
   Análise, "Parado", botão "Rodar de novo".
9. **Lista e busca.** Alterne para Lista: seção "Descartados" recolhida. Ctrl+K, digite o nome do card
   descartado: o resultado traz o subtítulo "Descartados".
10. **Tema e celular.** Alterne claro e escuro; repita 1, 4, 5 e 6 a 390 px. Esperado: título vertical da
    coluna recolhida inteiro, motivo quebrando linha no detalhe e truncado com reticências no card da coluna.
11. **Viewer (não percorrido neste `/test`).** Convide um segundo login como viewer em Configuração → Membros.
    Esperado: sem "Descartar…" nem "Reabrir"; `POST .../discard` e `.../reopen` com o cookie dele respondem 403.
12. **`discard.via` e PR (não percorrido).** Num repositório com `discard: { via: pr }` e a etapa `pr` com
    `pullRequest`, descarte um card: ele vai para a etapa com "Descartando"; mergeie a PR no GitHub falso
    (`feat/qa-pr-merged`) e confira Descartados com registro; repita fechando sem merge (`feat/qa-pr-closed`) e
    confira o aviso na faixa.
