# Handoff — discard-pr-copy

## O que foi feito

Com `isDiscarding(card)`, três textos da PR de um card em descarte dizem Descartados em vez de Concluído:

- próximo passo (`nextStepOf.ts`, helper `pullRequestOpenMessage`): `cardDetail.nextStep.pullRequestOpenDiscard`;
- nota do painel (`CardPullRequest.tsx`, `OpenPullRequestState`): `cardDetail.pullRequest.mergeNoteDiscard`;
- confirmação do merge (`CardPullRequest.tsx`, `PullRequestActions`): `cardDetail.pullRequest.mergeConfirm.descriptionDiscard`.

O selo "PR aberta" (`CardTurnBadge`) não mudou. Sem mudança em API, SDK ou contrato.

## Testes

Cinco casos novos, nos arquivos de hoje (`cardNextStep.test.tsx`, `cardPullRequest.test.tsx`), com fixture local `discarding`: próximo passo em descarte e com `pending: false`; nota em descarte e com `pending: false`; confirmação em descarte.

## Instrumentos

- `pnpm check`: sem erros. O `noExcessiveCognitiveComplexity` do `nextStepOf` pediu a extração do helper; o `noShadow` pediu renomear o parâmetro da fixture.
- `pnpm --filter app typecheck`: sem erros.
- `vitest run` nos dois arquivos: 77 passam.

## A verificar no /test

- Texto do próximo passo em descarte no detalhe, com PR aberta ainda não pronta.
- Nota do painel em descarte, sem quebrar o layout no mobile, em tema claro e escuro.
- Confirmação do merge em descarte, com método, head e base preenchidos.
- Card comum e card reaberto continuam com Concluído; selo "PR aberta" igual.

Nenhuma validação visual foi feita nesta etapa.
