# Revisão: discard-pr-copy

Revisão em modo board, dentro de um ciclo. Escopo: `git diff origin/main...HEAD` (código de `apps/app`, três chaves
em `packages/internationalization`, testes em `apps/app/__tests__`, a spec e os artefatos da feature).

## Branch

- `feat/discard-pr-copy`, definida pelo board e reutilizada. A base `origin/main` já estava mesclada.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/discard-pr-copy`). Forma sem `project`,
  aceita porque o diff cruza `apps/app` e `packages/internationalization`.
- Não renomeei nem criei branch: no modo board quem nomeia é o board.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| ✅ | `packages/kanban-contract/src/cardDiscard.ts:55-57` | A spec pede `card.discard?.pending`; o código usa `isDiscarding(card)`, que é exatamente `card.discard?.pending === true`. Com `discard: null` (card comum ou reaberto pelo "Reabrir") devolve `false` e os três textos voltam aos de hoje. | Nenhuma |
| ✅ | `nextStepOf.ts:27-33`, `:125-129` | O próximo passo troca para `pullRequestOpenDiscard` só no caso `pull_request_open`. Esse status sai de `waitsOnPullRequest` (`cardTurnStatus.ts:101-108`), que exige `lane === "stage"`, e o card em descarte continua na etapa do `discard.via` com `lane: "stage"`, então o texto novo é alcançável. | Nenhuma |
| ✅ | `CardPullRequest.tsx:417-426`, `:548-550` | Nota do painel e descrição da confirmação escolhem a chave por `isDiscarding(card)`; os parâmetros `{method}`, `{head}`, `{base}` continuam os mesmos nas duas versões. | Nenhuma |
| ✅ | `boards.ts:1097`, `:1157`, `:1185` | Três chaves novas com sufixo `Discard`, ao lado das originais, com o texto exato da spec. Nenhuma string solta em JSX. Fora delas, nenhum outro texto do arquivo promete Concluído na PR aberta (`rg "Concluído"`). | Nenhuma |
| ✅ | `apps/app/__tests__/cardNextStep.test.tsx:506-522`, `apps/app/__tests__/cardPullRequest.test.tsx:187-207`, `:556-571` | Cinco casos novos cobrem os três textos em descarte e o `pending: false`. O card comum e o reaberto (`discard: null`, padrão de `runCardFixtures.ts:74`) já estão cobertos pelos testes existentes que conferem Concluído (`cardPullRequest.test.tsx:184`, `:541`; `cardNextStep.test.tsx:498-504`). | Nenhuma |
| 🟢 | `cardNextStep.test.tsx:82`, `cardPullRequest.test.tsx:125` | A fixture `discarding` está duplicada nos dois arquivos, com o parâmetro chamado `pending` num e `isPending` no outro. Daria para mover para `runCardFixtures.ts`. | Mantido: fora do mínimo da tarefa |
| 🟢 | `nextStepOf.ts:27-33` | `pullRequestOpenMessage` é função de uma linha usada uma vez, o que o `apps/app/CLAUDE.md` desaconselha. A extração foi exigida pelo `noExcessiveCognitiveComplexity` do Biome em `nextStepOf`. | Mantido |
| 🟢 | `specs/features/discard-pr-copy.md:74` | A tabela "Impacto por camada" ainda diz que `CardTurnBadge` muda. O selo continua "PR aberta" (decisão D1 do plano); o texto com Concluído era `cardDetail.nextStep.pullRequestOpen`. A seção "O que já existe" da spec já registra isso (`:40-42`). | Deixado para o `/spec --sync`, que fecha a spec |

Sem achado 🔴 ou 🟡. Nada exige reimplementar.

### Corte da spec

O corte foi entregue com um desvio já registrado no `STATE.md` e no plano: o primeiro texto da spec, chamado de
"selo", é o próximo passo do detalhe do card (`nextStepOf`), e o selo `CardTurnBadge` não muda. A frase usada é a da
spec.

### Superfícies extras

- Segurança: sem superfície. O diff só escolhe texto a partir de um campo que o `CardDTO` já trazia.
- UI: só troca de copy dentro do mesmo `<p>` e do mesmo `AlertDialogDescription`, sem classe, foco, `aria-*` nem
  animação nova. `web-design-guidelines` e `review-animations` não se aplicam.

## Correções aplicadas

Nenhuma no código.

## Raio de impacto

- `isDiscarding` (`@repo/kanban-contract`) não mudou; o diff só passa a importá-lo em `nextStepOf.ts` e em
  `CardPullRequest.tsx`.
- As chaves originais (`pullRequestOpen`, `mergeNote`, `mergeConfirm.description`) não mudaram. As novas só são
  lidas por esses dois arquivos.
- `CardPullRequest` só é montado em `CardDetailClient.tsx:477`. `nextStepOf` só alimenta o "O que acontece agora" do
  detalhe do card.
- Sem mudança em API, SDK, contrato, `apiErrors`, regra do Firestore ou variável de ambiente. `apps/e2e` não confere
  esses textos.

## Verificar no `/test`

1. Próximo passo em descarte. Repro: board com `discard.via`, card descartado na etapa que abre a PR de registro,
   PR aberta e ainda sem checks verdes. O "O que acontece agora" do detalhe tem de dizer "A PR registra o descarte e
   espera os checks e o merge. O card vai para Descartados depois do merge."
2. Nota do painel em descarte. Mesmo card: a nota abaixo do painel da PR termina em "o card vai para Descartados".
   Conferir quebra de linha no mobile, em tema claro e escuro.
3. Confirmação do merge em descarte. Mesmo card, com a PR pronta: "Fazer merge" abre o diálogo com método, head e base
   preenchidos e o destino Descartados.
4. Card comum na mesma etapa e card reaberto pelo "Reabrir": os três textos continuam dizendo Concluído e o selo
   continua "PR aberta".
5. Card em descarte com a PR pronta para merge: o próximo passo passa a ser `nextStep.merge` ("Sua vez: a pull request
   está pronta..."), que não fala de destino. Confirmar que nada promete Concluído nesse estado.

## Lacunas de teste

- Confirmação do merge com `pending: false`: aberta, de baixo risco. A lógica é a mesma `isDiscarding` já testada nos
  outros dois textos com `pending: false`.
- As quatro verificações que o handoff listava para o `/test` continuam abertas e estão nos itens 1 a 4 acima. Elas
  dependem do produto rodando; nenhuma foi fechada aqui.

## Decisões em aberto

Nenhuma. Decisões tomadas no ciclo:

- Não mover a fixture `discarding` para `runCardFixtures.ts` (regra: menor impacto).
- Deixar a correção da tabela "Impacto por camada" da spec para o `/spec --sync` (regra: padrão do repo).

## Gates

- `pnpm --filter app typecheck`: sem erros.
- `pnpm check`: 1497 arquivos, sem erros nem correções.
- `pnpm --filter api test apiErrorCodes`: não rodado. As chaves novas ficam em `cardDetail`, fora de `apiErrors`, e o
  diff não cria `error.code`.
- Testes: não rodados aqui (são do `/test`). O handoff reporta 77 passando nos dois arquivos.

## Plano de commits

O código já foi commitado pelo `/develop`:

- `12833e5f` feat(app): tell the discard destination on the pull request of a discarding card
- `337446f0` feat(internationalization): add the discard copy for the pull request texts

Proposto nesta etapa:

1. `docs(features): discard-pr-copy review`
   - `docs/features/discard-pr-copy/review/review.md`
   - `docs/features/discard-pr-copy/STATE.md`

Commits realizados:

- `docs(features): discard-pr-copy review`, com este arquivo e o `STATE.md`. A revisão não alterou código.
- Enviado ao remoto (`origin/feat/discard-pr-copy`) no fim da etapa, como o modo board determina.
