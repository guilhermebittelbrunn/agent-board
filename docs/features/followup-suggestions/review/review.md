# Revisão: followup-suggestions

Revisão feita em modo board, dentro de um ciclo, sem perguntas. Escopo: `git diff origin/main...HEAD` (64
arquivos, tudo já commitado pelo `/develop`), lido arquivo por arquivo nas áreas de contrato, SDK, API, app,
i18n, kit e docs.

## Branch

- `feat/followup-suggestions`, criada pelo board (modo board: quem nomeia a branch é o board). Reutilizada,
  sem criar nem renomear.
- Regex do padrão: passou (`feat/<title>` sem prefixo de projeto, forma aceita para mudança em vários apps).

## Revisão: sugestões de acompanhamento no `complete_stage`

### 🔴 Bloqueante

Nada bloqueante.

### 🟡 Atenção

Nada.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/RequestPanel.tsx:28-37`: o link de origem ("Sugerida no card …") vinha
  antes do `h2` "Pedido", fora da seção que o título nomeia. Corrigido: o link passou para logo abaixo do
  título.
- `apps/app/.../boards/(components)/FollowupOrigin.tsx:10`: o tipo local tinha o mesmo nome do componente
  exportado (`FollowupOrigin`). O TypeScript aceita, mas a leitura confunde. Corrigido: o tipo virou
  `Followup`.
- `apps/api/(shared)/lib/suggestion-draft.ts:84-113`: a reserva grava `drafted` com `draftSlug: null` antes de
  o rascunho existir. Se o processo morrer entre a reserva e o `createSpecDraft`, ou se o próprio `giveBack`
  falhar, a sugestão fica `drafted` sem rascunho, e o `dismiss` responde 409 para sempre. No `catch`, uma
  falha do `giveBack` também esconde o erro original. A janela é curta e o mesmo molde do `acceptProposal`
  convive com ela. Não corrigi: fechar exige uma regra de expiração da reserva, que é decisão de desenho.
  Fica como sugestão de tarefa.
- `apps/app/.../boards/(components)/SuggestionList.tsx:73`, `:83`: depois de criar ou dispensar, os botões
  saem da tela e o foco do teclado cai no `body`. Não corrigi sem medir; está na lista do `/test`.
- `apps/api/(shared)/mappers/card.mapper.ts:281`: um `followup` gravado sem `cardTitle` vira `""`, e a tela
  mostra "Sugerida no card " sem nome. Só acontece com documento corrompido, já que a API sempre grava o
  título. Sem ação.

### ✅ OK

- Guard: as duas rotas novas usam `requireBoardApi("trigger")`, que resolve o papel efetivo (regra 13). O
  card é lido por `ctx.board.id` + slug, e o repositório só aceita um evento `report` do mesmo `cardId`
  (`suggestionOf` em `card-event.repository.ts`). Evento de outro card, de outro board, apagado ou índice
  fora da lista responde `404 CARD_SUGGESTION_NOT_FOUND`, sem vazar existência.
- Reserva antes do rascunho: `updateSuggestionState` lê e grava numa transação. Duas chamadas de "Criar
  rascunho" para a mesma sugestão: a segunda recebe `409 CARD_SUGGESTION_ALREADY_DECIDED` sem tocar no
  rascunho. Dispensar algo já rascunhado (ou em reserva) dá 409; dispensar de novo não muda nada e não grava
  ação repetida. Rascunho recusado ou exceção do GitHub devolvem a reserva.
- Recusas baratas antes da reserva: executor (`RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE`),
  GitHub App e `CARD_NOT_FOUND` respondem sem escrever nada, no mesmo molde de `drafts/route.ts`.
- Validação na borda: `parseRequestJson` + `parseSuggestionTarget` (Zod de `@repo/kanban-contract`, `index`
  inteiro de 0 a 4, `eventId` com teto). O `complete_stage` aceita até 5 sugestões com `title` até 140 e `body`
  até 1.000, aparados e não vazios. Seis viram `VALIDATION_FAILED` (teste em `agentContract.test.ts:323` e em
  `agentToolsRoutes.test.ts:801`).
- `error.code` novos (`CARD_SUGGESTION_NOT_FOUND` 404, `CARD_SUGGESTION_ALREADY_DECIDED` 409) têm copy em
  `apiErrors`.
- i18n: todo texto novo vem de `boards.ts` (`cardDetail.suggestions`, `timeline.actions.suggestion_*`,
  `drafts.detail.followupFrom`). Nenhuma string solta em JSX.
- Conteúdo como dado (regra 16): o título e o corpo da sugestão aparecem como texto puro no relatório (React
  escapa, sem markdown). Quando viram pedido do rascunho, entram no `request.text`, que a etapa de spec já
  trata como dado, e o `get_card` devolve só `cardSlug` e `cardTitle` da origem, sem `eventId`. O agente não
  tem ferramenta para criar rascunho: o clique de uma pessoa com `trigger` é a única porta.
- `create_card` saiu por inteiro: schema, `AGENT_CONTRACT_TOOLS`, ramo de `checkToolScope`, cast em
  `agent-tools.ts`. O `rg` só acha a menção histórica em `docs/board/DECISIONS.md:105` e os testes que
  provam a ausência (`agentContract.test.ts:349`, `agentMcp.test.ts:102`, `agentToolsRoutes.test.ts:863`).
- Kit: `KIT_VERSION = 9`, `kit/.kanban/kit-version` e `.kanban/kit-version` em 9, digest 9 em
  `kitSync.test.ts`. `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` saem idênticos.
  `kit/commands/{review,test}.md` e `.claude/commands/{review,test}.md` ganharam o mesmo item.
- `docs/board/CONTRACT.md:84` descreve o campo, os limites, as duas rotas e o `request.followup`.
- Mapper: `asSuggestions` relê cada sugestão pelo schema do contrato; `asSuggestionStates` descarta índice
  fora do teto, status desconhecido e estado sem pessoa ou data, e normaliza o `Timestamp` para ISO.
- App: botões com `type="button"`, `aria-describedby` apontando para o título da sugestão, todos desabilitados
  enquanto uma sugestão é enviada, `loading` no botão clicado. Links com `focus-visible:ring`. Texto longo com
  `break-words` e par de botões com `flex-wrap`. O viewer vê as sugestões sem os botões
  (`canTriggerStages`). Mutations tratam `onError` com `FormattedError` + recarga dos eventos.
- Motion: o diff não traz animação, então a `review-animations` não se aplica.
- Spec: o entregue bate com o corte de MVP de `specs/features/followup-suggestions.md`, item por item.
- Comentários no código: os docblocks explicam o porquê; nenhum cita o fluxo.

### 👁 Verificar no `/test`

- Transação real no Firestore (afirmação de maior risco: sustenta o "um rascunho por sugestão"). O
  `cardSuggestions.emulator.test.ts` não rodou no `/develop` (JDK 17). Repro: `pnpm --filter api
  test:emulator` com JDK 21; esperar as duas reservas concorrentes com um vencedor e o `at` voltando como ISO.
- Duplo clique real em "Criar rascunho": um card só em Rascunhos e, se a segunda chamada chegar ao servidor,
  409 com o toast "Alguém já decidiu essa sugestão". Repro: no emulador, relatório com sugestões, dois cliques
  rápidos; contar os cards em Rascunhos e as chamadas na aba de rede.
- Roteiro de ponta a ponta: `complete_stage` com 2 sugestões aparece no relatório; criar uma leva ao rascunho
  com "Sugerida no card …"; dispensar a outra registra a ação na linha do tempo; viewer não vê botões e o
  `POST` dele volta 403; `create_card` volta 404 `AGENT_TOOL_NOT_FOUND`.
- Âncora: o link de origem aponta para `#card-event-<eventId>`. Repro: abrir o rascunho, clicar no link e
  conferir que a página do card de origem rola até o relatório certo.
- Foco depois da ação: criar ou dispensar pelo teclado e ver onde o foco fica quando os botões somem.
- Visual: claro, escuro e 390 px no bloco de sugestões (título e corpo de 140/1.000 caracteres, par de
  botões) e no link de origem do `RequestPanel` e do `SpecDraftDetail`, que agora fica abaixo do título
  "Pedido".
- `get_card` de uma run real de rascunho devolvendo `request.followup` (só testado com fixture).

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RequestPanel.tsx`: o
  `FollowupOrigin` passou de antes para depois do `h2` "Pedido".
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FollowupOrigin.tsx`: tipo local
  `FollowupOrigin` renomeado para `Followup`.

## Raio de impacto

- `@repo/kanban-contract`: `completeStageInputSchema.suggestions` (opcional) e a saída de `create_card` de
  `AGENT_CONTRACT_TOOLS`. Consumidores: `apps/api` (agent-tools, MCP, scope) e testes. O runner não define
  schema de `complete_stage` e não importa `AgentCardRequest`, então nada muda nele.
- `AgentCardRequest.followup` (novo no `get_card`): só a API monta.
- `@repo/sdk`: `CardEventDTO` (`report.suggestions`, `report.suggestionStates`, `action.suggestion`) e
  `CardRequestDTO.followup` ficaram obrigatórios. Typecheck de `api` e `app` passa com as fixtures ajustadas.
  Ações novas `draftSuggestion` e `dismissSuggestion` em `BoardCardActions`.
- `CARD_ACTIONS` ganhou duas ações; os únicos `Record<CardAction>` são `flowMetrics.ts` e o dicionário da
  linha do tempo, os dois atualizados.
- Repositórios importados com kit 8 recebem o aviso de kit desatualizado até aplicar o 9.

## Lacunas de teste

- `FollowupOrigin` sem teste isolado e `RequestPanel` sem teste do link de origem (herdada do handoff):
  continua aberta. A posição do link mudou nesta revisão e nenhum teste a cobre.
- `kit/apply.mjs` num repositório com kit 8 (herdada do handoff): fora de escopo, o aviso de kit não foi
  tocado.
- Falha do `giveBack` dentro do `catch` de `draftFromSuggestion` (erro original escondido, sugestão presa):
  aberta, nova.
- O resto do caminho novo tem teste de unidade e de rota: reserva, devolução, 409 duplo, 404 de outro card e
  de índice, viewer, limite de 6, hook e componente.

## Decisões tomadas sem pergunta

- Reserva presa (`drafted` sem rascunho) fica como sugestão de tarefa, sem correção agora. Regra:
  `least_impact`.
- Link de origem movido para baixo do título "Pedido" no `RequestPanel`. Regra: `repo_pattern` (seções do card
  abrem pelo título).

## Gates estáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm check` | 1691 arquivos, sem achados |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

## Plano de commits

1. `style(app): place the follow-up origin under the request heading`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RequestPanel.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FollowupOrigin.tsx`
2. `docs(features): followup-suggestions review`
   - `docs/features/followup-suggestions/review/review.md`
   - `docs/features/followup-suggestions/STATE.md`

## Commits realizados

- `505212e6` style(app): place the follow-up origin under the request heading
- este registro da revisão entra em `docs(features): followup-suggestions review`

Os dois commits foram enviados para `origin/feat/followup-suggestions` no fim da etapa, pelo próprio disparo do board.

## Segunda passada (rework)

Revisão dos dois commits que corrigem os achados médios do `/test`: `9f28ddbd` (`ActivityPanel.tsx`, rolagem
até o evento do hash) e `907e23c9` (`SuggestionList.tsx`, foco depois de criar ou dispensar). Modo board, dentro
de um ciclo, sem perguntas. O caminho `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/`
vale para os dois arquivos abaixo.

### Branch

`feat/followup-suggestions`, reutilizada. O nome vem do board e não foi trocado. Regex de validação do nome:
passou (`branch OK: feat/followup-suggestions`). `origin/main` já está contida na branch.

### Os fixes resolvem os achados?

- **Âncora do link de origem.** Resolve. O efeito agora procura o elemento do hash antes de rolar o painel até o
  fim e só rola até ele se o elemento estiver dentro do painel (`element.contains`). `window.location.hash` é lido
  dentro do efeito, então não há leitura no SSR. No Next 16.4.6 a URL é gravada num `useInsertionEffect` do
  `HistoryUpdater`, que roda antes dos efeitos da página nova no mesmo commit; ao chegar pelo `Link` do rascunho,
  o hash já está na URL quando o painel monta. Se os eventos ainda estão carregando (`scrollKey = "loading"`), o
  hash espera a lista chegar. O `scrollIntoView` sem `behavior` segue o CSS: o `html` tem `scroll-smooth` e o
  `globals.css` troca para `auto` com `prefers-reduced-motion: reduce`; o `li` tem `scroll-mt-24`.
- **Foco depois da ação.** Resolve em parte no commit original e por completo com a correção abaixo. O status
  ganhou `tabIndex={-1}` e recebe foco quando o estado da sugestão chega. Mas a decisão cria um evento novo
  (`suggestion_drafted` ou `suggestion_dismissed`), e o mesmo refetch traz o estado e o evento. No mesmo commit
  o efeito do filho (`SuggestionList`) roda antes do efeito do pai (`ActivityPanel`), que leva o `scrollTop` ao
  fim. O foco caía num elemento que podia ter saído da área visível do painel (WCAG 2.4.11).

### Achados

| Sev. | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `SuggestionList.tsx:47-60` | O foco ia para o status antes de o `ActivityPanel` rolar até o fim no mesmo commit; o status podia ficar focado fora da área visível | Corrigido: o foco vai no próximo quadro (`requestAnimationFrame`), depois da rolagem, e o `focus()` traz o status para a vista. O quadro é cancelado no cleanup |
| 🟢 | `SuggestionList.tsx:117` | `outline-none` no status anulava o `:focus-visible` global; quem usa teclado não via onde o foco caiu | Corrigido: saiu `outline-none`, entrou `rounded-xs`. Com mouse o `:focus-visible` não casa, então nada aparece |
| 🟢 | `ActivityPanel.tsx:33-54` | O hash era lido a cada mudança de `scrollKey` até achar um alvo. Depois de clicar no link "respondida" de uma pergunta (`CardEventItem.tsx:172`, âncora na mesma página), o próximo evento novo rolava o painel até a resposta em vez do fim | Corrigido: só conta o hash com que o painel montou (`pendingHashRef`); depois de usado, vira `""` |
| 🟢 | `SuggestionList.tsx:91` e `:104` | Se a mutação falha sem o estado mudar, `decidedKeyRef` continua com a chave. Se outra pessoa decidir a mesma sugestão depois e o polling trouxer o estado, o foco pula para ela | Registrado, sem correção: caso raro e o foco vai para o status certo. Limpar a chave dependeria da ordem entre `pendingKey` e o refetch |

Sem superfície de segurança no delta. Sem string de UI nova; i18n não foi tocado.

### Correções aplicadas

- `ActivityPanel.tsx`: `hashHandled` (booleano) virou `pendingHashRef`, que guarda o hash da montagem e é zerado
  depois do uso. Um comentário curto explica por que hash posterior não conta.
- `SuggestionList.tsx`: o efeito de foco agenda o `focus()` com `requestAnimationFrame` e cancela no cleanup;
  `decidedKeyRef` só é zerado quando o foco acontece. Um comentário curto explica a ordem dos efeitos.
- `SuggestionList.tsx`: `outline-none` trocado por `rounded-xs` no status focável.

### Raio de impacto

- `ActivityPanel` tem dois consumidores: `CardActivityPanel` (página do card e o card aberto no `DetailOverlay`)
  e `CycleActivity`. Sem hash na URL o comportamento é o de antes (rola até o fim). Com hash, só age se o
  elemento estiver dentro do painel. No overlay, o hash é o da página do board; ele só age se apontar para um
  evento do card aberto.
- `SuggestionList` só é usado por `CardEventItem`, no evento `report`.

### Verificar no `/test`

1. Deep link pelo rascunho. Abrir um rascunho nascido de sugestão, clicar em "Sugerida no card …". Esperado: o
   relatório aparece no meio do painel, e não as últimas ações. Medir `getBoundingClientRect()` do
   `#card-event-<id>` dentro do painel, em 1280 px e em 390 px (no mobile o painel fica empilhado e a janela
   também rola). Repetir com recarga direta da URL com hash.
2. Foco depois de "Criar rascunho" e "Dispensar", pelo teclado, num relatório com três sugestões longas e com
   eventos depois dele. Esperado: `document.activeElement` é o status da sugestão, ele está visível no painel e
   mostra o anel de foco. Com clique de mouse, sem anel.
3. Link "respondida" de uma pergunta na mesma página, seguido de um evento novo (comentário). Esperado: o painel
   rola até o fim, não volta para a resposta.
4. Erro de rede numa decisão (API parada ou bloqueio da rota): os botões voltam e o foco não pula para lugar
   nenhum depois.

### Lacunas de teste

- Nenhum dos dois commits trouxe teste. `activityPanel.test.tsx` não cobre o hash: falta um caso com
  `window.location.hash` apontando para um filho (chama `scrollIntoView` e não mexe no `scrollTop`) e um com
  hash definido depois da montagem (rola até o fim). Aberta.
- Falta teste do foco no `SuggestionList`: rerender com `suggestionStates[index]` preenchido depois do clique,
  avançar o quadro e conferir o `document.activeElement`. Aberta.
- Lacunas herdadas: foco e âncora saem de "defeito confirmado" para "corrigido, a medir no `/test`".
  `giveBack` no `catch` de `draftFromSuggestion` continua aberta. `get_card` de run real e `complete_stage` real
  continuam abertas (sem agente nem token de execução).

### Decisões tomadas sem pergunta

- Foco adiado um quadro em vez de mudar o `ActivityPanel` para não rolar quando o foco está dentro dele. Regra:
  `least_impact` (a mudança fica no componente do fix e não altera a rolagem automática de outras telas).
- `decidedKeyRef` sem limpeza no caminho de erro. Regra: `least_impact`.

### Gates estáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1692 arquivos, sem achados |

`apiErrorCodes` não rodou de novo: o delta não toca i18n nem a API.

### Plano de commits

1. `fix(app): keep the decided suggestion status in view when focusing it`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SuggestionList.tsx`
2. `fix(app): only follow the hash the activity panel opened with`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ActivityPanel.tsx`
3. `docs(features): followup-suggestions review`
   - `docs/features/followup-suggestions/review/review.md`
   - `docs/features/followup-suggestions/STATE.md`

### Commits realizados

- `657431b4` fix(app): keep the decided suggestion status in view when focusing it
- `c23c8a8e` fix(app): only follow the hash the activity panel opened with
- este registro entra em `docs(features): followup-suggestions review`

Os commits foram enviados para `origin/feat/followup-suggestions` no fim da etapa, pelo próprio disparo do board.

## Terceira passada (rework da rodada 2 do `/test`)

Escopo: `git diff a110a9ab..HEAD -- apps/`, que traz o commit `58d568cd` (`ActivityPanel.tsx`) e os testes de
`a5dc0a96` (`activityPanel.test.tsx`, `suggestionListFocus.test.tsx`). O resto da feature não mudou desde a
segunda passada. Modo board, dentro de um ciclo, sem perguntas.

### Branch

- `feat/followup-suggestions`, nomeada pelo board e reutilizada. Regex do padrão: passou.
- `origin/main` não tem commit novo em relação à branch (`git rev-list --count HEAD..origin/main` = 0).

### O fix resolve a causa raiz?

Sim. No servidor de desenvolvimento o StrictMode roda o efeito duas vezes no mesmo commit, e o React preserva
os refs entre as duas execuções. Na primeira, o painel usa o hash, grava `appliedHashRef = { key, id }` e zera
`pendingHashRef`. Na segunda, a chave é a mesma, então o efeito chama de novo `scrollIntoView` no mesmo alvo e
sai sem mexer no `scrollTop` (`ActivityPanel.tsx:44-50`). Antes do fix, essa segunda execução caía em
`element.scrollTop = element.scrollHeight`, que é o defeito medido no `/test`.

- Navegação pelo `Link` do rascunho: o Next 16.4.6 grava a URL num `useInsertionEffect`, antes dos efeitos da
  página nova, então o hash já está em `window.location` quando o efeito roda. A rodada 2 do `/test` mediu essa
  ordem (`pushState` e depois `scrollIntoView`).
- Hash que não foi o da abertura: continua ignorado. `pendingHashRef` só é lido na primeira execução e vira
  `""` depois de usado. Um hash gravado depois por uma âncora da própria página não entra.
- Cleanup: o efeito não agenda timer nem `requestAnimationFrame` e não assina nada, então não precisa de
  cleanup. Os dois refs são escritos só dentro do efeito, nunca no render.
- O `biome-ignore` de `useExhaustiveDependencies` saiu porque `scrollKey` agora é lido dentro do efeito. O
  `pnpm check` confirma que não faz falta.
- Motion: `scrollIntoView({ block: "center" })` sem `behavior`. O painel não tem `scroll-smooth`, então a
  rolagem dentro dele é instantânea; a da janela segue o `scroll-smooth` do `html`, que vira `auto` com
  `prefers-reduced-motion`. Sem animação nova para revisar.

### Achados

| Sev. | Onde | Problema | Ação |
|---|---|---|---|
| 🟢 | `ActivityPanel.tsx:44-50` | `appliedHashRef` não era limpo quando a chave mudava. A chave do card é `events.length`, que diminui quando alguém apaga um comentário. Com a página aberta por hash numa lista de N eventos, comentar (N+1) e apagar o comentário (N) fazia o painel voltar para o relatório do hash em vez de ir ao fim. O mesmo acontecia apagando e depois comentando | Corrigido: `appliedHashRef.current = null` logo depois do desvio da repetição. A segunda execução do StrictMode continua no alvo; qualquer chave diferente desfaz o vínculo |

Nenhum achado no `suggestionListFocus.test.tsx` nem no `activityPanel.test.tsx`. Os testes seguem o molde do
arquivo vizinho. O `scrollIntoView` atribuído a `Element.prototype` não é restaurado, mas o jsdom não tem esse
método e o Vitest isola cada arquivo. Sem superfície de segurança no delta. Sem i18n nem `error.code`.

### Correções aplicadas

- `ActivityPanel.tsx:51`: uma linha, `appliedHashRef.current = null;`, depois do `return` da repetição. Os
  seis casos de hash do `activityPanel.test.tsx` continuam válidos pela leitura: a repetição do StrictMode cai
  no desvio antes da limpeza, e os casos de mudança de chave já esperavam o fim da lista.

### Raio de impacto

- `ActivityPanel` tem dois consumidores. Em `CardActivityPanel` (página do card e card aberto no
  `DetailOverlay`, que remonta por `key={overlay.href}`), a correção só muda o caso da contagem de eventos que
  volta a um valor já visto. `CycleActivity` usa `chronological.length` e não tem âncora de evento; sem hash,
  o comportamento é o de antes.

### Verificar no `/test`

1. Clique em "Sugerida no card" num rascunho nascido de sugestão, no servidor de desenvolvimento, com o
   relatório bem acima do fim da lista (como na rodada 2: 14 relatórios depois dele). Esperado: o painel fica no
   relatório; `scrollTop` do painel longe do fim e `getBoundingClientRect()` do `#card-event-<id>` dentro do
   painel. Repetir em 390 px.
2. O mesmo clique num build de produção (`next build` + `next start`, numa pilha que não divida o `.next` com
   o servidor de desenvolvimento). Ainda não medido em nenhuma rodada.
3. Abrir a página do card com hash, comentar e apagar o comentário. Esperado: o painel vai ao fim nas duas
   vezes e não volta ao relatório.
4. Recarga direta da URL com hash: regressão do que a rodada 2 já confirmou.

### Lacunas de teste

| Lacuna | Veredito |
|---|---|
| Teste do StrictMode no `ActivityPanel` | Fechada por `a5dc0a96` e `58d568cd` |
| Contagem que volta a um valor já visto depois do hash (comentar e apagar) | Aberta, nova: falta o caso `rerender(panel(1))` → `panel(2)` → `panel(1)` esperando `scrollTop` no fim e uma chamada só de `scrollIntoView` |
| `decidedKeyRef` preso quando a mutação falha | Continua aberta (🟢 da segunda passada) |
| `giveBack` no `catch` de `draftFromSuggestion` | Continua aberta; depende de regra de expiração da reserva |
| `get_card` de run real com `request.followup` e `complete_stage` real com sugestões | Continuam abertas (sem agente nem token de execução) |

### Decisões tomadas sem pergunta

- Limpar `appliedHashRef` na mudança de chave em vez de comparar também o `id` contra a lista atual. Regra:
  `least_impact` (uma linha, sem mudar a assinatura do componente).

### Gates estáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1693 arquivos, sem achados |

`apiErrorCodes` não rodou: o delta não toca i18n nem a API.

### Plano de commits

1. `fix(app): forget the applied hash target once the activity list changes`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ActivityPanel.tsx`
2. `docs(features): followup-suggestions review`
   - `docs/features/followup-suggestions/review/review.md`
   - `docs/features/followup-suggestions/STATE.md`

### Commits realizados

- `c01c19ff` fix(app): forget the applied hash target once the activity list changes
- este registro entra em `docs(features): followup-suggestions review`

Os commits foram enviados para `origin/feat/followup-suggestions` no fim da etapa, pelo próprio disparo do board.
