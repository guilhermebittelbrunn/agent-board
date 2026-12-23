# Revisão: comentário no card chega à sessão que está rodando

Diff revisado: `git diff origin/main...HEAD` até `e65aa948` (75 arquivos), só por leitura. Nenhum achado bloqueia:
a feature segue para o `/test`.

## Branch

`feat/run-steering`, nomeada pelo board e reutilizada. Não é protegida e o nome passa no regex do padrão
(`feat/<título>`, sem projeto, porque o diff cobre vários apps).

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 Atenção | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:139` | Uma execução que para no limite de uso recomeça sozinha numa sessão nova, com o gatilho `usage_limit`. Ele não estava entre os que continuam a execução anterior. O comentário já entregue ficava fora da janela e a sessão nova nunca o via; o pedido de quem disparou também sumia | Corrigido |
| 🟡 Atenção | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:246` | "Execução anterior" era a última da lista, mesmo que ela nunca tivesse aberto sessão. Etapa parada com mensagem à espera, novo disparo parado ainda na fila, terceiro disparo: o comentário marcado "vai na próxima execução" se perdia. O mesmo valia para instalação que falha, sandbox indisponível e runner desatualizado | Corrigido |
| 🟢 Nit | `apps/api/(shared)/repositories/runner.repository.ts:207` | `writeHeartbeatRun` entrou entre `RunnerRepository` e o comentário da classe, que passou a descrever a função errada | Corrigido |
| 🟢 Nit | `docs/board/CONTRACT.md:119,279` | O texto dizia que o não entregue vai para a próxima execução "da etapa". Vai para a próxima do card, de qualquer etapa | Corrigido |
| 🟢 Nit | `packages/internationalization/translations/packages/shared/utils.ts:175` | O texto de `LIVE_COMMENT_LIMIT_REACHED` repete o número 5 de `RUN_PENDING_MESSAGES_MAX`. Se o teto mudar, a frase fica errada sem nenhum teste acusar | Aberto, sem efeito hoje |

O primeiro caso já perdia o pedido de quem disparou antes desta branch. A perda do comentário entregue é nova.

## O que foi conferido por leitura

**Entrada da sessão.** Ela fecha no primeiro `result`, com ou sem erro. A resposta de heartbeat que chega depois
encontra a caixa fechada e não escreve nada. Limite com mensagem na fila mata o processo por `stop()`, com
`SIGKILL` depois da carência. `child.stdin` tem ouvinte de erro, então um EPIPE não derruba o runner. O teto de
turnos soma os segmentos.

**Confirmação.** O id só sai da memória do runner depois de uma resposta 2xx e vai de novo no heartbeat seguinte
ou no `finish`. A API ignora id que não está em `run.pendingMessages`, e por isso um reenvio não duplica nada. Se o
`finish` também falhar, o comentário fica como não entregue e volta na próxima execução: repete, não se perde.

**Transações.** Em `recordTurns`, `finishRun`, `finishOnCard`, `stopOnCard` e `appendLiveComment`, todas as leituras
vêm antes da primeira escrita. O envio e o fechamento leem e escrevem o mesmo `run`, e o Firestore serializa os
dois. Prazo, runner perdido, falta de runner e `complete_stage` passam por `finishOnCard`. Os outros três
fechamentos são de descoberta, auditoria e preparo, que não têm comentário. Um evento apagado é só marcado
(`deletedAt`), então o fechamento nunca atualiza um documento que não existe.

**UI.** Rótulo, foco, `aria-describedby`, envio em curso e texto preservado na recusa conferem com as diretrizes de
interface. O diff não tem animação nova.

## Segurança

- A API confere `canTriggerStages(ctx.member.effectiveRole)` a cada envio. É o mesmo predicado de `steerersOf`, e o
  guard já garante membro ativo. O `viewer` recebe 403 e nada é gravado.
- `run.cardId` é comparado com o card da rota, então não dá para enviar à execução de outro card ou board.
- O heartbeat só devolve mensagens da execução que o runner pegou (`run.runnerId`), e só ele confirma.
- O comentário vai como JSON numa linha, depois de um texto fixo, com `<` e `@` escapados. Ele não vira comando nem
  anexa arquivo. Execução na nuvem é recusada antes de qualquer escrita.
- Tamanho: até 5 mensagens de 20 mil caracteres à espera por execução. O registro da sessão corta em 500 caracteres
  e mascara segredos no runner e na API.

## Correções aplicadas

- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts`: `usage_limit` entra em `CONTINUES_PREVIOUS`, e
  `openedSession` descarta a execução que não abriu sessão na hora de escolher a anterior. Numa execução local,
  abrir sessão exige `claimedAt` e, se o runner já encerrou, um `sessionId`. Nas demais, vale `startedAt`.
- `apps/api/__tests__/agentCardFeedback.test.ts`: três campos novos no objeto de apoio, exigidos pelo tipo. Nenhum
  caso mudou.
- `apps/api/(shared)/repositories/runner.repository.ts`: o comentário voltou para cima da classe.
- `docs/board/CONTRACT.md`: descrição de `feedback` e do envio ao vivo.

## Raio de impacto

- `kanban-contract` e `sdk` só ganharam campos opcionais ou com padrão. O schema aceita runner antigo com API nova:
  sem `liveMessages`, `acceptsMessages` fica `false` e o envio é recusado. No sentido contrário, a API antiga
  descarta os campos que não conhece e nunca oferece mensagem.
- O prompt passou para a entrada padrão em todos os tipos de trabalho (card, descoberta, auditoria e preparo). Uma
  CLI que não aceite `--input-format stream-json` ou `--replay-user-messages` quebra todos eles.
- `feedback.comments` agora traz também o comentário comum escrito durante a execução anterior. Isso muda o
  `get_card` de toda etapa e estava previsto no plano.
- A espera do limite de uso passa a herdar o pedido e a janela de comentários da execução que parou.

## Verificar no `/test`

1. **CLI real, de ponta a ponta (maior risco).** Uma etapa curta com `/<comando> <slug> --board <id>` pela entrada e
   uma mensagem no meio. O comando expande, a mensagem entra uma vez, o relatório a cita e o processo sai sozinho
   com código 0, sem esperar o prazo da etapa.
2. **`complete_stage` com e sem erro na CLI real.** O runner depende de `is_error: true` no `tool_result` de uma
   ferramenta MCP que falhou. Enviar uma mensagem depois de um `complete_stage` recusado, que ainda deve entrar, e
   outra depois de um aceito, que deve ficar como não entregue.
3. **Continuação real.** Forçar o limite de turnos com mensagem à espera, clicar em Continuar e conferir que
   `--resume` funciona pela entrada, que o agente chama `get_card` e que o comentário está em `feedback.comments`.
4. **Janela corrigida nesta revisão.** Parar uma etapa com mensagem à espera, disparar com o runner desligado, parar
   de novo, ligar o runner e disparar: o comentário aparece no `get_card`. Repetir com uma sessão que termina no
   limite de uso depois da entrega: a execução seguinte recebe o comentário e o pedido original.
5. **Menos de um minuto do clique até a linha no registro**, com `STUB_LIVE=1`, cronometrado.
6. **Heartbeat com falha.** Derrubar a API entre o replay e a confirmação e subir de novo: o selo vira "Entregue" e o
   registro tem uma linha só.
7. **`viewer` e execução na nuvem pela API**, com `liveRunId`: 403 `BOARD_ROLE_INSUFFICIENT` e 409
   `LIVE_COMMENT_CLOUD_RUN`, sem evento novo na linha do tempo.
8. **Tela em claro, escuro e 390 px.** Quebra dos dois botões no painel estreito, selo "Não entregue: vai na próxima
   execução" sem corte e leitor de tela na passagem de "Aguardando" para "Entregue".

## Lacunas de teste

- Aberta, criada por esta revisão: `feedbackOf` com `usage_limit` (pedido e comentário entregue) e com uma execução
  intermediária sem sessão, nos dois casos (parada na fila e falha antes de abrir).
- Aberta: heartbeat em curso que responde com mensagem depois do `result`. O módulo da caixa tem o caso isolado; o
  supervisor não.
- Aberta: `runnerClaimSchema` com `liveMessages: true` e o evento `message` em `runSessionEventSchema` não têm teste
  no contrato.
- Aberta: limite de uso com mensagem na fila. O teste existente cobre só o limite de turnos.
- Fechada pelo `/develop`: `delivered` inválido não recusa o heartbeat (`runnerRoutes.test.ts`) e corrida entre envio e fechamento, contra o emulador (`runSteering.emulator.test.ts`).

## Decisões tomadas

| Decisão | Regra | Produto |
|---------|-------|---------|
| A espera do limite de uso herda pedido e comentários da execução que parou, como `retry` e `answer` | `policy` (defeito no caminho se corrige) | não |
| Execução que não abriu sessão não conta como a anterior no `feedback` | `spec` (o não entregue chega na próxima execução) | não |
| O número 5 continua escrito no texto do limite | `least_impact` | não |

Nenhuma decisão em aberto.

## Limites aceitos

- Uma sessão que já recebeu a mensagem e chama `get_card` de novo vê o mesmo comentário em `feedback.comments`, com o
  mesmo `eventId`.
- Comentário não entregue, editado antes de uma confirmação atrasada, aparece como entregue com o texto novo. A
  edição não passa pela transação do heartbeat, e a janela é de segundos.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1736 arquivos, sem erro |
| `turbo run typecheck` em api, app, runner, sdk, kanban-contract e internationalization | 6 de 6, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passaram |

A suíte não rodou depois das correções. `agentCardFeedback.test.ts` precisa passar no `/test`.

## Plano de commits

1. `fix(api): keep card feedback across usage limit waits and runs that never opened`
   - `apps/api/(shared)/lib/agent-contract/agent-card-view.ts`
   - `apps/api/__tests__/agentCardFeedback.test.ts`
2. `docs(api): put the runner repository comment back on its class`
   - `apps/api/(shared)/repositories/runner.repository.ts`
3. `docs(board): describe which runs count for card feedback`
   - `docs/board/CONTRACT.md`
4. `docs(features): run-steering`
   - `docs/features/run-steering/review/review.md`
   - `docs/features/run-steering/STATE.md`

## Commits realizados

- `40cb29a9` fix(api): keep card feedback across usage limit waits and runs that never opened
- `c6481a11` docs(api): put the runner repository comment back on its class
- `42c831b8` docs(board): describe which runs count for card feedback

Este arquivo e o `STATE.md` vão em seguida, em `docs(features): run-steering`. O push para `origin/feat/run-steering`
sai logo depois desse commit.
