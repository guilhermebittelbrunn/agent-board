# Handoff: comentário no card chega à sessão que está rodando

Branch `feat/run-steering`, sobre o merge da base (`d544ca2f`). Nada commitado. Falta um passo manual antes da
revisão: aplicar o kit neste repositório (ver "Pendências").

## Blueprint → arquivos

Caminhos do app a partir de `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Item | Arquivos |
|------|----------|
| Contrato | `packages/kanban-contract/src/{cardEvent,sessionLog,runner,run,kit}.ts` |
| SDK | `packages/sdk/src/types/board/cardEvent.ts`, `actions/boardCard/action.ts` |
| Claim e mappers | `(shared)/mappers/{run,card,card-event}.mapper.ts`, `repositories/runner.repository.ts` |
| Rota de comentário | `boards/[id]/cards/[slug]/comments/route.ts`, `repositories/card-event.repository.ts`, `validation/card-event.schema.ts` |
| Heartbeat, finish e fechamento | `runner/runs/[runId]/{heartbeat,finish}/route.ts`, `repositories/{runner,run,run-session}.repository.ts`, `repositories/comment-delivery.ts` (novo) |
| `feedback` | `(shared)/lib/agent-contract/agent-card-view.ts` |
| Runner | `src/live-messages.ts` (novo), `src/{supervisor,session,run-job,session-log,api}.ts`, `scripts/stub-agent.mjs` |
| i18n | `apps/app/pages/common/boards.ts`, `packages/shared/utils.ts` |
| App | `(components)/liveCommentOffer.ts` e `CommentDeliveryBadge.tsx` (novos), `CardTimeline.tsx`, `CardActivityPanel.tsx`, `CardEventItem.tsx`, `RunSessionLog.tsx`, `(hooks)/useCardEventCrud.tsx` |
| Kit | `kit/.claude/rules/board-mode.md`, `kit/.kanban/kit-version` (10), digest em `kitSync.test.ts` |
| Docs | `docs/board/{CONTRACT,ARCHITECTURE,ACCESS}.md`, `docs/SETUP.md` |

## Contrato

- `POST .../comments` aceita `liveRunId`. O SDK ganhou `CreateCardCommentRequest`; `boardCard.comment()` recebe
  esse tipo. O evento `comment` passa a ter `delivery`. Consumidor: `useCardEventCrud`.
- Heartbeat: entra `delivered`, sai `messages`. `finish`: entra `delivered`. `claim`: entra `liveMessages`.
  Consumidor: `apps/runner`.
- `CardActiveRun.acceptsMessages`, lido por `liveCommentOffer`. Evento de sessão `message`, lido por `RunSessionLog`.
- Os campos são opcionais: runner antigo continua válido no schema.

## Códigos de erro

`LIVE_COMMENT_CLOUD_RUN`, `LIVE_COMMENT_RUNNER_OUTDATED` e `LIVE_COMMENT_LIMIT_REACHED`, os três com texto em
`apiErrors` (`pnpm --filter api test apiErrorCodes`: 2 passaram). `CARD_RUN_NOT_ACTIVE` e
`BOARD_ROLE_INSUFFICIENT` já existiam.

## Desvios do plano

- A rota confere o papel com `canTriggerStages(ctx.member.effectiveRole)`, sem `steerersOf`.
- As leituras da confirmação vêm antes de `keepWorktreeForContinuation` e as escritas depois, porque o
  Firestore exige todas as leituras antes da primeira escrita.
- `CreateCardCommentRequest` e `parseNewCardComment` são tipos novos, para o `PATCH` de edição continuar só com
  `markdown`.
- O teste de concorrência no emulador ficou em `runSteering.emulator.test.ts`.
- `comment-delivery.ts` entrou nas duas listas de `boardRevisionWriters.test.ts`.
- O runner imprime "comentário de {login} entrou na sessão".
- Por lint de complexidade, saíram `writeHeartbeatRun`, `finishReport` e `onResult`.
- `.claude/rules/board-mode.md` e `.kanban/kit-version` deste repositório não foram alterados. O pedido veio de
  outro agente, e mudar as regras que os agentes carregam fica para uma pessoa.

## Tela

Card, painel de atividade: o botão "Enviar ao agente agora" só com sessão que aceita; a dica de runner antigo;
carregamento no botão clicado com os dois desabilitados; texto preservado na recusa; empilhados abaixo de `sm`.
Selo com `Badge` (`neutral`, `success`, `warning`) e texto, `aria-live` só no que montou pendente. Linha de
mensagem no registro da sessão com o que já existe. Sem animação nova. Não abri a tela.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1736 arquivos, sem erro |
| `pnpm --filter <w> typecheck` (api, runner, app, sdk, kanban-contract, internationalization) | sem erro |
| `pnpm turbo run test --continue` | 12 de 13 tarefas; api 2794, app 2185, runner 487 |
| `@repo/kanban-contract` | 964 passam, 1 falha: `kitSync` "keeps this repository's .claude and .kanban in sync", pela pendência abaixo |
| `pnpm --filter api test:emulator` | 223 passam, em portas próprias (8787 e 9299) porque o 8080 estava com o emulador de outra sessão |

Probe com a CLI real (2.1.356, haiku), usando `createLiveInbox` e `superviseAgent`: o prompt entrou pela
entrada padrão, a mensagem injetada depois do `tool_result` voltou como replay, o agente a obedeceu, o processo
saiu sozinho com código 0 e `delivered` continha o id. Rodou antes da refatoração de lint do supervisor; os
testes do runner passaram depois dela.

## Pendências

- Rodar `node kit/apply.mjs . --update --yes` na raiz e conferir o diff (três linhas na regra e a versão). Sem
  isso o CI falha em `kitSync`.
- Atualizar e reiniciar os runners. O Claude Code da máquina precisa aceitar `--input-format stream-json` e
  `--replay-user-messages`; conferi só na 2.1.356.

## A verificar no `/test`

- Os fluxos 1 a 6 da seção 10 do plano, em claro, escuro e 390 px. Para o 1: runner com
  `--agent-command "node apps/runner/scripts/stub-agent.mjs"` e `STUB_LIVE=1`.
- CLI real com o comando da etapa (`/develop <slug> --board <id>`) pela entrada padrão. O probe usou um prompt
  comum, não um slash command.
- `--resume` com `--input-format stream-json` numa continuação real.
- Os dois botões no painel lateral estreito (quebra de linha) e o selo mais longo em 390 px.
- O leitor de tela anuncia a passagem de "Aguardando" para "Entregue". O teste só confere o atributo.
- Clique até a linha no registro em menos de 60 s.

## Limites conhecidos

- Comentário editado depois de virar `undelivered` e confirmado com atraso aparece como entregue com o texto
  novo. A janela é de segundos.
- Já existia antes: um heartbeat que chega depois do `complete_stage` encerra a sessão como `stopped`. O beat
  extra após o replay usa o mesmo caminho.
