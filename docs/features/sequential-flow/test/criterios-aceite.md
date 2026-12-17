# Critérios de Aceite (Checklist)

Status: ✅ aprovado · ❌ reprovado · 🔒 não verificado. O meio de cada verificação está no `report.md`.

- [x] ✅ **`flow.order` tem padrão `sequential`**
  Um `board.yml` sem o bloco `flow` é lido como `sequential`, e um config já salvo sem `flow` cai no mesmo padrão
  (`flowOrderOf`). `flow.order: free` desliga a regra por inteiro; qualquer outro valor é recusado pelo schema com
  erro de validação do `board.yml`. Meio: unitário (`boardConfig.test.ts`, `cardFlow.test.ts`).

- [x] ✅ **Card em Tarefas só chega à primeira etapa ou a Concluído**
  Com `sequential`, `POST .../runs` com `stageKey` da segunda etapa em diante volta 409 `CARD_STAGE_OUT_OF_ORDER`
  e não cria run (`GET .../runs` continua com 0 itens). A primeira etapa segue permitida. Concluído, a partir de
  Tarefas, também (trabalho feito fora do board). Meio: unitário, rota (`cardRunsRoutes`) e chamada real à API do
  emulador (`develop` e `pr` recusados, `move` para Concluído aceito).

- [x] ✅ **Card parado numa etapa sem sucesso não avança por cima dela**
  Um card em `analyze` cuja última run terminou em `needs_input` (ou falha) não vai para a etapa seguinte nem para
  Concluído: `runs` com `review` e `move` com `lane: done` voltam 409 `CARD_STAGE_OUT_OF_ORDER`. Rodar a mesma
  etapa de novo continua aceito (201). Meio: unitário, rota (`boardCardsRoutes`) e API real.

- [x] ✅ **Retroceder é livre**
  Levar o card para Tarefas ou para uma etapa anterior nunca é recusado, mesmo com `sequential`. O mesmo vale para
  um card em Concluído, que pode voltar a qualquer etapa pelo menu. Meio: unitário (`cardFlow`), rota (`move` para
  Tarefas a partir de `develop`) e API real (Concluído para Tarefas).

- [x] ✅ **Etapa seguinte depois de sucesso**
  Quando a última run da etapa atual terminou com `success`, a etapa seguinte e Concluído (se for a última) ficam
  liberados; as seguintes continuam recusadas. Meio: unitário (tabela do `cardFlow.test.ts`). Pelo app, o
  caminho "sucesso e avança" é o da etapa automática do executor de teste, não medido em separado.

- [x] ✅ **Entradas do próprio board ignoram a ordem**
  Ciclo, resposta a pergunta, comentário/conflito/checks de PR, retentativa, retomada por limite de uso e o registro
  de descarte (`discard.via`) não passam pela regra: só gatilho ausente (rota `runs`) ou `drag` é recusado. O corpo
  de `POST .../runs` não aceita `trigger`, então a pessoa não se passa por ciclo. Meio: unitário
  (`orchestratorDecide`, `orchestratorPullRequest`) e emulador (`orchestratorRuns.emulator`, 197 testes). A rota
  `.../discard` com board que declara `discard.via`: 🔒 não exercitada (o board de exemplo não declara `via`).

- [x] ✅ **`flow.order: free` libera tudo**
  Com `free`, `move` para Concluído a partir de uma etapa do meio responde 200 e `runs` aceita qualquer etapa. Meio:
  rota (`boardCardsRoutes`, config com `flow.order: free`) e unitário. Pelo app: 🔒 o board de exemplo do emulador
  não declara `free` e o `board.yml` vem do repositório de exemplo, então não foi possível trocá-lo na pilha.

- [x] ✅ **Arrasto: colunas bloqueadas apagam e mostram o motivo**
  Ao arrastar um card de Tarefas, Executando, Revisando, Testando e Aguardando PR ficam com `data-drop-blocked`,
  corpo em opacidade 0,4 e o subtítulo vira cadeado + "Termine Análise antes" (também no `title`). Análise e
  Concluído não ficam bloqueadas. Ao soltar numa coluna bloqueada não sai nenhuma requisição, nenhum diálogo abre e
  o card continua em Tarefas; o bloqueio some no fim do arrasto. O texto aparece no cabeçalho em vez de tooltip, porque
  o arrasto nativo não dispara hover. Meio: e2e no navegador, claro e escuro, mais teste de componente. O cursor
  "não permitido" em si: 🔒 não visível em screenshot (o `dragover` sem `preventDefault` é o que o produz).

- [x] ✅ **Contraste e truncamento do motivo**
  O texto do motivo mede 9,95:1 no tema claro e 9,36:1 no escuro sobre o cabeçalho colorido da coluna, e o `span`
  usa `text-overflow: ellipsis` com `white-space: nowrap`. Nome de etapa longo real: 🔒 não testado (as colunas do
  board de exemplo são curtas); o estilo computado e o `title` com o motivo inteiro foram conferidos.

- [x] ✅ **Menu "Mover" só lista destinos válidos**
  O menu de um card em Tarefas mostra "Descer", "Mover para Análise", "Mover para Concluído" e "Descartar…", sem
  Executando, Revisando, Testando nem Aguardando PR. Mesmo resultado no kanban desktop (claro), no kanban a 390 px
  (escuro) e na lista a 390 px (claro). Um card em Concluído continua oferecendo Tarefas e todas as etapas (reabrir
  é retrocesso). Meio: e2e e teste de componente (`boardListView`, `boardColumnsMove`).

- [x] ✅ **Recusa da API com o card desatualizado vira toast traduzido**
  Quando o poll ainda não trouxe o estado novo e a API recusa, o toast mostra "Este card ainda não pode ir para essa
  coluna: as etapas anteriores a ela precisam terminar antes. Voltar para uma etapa anterior continua livre." com
  o sufixo padrão "(Código do erro: …)". O card não muda de coluna. Meio: e2e, com as leituras da API bloqueadas
  para manter o quadro defasado.

- [x] ✅ **Copy do `CARD_STAGE_OUT_OF_ORDER` e cobertura de `apiErrors`**
  O código existe em `apiErrors` e `apiErrorCodesTranslated.test.ts` passa (2 testes). A mensagem vale para os três
  casos de recusa (card em Tarefas, card numa etapa, card indo para Concluído). Meio: unitário e e2e (toast).

- [x] ✅ **Papel e autenticação não mudam**
  `runs` continua exigindo papel `trigger` e `move` exige `prioritize`; um viewer recebe 403 `BOARD_ROLE_INSUFFICIENT`
  antes de a regra de ordem ser avaliada. Meio: rota (testes existentes de `cardRunsRoutes` e `boardCardsRoutes`,
  verdes). Sessão ausente e card de outro board (404 `CARD_NOT_FOUND`): cobertos pelos mesmos testes existentes.

- [x] ✅ **Clique duplo / disparos simultâneos**
  Dois disparos simultâneos no mesmo card deixam passar um só e o outro volta `CARD_RUN_ACTIVE`; a ordem não
  troca esse código quando as duas etapas são válidas. Meio: emulador (`orchestratorRuns.emulator`, teste ajustado
  para disparar `analyze` duas vezes).

- [x] ✅ **Kit e documentação**
  `kit/.kanban/board.yml`, `docs/board/IMPORT.md` e `docs/board/ARCHITECTURE.md` descrevem `flow.order`, o padrão
  e as exceções. Meio: leitura do diff, sem execução.

## Roteiro de teste manual

Pré-requisito: emulador de pé (`pnpm emulators`, `pnpm dev`), conta de QA do emulador com login do GitHub
(`qa-sequential-flow@example.com`, criada pelo popup "Add new account" do emulador), board de `sample-app` importado
e backlog sincronizado.

1. **Arrasto bloqueado.** No Kanban, arraste "Busca por texto nos cards" (Tarefas) até a coluna Executando e segure
   sem soltar. Esperado: Executando, Revisando, Testando e Aguardando PR ficam esmaecidas, com cadeado e "Termine
   Análise antes"; Análise e Concluído ficam normais. Solte sobre Executando: nada abre, nenhuma requisição sai, o
   card fica em Tarefas e o esmaecimento some.
2. **Arrasto válido.** Arraste o mesmo card para Análise. Esperado: abre "Disparar a etapa Análise?"; confirmar
   cria a run e o card muda de coluna.
3. **Menu.** Em Tarefas, abra "Ações de <card>". Esperado: só "Mover para Análise" e "Mover para Concluído" entre os
   destinos. Repita na visão Lista e com a janela em 390 px.
4. **Meio do fluxo.** Com o executor de teste, programe `needs_input` para um card
   (`pnpm --filter api fake-executor script <boardId> <slug> needs_input`) e dispare Análise. Esperado: o card fica
   em Análise aguardando resposta; "Mover para Concluído" e "Mover para Revisando" não aparecem no menu, e chamar a
   API devolve 409 `CARD_STAGE_OUT_OF_ORDER`.
5. **Retrocesso.** Do mesmo card, "Mover para Tarefas". Esperado: aceito, sem recusa.
6. **Defasagem.** Abra o board em duas abas. Na primeira, leve um card de Concluído para Tarefas e dispare Análise.
   Na segunda (sem recarregar), peça "Mover para Revisando" para o mesmo card e confirme. Esperado: toast com a
   mensagem de ordem e o card não muda.
7. **Tema e celular.** Repita 1 e 3 no tema escuro e a 390 px. Esperado: motivo legível, sem quebra de linha no
   cabeçalho da coluna.
8. **`flow.order: free`.** Num repositório importado, acrescente `flow: { order: free }` ao `.kanban/board.yml`,
   leia de novo o board e arraste um card de Tarefas para Revisando. Esperado: nenhuma coluna esmaece e o diálogo de
   disparo abre.
