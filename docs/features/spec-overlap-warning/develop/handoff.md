# Handoff: aviso de sobreposição ao criar uma spec

Plano: [`analyze/plan.md`](../analyze/plan.md). Branch `feat/spec-overlap-warning`, com a base já mergeada em `264bfc8f`. Nada foi commitado.

`B/` abrevia `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

## Blueprint e arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.2 comparação | `packages/kanban-contract/src/similarSpecs.ts` (novo), `src/discovery.ts` (exporta `normalizeTitle`), `src/index.ts`, `__tests__/similarSpecs.test.ts` (novo) |
| 10.3 bloco | `B/(components)/SimilarSpecs.tsx` (novo), `apps/app/__tests__/newSpecDialogSimilar.test.tsx` (novo) |
| 10.4 diálogo | `B/(components)/NewSpecDialog.tsx` (prop `originSlug` e o bloco depois do campo), `B/(components)/CardBaseChecksFailure.tsx`, `apps/app/__tests__/cardBaseChecksFailure.test.tsx` |
| 8 textos | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`drafts.newSpec.similar`) |
| mapa de telas | `docs/board/SCREENS.md`, linha "Nova spec" |

## Contrato

SDK e API não mudaram. O pacote `@repo/kanban-contract` ganhou `findSimilarSpecs`, `SIMILAR_SPECS_MAX`, `SimilarSpecCandidate` e passou a exportar `normalizeTitle`. O único consumidor novo é `SimilarSpecs`. `proposalKeys`, que já usava `normalizeTitle`, não mudou.

Nenhum `error.code` novo, então nada entrou em `apiErrors`.

## Tela

`diálogo Nova tarefa, abaixo do campo`: carregando, erro e vazio não desenham nada; cheio mostra título, frase e até três itens (link e selo da coluna). Reaproveita `cardColumnLabel`, `columnColorOf`, `columnColorClass`, `resolveColumnColors` e `fillMessage`; o anel de foco e o ícone repetem `CardPullRequest`. Sem motion, sem caixa nem cor de alerta. `hallmark` rodou em escopo de componente sobre os tokens do projeto, sem tema, stamp, `sloplint` ou preview de oito estados.

## Desvios do plano

1. **`SimilarSpecs` recebe `paused={isBusy}` e segura a lista de cards durante o envio.** `createDraftMutation` invalida os cards antes de `mutateAsync` resolver (`B/(hooks)/useSpecDraftCrud.tsx`, `onSuccess`), então o rascunho recém-criado apareceria como "parecido" com ele mesmo enquanto o botão ainda diz "Criando…". Técnica. O teste "still creates, and never lists the draft being created" cobre o caso.
2. **Campo vazio tira a lista na hora**, sem esperar os 300 ms. Depois de criar, o formulário é limpo e a lista não reaparece enquanto o diálogo fecha. Técnica.
3. **`FILLER_WORDS` virou uma string separada por espaço.** Mesmo conjunto do plano: 76 palavras nos dois, diferença simétrica vazia (script em Python sobre os dois arquivos).
4. **Título longo sem espaço quebra** com `wrap-anywhere` junto do `line-clamp-2`. Técnica.

## Decisões em aberto

Nenhuma. As dez do plano foram seguidas. A única novidade visível é o desvio 1, que mantém o "enviando: a lista fica" do plano.

Um comportamento da regra que vale saber: um pedido com só dois termos úteis casa com qualquer título que tenha os dois. "notificação do ciclo" traz "Agendar notificações dos ciclos do quadro". É a regra da seção 5.1 (o menor conjunto manda), não um defeito.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck test` | 27 de 27 tarefas, sem cache; `app` 243 arquivos de teste, `api` 207, `kanban-contract` 46, todos verdes |
| `pnpm check` | 1732 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |

`test:emulator` não rodou: a API não mudou. Não houve smoke com o app de pé, e a calibração da seção 5.2 não foi refeita.

Medido por teste de componente (`newSpecDialogSimilar.test.tsx`, timers falsos): nada aos 299 ms e a lista aos 300 ms; `href`, `target="_blank"`, coluna "Concluído" e texto da região `aria-live` no singular e no plural; lista some quando o texto deixa de casar ou é apagado; card de origem fora; sem cards no cache não há bloco nem `alert`; "Criar" habilitado e payload `{ text, attachments: [] }`.

## A verificar no `/test`

Nada abaixo foi medido. Suba com `pnpm stack:up`; o roteiro da seção 13 do plano continua valendo.

1. Claro, escuro e 390 px: título longo em até duas linhas, selo descendo para a linha de baixo, rolagem até "Criar" com três itens. Conferir no navegador que `line-clamp-2` com `wrap-anywhere` corta como esperado.
2. Contraste do selo nos dois temas, altura do link (pede pelo menos 24 px) e anel de foco no link dentro do diálogo.
3. Quanto o campo sobe quando entram três itens (o diálogo é centralizado).
4. Escolher um anexo, abrir o link em nova aba, voltar: texto e anexo continuam lá.
5. Criar com o aviso na tela: o rascunho aparece em Rascunhos, e a lista não pisca com o próprio card nem durante o envio nem no fechamento.
6. Repetir o pedido recém-criado e ver o rascunho na lista.
7. "Descartar rascunho" remove a lista (o teste apaga o campo, não clica no botão).
8. Fechar e reabrir com texto guardado: a lista volta.
9. Requisições de cards ao abrir o diálogo no quadro e no detalhe (esperado: nenhuma com cache de menos de 60 s).
10. Digitação fluida com 10.000 caracteres colados.
11. Tab do campo até os links; o que o leitor de tela anuncia de fato.
12. Correção de CI: o card que quebrou a base não aparece. Depende de `baseCheckFailure`, que vem de webhook; sem isso, fica coberto só pelo teste.

## Lacunas de teste

- O papel sem permissão de disparar não vê o diálogo: regra anterior em `BoardClient`, sem teste novo.
- Falha da leitura dos cards não tem teste próprio. O caso coberto é o cache vazio, que o hook devolve igual.

## Proposta de commits

O `internationalization` vem antes do `app` para cada commit passar no `typecheck`. Antes do primeiro, `git diff --cached --stat` vazio.

1. `feat(kanban-contract): find cards similar to a request`
   - `packages/kanban-contract/src/similarSpecs.ts`
   - `packages/kanban-contract/src/discovery.ts`
   - `packages/kanban-contract/src/index.ts`
   - `packages/kanban-contract/__tests__/similarSpecs.test.ts`
2. `feat(internationalization): add similar tasks copy`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `feat(app): warn about similar cards in the new task dialog`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SimilarSpecs.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog.tsx`
   - `apps/app/__tests__/newSpecDialogSimilar.test.tsx`
4. `feat(app): leave the failing card out of the similar list of its CI fix`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardBaseChecksFailure.tsx`
   - `apps/app/__tests__/cardBaseChecksFailure.test.tsx`
5. `docs(board): cite the overlap warning in the screens map`
   - `docs/board/SCREENS.md`
6. `docs(features): spec-overlap-warning development` (por último)
   - `docs/features/spec-overlap-warning/develop/handoff.md`
   - `docs/features/spec-overlap-warning/STATE.md`
