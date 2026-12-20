# Critérios de Aceite (Checklist)

- [ ] **Heartbeat grava a última ferramenta na execução, já mascarada**
  Quando um heartbeat traz um lote com eventos `tool` novos, a execução ativa ganha `lastAction` com `name`, `detail`, `subagent` e `at` do último deles. O `detail` sai do evento depois do `maskEvent`: um comando como `TOKEN=abc12345678 pnpm ...` ou um token do GitHub aparece como `***` no documento `run/<id>` e na resposta de `GET /boards/<id>/cards`, nunca com o valor. Lote só com `text`, lote repetido (todos os `seq` já gravados) e heartbeat sem `session` não mudam o `lastAction` anterior. Não existe `error.code` novo.

- [ ] **Nenhuma escrita e nenhuma leitura a mais**
  O `lastAction` entra no `update` da execução que o heartbeat já fazia, sem `bumpBoardInTransaction`, então a revisão do board não sobe. Com a revisão igual, `GET /boards/[id]/cards` responde `meta.mode: "unchanged"` sem ler a coleção de cards, e a `meta.liveActivity` vem da lista de execuções ativas que o `tick` já lê. Com zero execuções ativas a resposta é `[]` sem consulta extra.

- [ ] **`meta.liveActivity` nos três modos**
  A lista de cards devolve `meta.liveActivity` em `full`, `changes` e `unchanged`, uma entrada por execução de card em `running` que tenha `lastAction`. Execução na fila, de descoberta, de auditoria ou sem ação não entra. Se o `tick` falha, o campo vem `null` e a resposta continua 200. Resposta de uma API antiga, sem o campo, é aceita pelo app.

- [ ] **A linha aparece no card rodando, no Quadro e na Lista**
  Um card cuja execução ativa tem ação mostra ferramenta, trecho e tempo desde a ação ("agora", "há N min", "há N h", com "agora" abaixo de 1 min e horário futuro). No Quadro a linha ocupa uma linha só, com reticências; na Lista ela ocupa a largura da linha do card. O texto inteiro fica no `title`. Card em Tarefas, na fila ou sem ação não mostra nada.

- [ ] **A linha muda sozinha e o tempo anda sem recarregar**
  Quando o agente faz outra ação, a linha troca no poll seguinte (heartbeat de 30 s mais poll de 15 s em produção), sem recarregar a página. Entre dois polls o relógio da linha atualiza o texto relativo a cada 30 s, e só os cards que mostram linha têm esse relógio. Quando só um card muda de ação, só ele re-renderiza.

- [ ] **A linha some quando a execução acaba**
  Ao concluir, falhar, vencer o prazo ou ser parada, a execução sai das vivas e o card perde a linha no próximo poll. O `lastAction` volta a `null` no documento da execução fechada (por `finishOnCard` e por `stopOnCard`) e a execução seguinte da cadeia nasce sem ação. A linha também não aparece se o resumo é de uma execução diferente da `activeRunId` do card.

- [ ] **Ação de subagente marcada**
  Quando o evento veio de subagente, a linha começa com "subagente ·", o mesmo texto do registro da sessão. Ação do agente principal não leva a marca, e trocar de uma para outra remove ou coloca o prefixo no poll seguinte.

- [ ] **Nome acessível e texto de ferramenta como dado**
  O leitor de tela lê "Última ação:" (em `sr-only`) seguido da ferramenta, do trecho e do tempo dentro de um `<time dateTime>`. Nome de ferramenta e trecho são dado do agente, com `translate="no"`, e não passam pelo dicionário. A linha não é interativa e fica fora do link do título.

- [ ] **Sem quebrar o card no celular, em claro e escuro**
  Em 390 px a linha não aumenta a largura do card nem da página (sem rolagem horizontal), o menu e o botão Parar ficam no lugar e o tempo continua visível, com reticências no trecho. O contraste do tempo e do trecho passa de 4,5:1 nos dois temas.

- [ ] **Poll sem mudança não re-renderiza cards**
  Um poll `unchanged` com as mesmas ações mantém o mesmo array e os mesmos objetos de card, e nenhum card re-renderiza. Card sem execução não monta relógio nem timer.

- [ ] **Falha do `tick` mantém a última linha**
  Se a resposta traz `meta.liveActivity: null` ou sem o campo, o app mantém as linhas do cache e o tempo continua contando. A exceção conhecida: um card que veio como objeto novo da API naquele poll (modo `changes` ou `full`) perde a linha até o próximo poll que leia as execuções.

- [ ] **Execução na nuvem e execução sem ação**
  Execução na nuvem não manda sessão e não mostra linha. Execução local recém-pega, antes da primeira ferramenta, também não mostra linha e o card fica como antes. `lastAction` gravado em execução de descoberta ou de auditoria nunca aparece.

- [ ] **Autorização igual à da lista de cards**
  A `meta.liveActivity` sai da rota que já exige `requireBoardApi("view")`. Quem não tem papel no board continua recebendo 404, e ninguém passa a ver algo que antes não via, porque o mesmo papel já lê a sessão inteira da execução.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed` e `pnpm dev`, ou `pnpm stack:up`. Entre pelo botão "Entrar com GitHub" do emulador (conta de QA qualquer, por exemplo `qa-card-live-activity@example.com`) e importe `agent-board-demo/sample-app`. Sem runner real, produza a linha gravando `lastAction` na execução ativa pelo emulador.

1. No board, clique em "Sincronizar backlog". Esperado: cards em Tarefas.
2. Dispare a etapa Análise de dois cards (menu do card, "Mover para Análise", "Disparar Análise"). Esperado: os dois ficam em Análise com o selo "Rodando" e sem linha de ação.
3. Grave `lastAction` na execução de cada um (`name`, `detail`, `subagent`, `at`). Esperado: em até um poll cada card mostra a própria linha, por exemplo `Bash pnpm --filter api test … há 2 min`.
4. Grave um `detail` muito longo. Esperado: uma linha só, com reticências, tempo à direita, texto completo no `title`.
5. Marque `subagent: true` num dos cards. Esperado: a linha começa com "subagente ·".
6. Troque o `name` e o `detail` de um card. Esperado: só a linha dele muda, sem recarregar.
7. Espere um minuto sem mexer. Esperado: "agora" vira "há 1 min", e "há 2 min" vira "há 3 min".
8. Alterne para a visão Lista. Esperado: a linha aparece abaixo do título, na largura da linha do card.
9. Troque o tema (claro e escuro) e o viewport para 390 px, nas duas visões. Esperado: sem rolagem horizontal, tempo visível, contraste legível.
10. Com um leitor de tela ou a árvore de acessibilidade, confira "Última ação:" antes do texto da ação.
11. Abra o console. Esperado: nenhum aviso de hidratação no `<time>`.
12. Clique em "Parar" num dos cards e confirme "Parar execução". Esperado: a linha dele some no próximo poll, o outro card mantém a linha, e o `lastAction` da execução parada está `null`.
13. Para o segredo mascarado, mande um heartbeat de runner com o `detail` `TOKEN=abc12345678 pnpm test` (suíte `runSession.emulator.test.ts` cobre o mesmo caminho). Esperado: `***` no documento e no card.
