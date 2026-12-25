# Revisão: aviso de sobreposição ao criar uma spec

Escopo: `git diff origin/main...HEAD` em `feat/spec-overlap-warning`, com a base já contida na branch. A revisão leu o código e rodou os gates estáticos. Nenhuma suíte de comportamento nem o app rodou aqui.

`B/` abrevia `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

**Resultado:** nada bloqueante. Um achado corrigido, dois registrados sem mudança.

## Branch

`feat/spec-overlap-warning`, nomeada pelo board e reutilizada. O nome segue `<type>/<title>`, a forma sem projeto usada quando a mudança toca vários apps.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `packages/kanban-contract/src/similarSpecs.ts` (`scoreOf`) | Um card cujo pedido é idêntico ao digitado, mas com título já trocado pelo agente, pontuava no máximo 1. Um título curto todo contido no pedido também pontua 1, e o empate segue a ordem da lista. Três desses antes dele tiravam a duplicata exata da lista. Na correção de CI isso é plausível, porque todo texto começa com "Corrigir o CI de main". Um pedido idêntico de um termo só ("Notificações") nem aparecia. | Corrigido |
| 🟢 | `B/(components)/SimilarSpecs.tsx:38-42` | `comparedCards.current` é escrito e lido durante o render, o que a documentação do React desaconselha. Sem efeito visível: o React Compiler não está ligado, e um render descartado só guardaria uma lista de cards mais nova, anterior à criação do rascunho. | Mantido, ver decisões |
| 🟢 | `B/(components)/SimilarSpecs.tsx:75` | Ao reabrir o diálogo com texto guardado, a região `aria-live` pode já nascer preenchida. Leitor de tela costuma não anunciar o conteúdo inicial. A lista continua alcançável pelo Tab. | Mantido; medir no `/test` |

A skill `code-review` (nível low) rodou sobre o mesmo intervalo e não devolveu achados.

## Correção aplicada

`packages/kanban-contract/src/similarSpecs.ts`: pedido idêntico passa a valer 2 e título idêntico, 3. Qualquer sobreposição parcial continua entre 0,5 e 1. O título idêntico segue em primeiro, como pede o critério de aceite, e card nascido de proposta segue comparado só pelo título.

Os limiares e a lista de palavras vazias não mudaram. A correção só acrescenta resultado quando os dois pedidos têm o mesmo começo normalizado (140 caracteres), então não cria aviso falso para pedido diferente. A calibração do plano não foi refeita.

## Conferido por leitura

- **Comparação:** acento, caixa e pontuação saem em `normalizeTitle`; texto vazio, só espaços ou só pontuação devolve lista vazia. O `sort` do JavaScript é estável, então o empate segue a ordem recebida, que na carga completa é a do id do documento (o `listByBoard` não tem `orderBy`).
- **Quais cards entram:** todas as colunas, inclusive Concluído e Descartados. Card apagado não chega, porque o repositório filtra `deletedAt`.
- **O próprio card:** a mutation de criação só resolve depois de invalidar os cards, e `isBusy` cobre esse intervalo. O `reset` do formulário zera texto e `isSubmitting` na mesma atualização, então a lista some antes de aceitar cards novos.
- **Custo por tecla:** a comparação roda quando o texto assenta ou quando a lista de cards muda. A cada tecla ficam o render do bloco e `resolveColumnColors`, que percorre só as colunas.
- **Permissão:** `BoardClient` só monta o diálogo com `canTrigger`, e `CardBaseChecksFailure` exige `canTriggerStages`. A lista usa a mesma query do quadro.
- **Segurança:** sem superfície nova. O título é renderizado como texto, o link vem de `COMMON_ROUTES` e não há rota, guard ou dado novo.
- **i18n:** as cinco chaves existem e são usadas. Não há texto solto no JSX.
- **UI (`web-design-guidelines`):** link com `href` real, foco visível, ícone `aria-hidden`, nome acessível que contém o texto visível, `min-w-0` e `line-clamp-2` para título longo.
- **Motion (`review-animations`):** o diff não tem animação.
- **Corte de MVP:** os três itens da spec estão entregues, e nada de "Fora do corte" entrou.

## Raio de impacto

- `NewSpecDialog` tem dois usos: `NewSpecDialogHost`, que não mudou, e `CardBaseChecksFailure`, que passa `originSlug`. A prop é opcional.
- `normalizeTitle` só ganhou `export`. `proposalKeys`, usado em `apps/api/(shared)/lib/discovery/discovery-proposals.ts`, tem o mesmo comportamento.
- `findSimilarSpecs` só é usado por `SimilarSpecs`. API, runner e SDK não mudam.

## Testes

Os testes provam o que o nome diz. O de criação falharia sem o `paused`, porque o rascunho simulado tem o mesmo título e daria dois links.

| Lacuna | Situação |
|--------|----------|
| Pedido idêntico com título trocado fica à frente de três cards de pontuação 1, e atrás do título idêntico | Aberta, nasceu da correção acima |
| Pedido idêntico de um termo só aparece | Aberta, nasceu da correção acima |
| "Descartar rascunho" remove a lista | Aberta; o teste atual apaga o campo |
| Papel sem permissão não vê o diálogo (listada no handoff) | Fora de escopo: regra anterior, sem mudança |
| Falha na leitura dos cards (listada no handoff) | Aberta, risco baixo: o hook devolve `[]` como no cache vazio, já testado |

## Verificar no `/test`

1. **Pedido idêntico.** Criar um rascunho, deixar o título dele mudar e repetir o pedido: o card aparece na lista.
2. **Criar com o aviso na tela.** Observar a lista do clique até o diálogo fechar: o rascunho novo não aparece como parecido.
3. **Texto e anexo preservados.** Escolher um anexo, abrir o link em nova aba e voltar.
4. **Salto de layout.** Medir quanto o campo e o botão "Criar" se movem quando entram três itens. Clicar em "Criar" menos de 300 ms depois da última tecla e ver se o clique acerta o botão.
5. **390 px, claro e escuro.** Título de 140 caracteres sem espaço: corte em duas linhas, selo na linha de baixo, rolagem até "Criar". `wrap-anywhere` com `line-clamp-2` é o primeiro uso no repo.
6. **Selo e link.** Contraste do selo nos dois temas, altura do link de pelo menos 24 px e anel de foco sem corte.
7. **Teclado e leitor de tela.** Tab do campo aos links. Ler o texto da região `aria-live` ao digitar e ao reabrir o diálogo com texto guardado.
8. **Requisições de cards.** Abrir o diálogo com cache de menos de 60 s e contar chamadas. O esperado é nenhuma. Repetir com uma execução ativa, que pode somar um polling a cada 15 s.
9. **10.000 caracteres colados.** Medir o tempo por tecla.
10. **"Descartar rascunho" e reabertura.** O botão tira a lista na hora. Fechar e reabrir com texto guardado traz a lista de volta.
11. **Correção de CI.** O card que quebrou a base não aparece. Precisa de `baseCheckFailure`; sem ele no emulador, fica coberto só pelo teste de componente.

## Decisões tomadas

| Decisão | Regra | Produto |
|---------|-------|---------|
| Pedido idêntico fica acima de semelhança parcial e abaixo de título idêntico | `spec` (listar card com "título ou pedido parecido") | não |
| Manter o `ref` no render. Trocar por estado criaria laço de render, porque `useListBoardCards` devolve um `[]` novo enquanto não há dado; resolver isso mexe num hook usado em seis lugares | `least_impact` | não |

Nenhuma decisão ficou em aberto.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1732 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |

A suíte do `kanban-contract` não rodou depois da correção; fica para o `/test`.

Varredura por senha, token e e-mail nos artefatos da feature e na spec: nada encontrado.

## Plano de commits

1. `fix(kanban-contract): rank an identical request above partial matches`
   - `packages/kanban-contract/src/similarSpecs.ts`
2. `docs(features): spec-overlap-warning review`
   - `docs/features/spec-overlap-warning/review/review.md`
   - `docs/features/spec-overlap-warning/STATE.md`

Commits realizados:

- `35dcdb6e` `fix(kanban-contract): rank an identical request above partial matches`
- `docs(features): spec-overlap-warning review`, o commit que traz este arquivo

Os dois vão para `origin/feat/spec-overlap-warning` no fim da revisão.
