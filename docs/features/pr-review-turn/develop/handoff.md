# Handoff: revisão da PR aparece no card e muda de quem é a vez

Plano: [`analyze/plan.md`](../analyze/plan.md). Branch `feat/pr-review-turn`.

## Blueprint e arquivos

Na tabela, `boards/(components)/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/`.

| Item | Arquivos |
|------|----------|
| 10.1 contrato | `packages/kanban-contract/src/pullRequest.ts` (`reviewId`, `authorId`, `byBot`, review atrasada, dispensa por id), `src/run.ts` (`hasRequestedChanges`, `reviewsSummary` obrigatório em `CardTurnInput`); testes em `__tests__/{pullRequest,run,cardFilter}.test.ts` |
| 10.2 SDK | `packages/sdk/src/types/notification/notification.ts` (`pr_reviewed`, ligado por padrão, fora do push) |
| 10.3 webhook | `apps/api/(shared)/validation/github-webhook.schema.ts`, `(shared)/lib/pull-request/pull-request-webhook.ts`, `pull-request-reviews.ts` (novo), `pull-request-events.ts` |
| 10.3 evento único | `apps/api/(shared)/repositories/card-event.repository.ts` (`appendAgentEvent` com `eventId`), `__tests__/fakeCardEventRepository.ts`, `__tests__/cardEventOnce.emulator.test.ts` (novo) |
| 10.3 aviso | `apps/api/(shared)/lib/board-notifications.ts` (`notifyPullRequestReviewed`, `exceptGithubUser`) |
| 10.3 mapper | `apps/api/(shared)/mappers/card.mapper.ts` |
| 10.3 script | `apps/api/scripts/github-webhook.mjs`, `scripts/githubWebhookPayload.mjs` (`review-dismissed`, `--review-id`, `--bot`) |
| 10.4 selo | `boards/(components)/PullRequestReviewBadge.tsx` (novo), `BoardCardItem.tsx`, `BoardListView.tsx` |
| 10.4 próximo passo | `boards/(components)/cardTurnStatus.ts` |
| 10.4 confirmação do merge | `boards/(components)/CardPullRequest.tsx` |
| 10.4 aviso no app | `apps/app/shared/lib/notifications.ts`, `account/(components)/AccountNotificationsForm.tsx` |
| 10.5 i18n | `translations/apps/app/pages/common/{boards,account}.ts`, `shared/notifications.ts` |
| 10.6 docs | `docs/board/ARCHITECTURE.md`, `docs/SETUP.md` |

## Contrato

- `PullRequestReview` ganha `reviewId?`, que sai no DTO dentro de `reviews`.
- `PullRequestEvent` de review passa a exigir `reviewId`; o de `review_submitted`, também `authorId` e `byBot`.
- `CardTurnInput.pullRequest` exige `reviewsSummary`. Quem monta a entrada no app usa `CardDTO`, que já traz o
  campo (`pnpm --filter app typecheck` passa).
- Tipo de aviso `pr_reviewed`: consumido por `board-notifications`, `shared/lib/notifications.ts`, o formulário de
  conta e os dicionários.
- Nenhuma rota e nenhum `error.code` novos, então `apiErrors` não mudou.

## Desvios do plano

- `isStaleReview` só barra por horário quando o que está guardado é uma decisão, ou quando o que chega é um
  comentário. Como o plano escreveu, uma aprovação real entregue depois de um comentário mais novo da mesma pessoa
  seria descartada, e o selo ficaria sem a aprovação. Teste: "takes a decision that arrives after a newer comment".
- `appendBoardUpdate` só passa o terceiro argumento a `appendAgentEvent` quando há `eventId`; os outros chamadores
  continuam com dois.
- `docs/SETUP.md` também ganhou os três eventos `preview-*`, que o script já aceitava e a lista não citava.
- `hallmark`: li o escopo App screens e Component scope em `references/flow.md`, sem invocar a skill nem gerar
  preview ou stamp.

## Tela (decisões das skills de design)

- Selo no quadro e na Lista: `Badge` existente, tons `success` e `warning`, ícone de PR e texto, sem animação. Não
  é interativo, então não tem hover nem foco. Estados: aprovada, mudanças pedidas, e nada para comentada ou sem
  review.
- Confirmação do merge: bloco de texto antes das pendências de infraestrutura; o botão não muda.

## Validação

| Gate | Resultado |
|------|-----------|
| `pnpm check` | sem erros em 1731 arquivos |
| `pnpm turbo run lint typecheck test` | 27 de 27 tasks; contrato 977, API 2774, app 2193 testes |
| `pnpm turbo run test:emulator` (JDK 21) | 222 testes em 24 arquivos, com `cardEventOnce` |
| `pnpm --filter api test apiErrorCodes` | 2 testes |

Comportamento coberto por teste:

- Vez da pessoa com mudanças pedidas, com checks pendentes e vermelhos, rascunho e conflito; vez do runner com
  execução na fila; PR fechada ignorada (`run.test.ts`, `cardFilter.test.ts`).
- Pergunta, falha, aprovação de etapa e etapa parada vêm antes do texto da review, e o texto da review vence o dos
  checks escalados (`cardNextStep.test.tsx`).
- Evento e aviso com id derivado da review, gravados antes do `onPrComment`; bot não avisa; comentário, dispensa e
  PR fechada não gravam (`pullRequestWebhook.test.ts`).
- Autor excluído por `githubId`, por login sem id, e ninguém excluído quando ele não é membro
  (`boardNotifications.test.ts`).
- Duas chamadas simultâneas com o mesmo `eventId` deixam um documento (`cardEventOnce.emulator.test.ts`).

Não houve smoke: nada foi aberto no navegador e nenhum servidor ficou de pé.

## A verificar no `/test`

Os roteiros F1 a F8 da seção 8 do plano, com o app de pé. Em especial:

1. F1 a F3: `checks-success`, `review-changes`, `review-approved` e `review-dismissed` pelo
   `pnpm --filter api github-webhook`, olhando selo, borda do card, filtro "Sua vez" e próximo passo.
2. F4: confirmação do merge com uma e duas pessoas pedindo mudanças.
3. F5: mesmo `--delivery` duas vezes e mesmo `--review-id` com entregas diferentes, em paralelo; contar os
   documentos `cardEvent` e `notification`.
4. F6: aviso nos outros membros, link para o card, `--bot` calado, interruptor desligado, nenhum `[push] sent`.
5. F7 e F8: prioridade com `seed:timeline`; card com review sem `reviewId`.
6. Quadro e Lista em claro e escuro, 390 px e desktop, com o card cheio: se a linha da PR estoura, altura e
   contraste dos selos.

## Lacunas de teste conhecidas

- A concorrência entre duas entregas está provada no repositório, não na rota do webhook inteira.
- O formato real do payload do GitHub (`review.id`, `submitted_at`, `user.id`, `user.type`) não foi conferido, nem
  na documentação nem numa entrega real.

## Pendências

- Infra: o evento `Pull request review` precisa estar assinado no GitHub App (já em `docs/PRE-PRODUCTION.md` e na
  T4 do backlog).
- Publicação: API antes do app, ou juntas.
