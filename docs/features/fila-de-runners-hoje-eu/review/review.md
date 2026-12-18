# Revisão: Fila de runners e ajustes de navegação

Escopo: `git diff origin/main...HEAD` na branch `feat/fila-de-runners-hoje-eu` (72 arquivos), mais o
`develop/handoff.md`. Revisão por leitura e gates estáticos; nada foi executado no navegador.

**Veredito: aprovado com correções.** Nenhum achado bloqueante; não há motivo para reimplementar.

## Branch

- `feat/fila-de-runners-hoje-eu`, nomeada pelo board (`branchPattern: feat/{slug}`), reutilizada, base
  `main`. Não é protegida.
- Regex de validação do nome: passa (forma `feat/<title>`, sem project, aceita pelo padrão).

## Revisão — fila de runners (contrato, API, SDK, app, design system, i18n)

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `packages/kanban-contract/src/runnerQueue.ts:55` e `apps/api/(shared)/repositories/runner.repository.ts:519`:
  o schema aceita no máximo `RUNNER_QUEUE_MAX = 200` ids, mas a fila (`listQueue`) não tem teto. Quem tiver
  mais de 200 execuções esperando runner recebe `VALIDATION_FAILED` em toda reordenação. Caso raro numa
  ferramenta pessoal; não corrigido. Se um dia acontecer, a saída é a tela não oferecer reordenar acima do
  teto.
- `apps/api/(shared)/lib/orchestrator/decide.ts:1106`: execução local sem runner deixou de expirar por
  prazo. Quem a encerra agora é só o `endRunsWithoutRunner` (`findUnclaimed`, depois da carência), e ele
  poupa a execução enquanto os runners da pessoa estão todos ocupados. Uma execução pode, então, esperar
  indefinidamente atrás de runners ocupados. É o comportamento pedido (prazo contado a partir do claim) e
  o `claimDeadline` (`runner-claim.ts:145`) devolve o tempo inteiro da etapa ao runner, mas vale o QA ver
  uma fila longa andando.

### 🟢 Sugestão / nit

- `RunnerQueueClient.tsx:22`: `fill` duplica o `fillMessage` de `boards/(components)/boardConfigIssueMessage`.
  Não mexido, para não puxar import de outra feature.
- `RunnerQueueClient.tsx` chamava `rowCopy(item)` duas vezes por linha. Corrigido.
- `RunnerQueueClient.tsx:121`: a pilha da página usava `gap-8`; a convenção do `apps/app` é `gap-6`.
  Corrigido.

### ✅ OK

- Claim (`runner.repository.ts:claimNext`): continua numa transação só, lê o runner e a mesma consulta de
  igualdade de antes (`waitingRunsQuery`, extraída sem mudança), e a ordem sai de `compareRunnerQueue` em
  memória. Nenhuma leitura extra por execução. `pickClaimable` (`runner-claim.ts:79`) mantém o filtro de
  dono, de continuação e de tipo; só saiu o `deadlineAt > now`.
- Prazo contado do claim: `claimDeadline` soma ao prazo original o tempo esperado desde
  `max(startedAt, notBefore)`, e o token expira junto (`tokenExpiresAt: deadlineAt`).
- `PUT /runners/queue` (`apps/api/app/(routes)/runners/queue/route.ts`): `requireSessionApi`,
  `parseRequestJson`, schema do `@repo/kanban-contract`, `{ error: { code } }` com `HTTP_STATUS`. O
  repositório relê, dentro da transação, as execuções da pessoa que esperam runner e recusa com
  `RUNNER_QUEUE_STALE` (409) qualquer conjunto diferente. Um id de outra pessoa ou já pego cai no mesmo
  409, então a rota não revela se o id existe. O claim e a reordenação leem a mesma consulta em transação,
  e o Firestore serializa os dois.
- `rerankRunnerQueue`: reaproveita as chaves existentes na nova ordem e as mantém estritamente crescentes;
  execução liberada depois entra no fim da fila.
- Segurança (`security-audit`, modo guidance): a fronteira de confiança é o body do `PUT`; o principal é a
  pessoa logada e o escopo é `triggeredBy.userId`. O `GET` lista só as execuções que a pessoa disparou.
  Nenhum segredo, token ou conteúdo de card passa pela rota nova. Sem achado.
- `RUNNER_QUEUE_STALE` tem copy em `apiErrors` (`translations/packages/shared/utils.ts`).
- SDK: `queue()` e `reorderQueue()` seguem o padrão `this.client.request<Response<T>>`, erro propaga cru.
  Tipos novos são acréscimos. O app só chama a API por `apiClient`.
- i18n: nenhuma string solta nos arquivos novos; `aria-label` dos botões de mover, do ícone da notificação
  e da engrenagem vêm do dicionário.
- `useListRunnerQueue` usa `useAuthorizedQuery`; o prefetch RSC usa a mesma `queryKey`. O otimismo do
  `useReorderRunnerQueue` guarda o anterior, devolve no erro e recarrega.
- `detailOverlayBridgeStore` guarda só estado de interface, mora em `shared/stores/` (usado por boards e
  notificações), é lido com `useShallow` e limpo no cleanup do provider.
- Redirect de `credentials`: mesmas permissões de antes (`canRevoke`/`canGenerate` já eram fixos no
  cliente apagado); a autorização continua na API.
- View Transition (`mode-toggle.tsx`, `globals.css`; `review-animations` por leitura): 180 ms com
  `--ease-out`, só opacidade (o crossfade padrão), desligada com `prefers-reduced-motion` no JS e no CSS,
  e com fallback sem `startViewTransition`. `disableTransitionOnChange` do `next-themes` não interfere,
  porque desliga `transition`, não `animation`.
- UI (`web-design-guidelines` por leitura): fila em `<ol>` com `aria-label`, botões de mover como caminho
  de teclado do arraste, `aria-live="polite"` para o anúncio, alça decorativa com `aria-hidden`. Capa do
  card com `tabIndex={-1}` e `aria-hidden`, o título continua sendo o link.

### 👁 Verificar no `/test`

1. **View Transition anima mesmo.** Depende de o `next-themes` aplicar a classe `dark` antes de o callback
   do `startViewTransition` terminar (o efeito dele roda no `flushSync`). Repro: alternar o tema no kanban
   cheio e conferir que dissolve em vez de trocar seco; repetir com `prefers-reduced-motion: reduce`
   emulado e conferir que troca sem animar.
2. **Claim pela posição.** Repro: emulador + `pnpm seed`, três execuções locais com o runner de dev parado,
   mover a última para o topo, subir o runner e conferir que ele pega a que está no topo.
3. **Execução esperando slot não expira.** Repro: um runner com 1 slot ocupado e duas execuções na fila
   passando do prazo da etapa; conferir que nenhuma termina com `timeout` e que a segunda é pega quando o
   slot libera, com prazo cheio.
4. **`RUNNER_QUEUE_STALE` em duas abas.** Repro: reordenar numa aba, reordenar na outra sem esperar o
   polling; esperar o toast com a copy do `apiErrors` e a lista recarregada.
5. **Arraste nativo.** Os testes usam `fireEvent`. Repro: arrastar a última linha para o topo, recarregar e
   conferir a ordem.
6. **Capa clicável.** A `<img>` dentro do `Link` com `draggable={false}` pode iniciar o arraste nativo de
   imagem em vez do arraste do card. Repro: arrastar o card segurando pela capa; Tab não para na capa;
   clique abre no modo escolhido.
7. **Notificação no modo escolhido.** Repro: modo Janela, notificação do board aberto (abre por cima),
   de outro board (navega), Ctrl+clique (nova aba) e no celular (página).
8. **Ícone de notificação acessível.** Lucide 0.548 com `role="img"` + `aria-label`: conferir na árvore de
   acessibilidade que o ícone não sai com `aria-hidden`.
9. **Redirects e engrenagem.** `/boards/<id>/credentials` e `?section=scheduled` caem na seção certa;
   "Meus boards" sem engrenagem e sem item "Configuração" no menu do perfil.
10. Do handoff, continuam abertos os itens 1 (fila com itens reais), 3 (`aria-live` com leitor de tela),
    7 (contraste de `text-signal` nos dois temas), 10 (Mudanças acima de Atividade nos três modos) e 12
    (menu do celular). Nenhum se mede lendo código.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/RunnerQueueClient.tsx`: `rowCopy`
  calculado uma vez por linha; pilha da página com `gap-6`.

## Raio de impacto

- `@repo/kanban-contract`: só acréscimos (`runnerQueue.ts`). Consumidores: `runner-claim.ts`,
  `runner.repository.ts`, a rota nova e os tipos do SDK.
- `@repo/sdk`: acréscimos (`RunnerQueueDTO`, `RunnerQueueItemDTO`, `ReorderRunnerQueueRequest`,
  `runner.queue()`, `runner.reorderQueue()`). Nada existente mudou de forma.
- `@repo/design-system`: `ModeToggle` mantém a API de props; o comportamento muda só no clique. O CSS novo
  vale para qualquer View Transition do documento, e hoje só o `ModeToggle` dispara uma.
- `@repo/internationalization`: saíram `detailMode.openFullPage` e `runners.credentialsLink`; nenhum uso
  restante (typecheck limpo).
- `RunRecord.queueRank`: campo novo, `null` quando ausente no documento; fixtures já atualizadas.
- `boardSectionOf` devolve `BoardSection | null`; único consumidor é o `BoardSectionNav`.

## Lacunas de teste

- Sem teste de emulador para `listQueue`/`reorderQueue`: **continua aberta**. O duplo de transação cobre
  a lógica; o emulador provaria a consulta e a disputa com o claim.
- Sem teste de `BoardRunnersSection`, `BoardSettingsLink` e do item de Configuração no `ProfileDropdown`:
  **continua aberta**.
- `useReorderRunnerQueue` sem teste de hook (otimismo e rollback): **continua aberta**.
- Nova: nenhum teste cobre a reordenação recusada por `VALIDATION_FAILED` acima de 200 ids no
  `runnerQueueRoutes.test.ts`. Baixa prioridade.

## Decisões em aberto

Nenhuma. O teto de 200 ids fica registrado em "Atenção"; não é decisão de produto para esta etapa.

## Gates

| gate | resultado |
|------|-----------|
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro (rodado de novo depois das correções) |
| typecheck de `@repo/kanban-contract`, `@repo/sdk`, `@repo/design-system`, `@repo/internationalization` | sem erro nos quatro |
| `pnpm check` | 1616 arquivos, sem erro (rodado de novo depois das correções) |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passam |

## Plano de commits

1. `refactor(app): compute runner queue row copy once and use page stack gap` — `apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/RunnerQueueClient.tsx`
2. `docs(features): fila-de-runners-hoje-eu review` — `docs/features/fila-de-runners-hoje-eu/review/review.md`, `docs/features/fila-de-runners-hoje-eu/STATE.md`

## Commits realizados

- `090a197e` refactor(app): compute runner queue row copy once and use page stack gap
- docs(features): fila-de-runners-hoje-eu review (este arquivo e o `STATE.md`)

Os dois foram enviados para `origin/feat/fila-de-runners-hoje-eu`. A etapa rodou no modo board, que
aprova o commit e o push pelo próprio disparo.

---

# Re-revisão após o /test (retrabalho 1, 2026-12-18)

Escopo: `git diff fdb57267..HEAD` (três testes novos do `/test` e o ajuste de `RunnerQueueRow.tsx`) mais as
duas correções desta passada. A revisão anterior, acima, continua valendo para o resto da feature.

## Branch

`feat/fila-de-runners-hoje-eu`, reutilizada. Quem nomeou foi o board; base `main`, já mergeada. O regex de
`git-commits.md` passou (`branch OK: feat/fila-de-runners-hoje-eu`).

## Veredito

Aprovado com correções, sem bloqueante. O defeito 1 do relatório (nome espremido a um caractere em 390 px)
some por construção: abaixo de `sm` a linha vira duas, e a primeira (alça, posição, nome, etapa, board)
não divide largura com o selo de status, o "Abrir" e as setas. A largura final só se confirma com a tela de
pé, então a re-medição em 390 px está na lista do `/test`.

## Achados

| sev. | onde | problema | ação |
|------|------|----------|------|
| 🟡 | `RunnerQueueRow.tsx:113` (no `HEAD`) | A segunda linha levava `pl-[3.25rem]`. Isso soma alça (16 px), espaço (12 px) e posição (24 px), mas falta o segundo espaço de 12 px: o recuo não alinhava com o nome (64 px) nem com a alça. Em 390 px ele ainda tirava 52 px de uma faixa de cerca de 332 px. Pela conta de largura (selo "Nova tentativa às 12:34" com uns 160 px, "Abrir" com 50 px, duas setas de 32 px, espaços de 8 px, uns 290 px no total), a linha do retry continuava jogando as setas para uma terceira linha, o mesmo sintoma que o relatório descreveu. | Corrigido: recuo removido. |
| 🟢 | `RunnerQueueRow.tsx:121` | Quando a segunda linha quebra, as setas caíam à esquerda, longe da posição que ocupam no desktop. | Corrigido: `ml-auto` no grupo das setas, que fica à direita na mesma linha ou na de baixo. No desktop o contêiner é `sm:shrink-0` e não sobra espaço, então nada muda lá. |
| 🟢 | `apps/api/__tests__/runnerQueueRoutes.test.ts:140` | O teste do teto usava o número 201 solto. Se `RUNNER_QUEUE_MAX` mudar, o teste deixa de provar o teto. | Corrigido: `RUNNER_QUEUE_MAX + 1`, importado de `@repo/kanban-contract`. |
| 🟡 | `RunnerQueueClient.tsx:52-66` | Defeito 2 do relatório: a linha mostra slug e chave da etapa, não título do card e nome da coluna. O handoff deixou de fora porque exige campo novo no DTO e leitura extra na API. | Não tratado aqui. Ver "Decisões em aberto". |

O que conferi e não mudou:

- Desktop: de `sm` para cima o `li` fica `sm:flex-row sm:items-center sm:gap-3`. O bloco do nome tem
  `flex-1 min-w-0` e o grupo da direita `sm:shrink-0`. A diferença visível é o espaço entre selo, "Abrir" e
  setas, que passou de 12 px para 8 px. O layout é só com `Navbar` no topo, sem barra lateral, então em
  640 px sobram uns 200 px para o bloco do nome mesmo com o selo mais longo ("Limite do Claude · volta às
  {time}").
- Arraste: `draggable` e os quatro handlers continuam no `li`. A alça é só ícone (`aria-hidden`); o arraste
  começa de qualquer ponto da linha, como antes. O `biome-ignore` segue na linha certa.
- Teclado e leitor de tela: a ordem do DOM continua "Abrir", seta para cima, seta para baixo. `aria-label`,
  `disabled` e o anúncio em `aria-live` (`RunnerQueueClient`) não foram tocados.
- Foco: os botões e o link são os mesmos componentes do design system, com o anel de foco deles.
- i18n: nenhuma string nova.
- Motion: o diff não tem animação. O único efeito é o `opacity-50` durante o arraste, que já existia, então
  os padrões da `review-animations` não se aplicam.
- Alvo de toque: as setas são `size="icon"` (32 px), acima dos 24 px da WCAG 2.5.8. Não mudou nesta rodada.

## Testes novos do /test

- `apps/api/__tests__/runnerQueueRoutes.test.ts`: o caso de 400 `VALIDATION_FAILED` acima do teto confere
  status, código e que o repositório não foi chamado. Só troquei o 201 pela constante.
- `apps/app/__tests__/useReorderRunnerQueue.test.tsx`: cobre o otimismo (cache reordenado antes de a
  promessa resolver, `runIds` enviados) e o rollback com alerta. O `invalidateQueries` do `onError` não
  dispara busca porque a query do teste não tem observador. Segue o padrão do repo (`vi.hoisted`,
  `await import` no topo, `as never` em fixture parcial).
- `apps/app/__tests__/boardSettingsLink.test.tsx`: confere `href` e nome acessível traduzido, lido do
  dicionário em vez de texto fixo.

Nenhum problema de correção nos três.

## Verificar no /test

1. Fila em 390 px, temas claro e escuro, com uma linha de cada status (`waiting`, `retry`, `usage_hold`) e
   uma retida. Esperado: nome e etapa inteiros ou truncados com reticências na primeira linha; selo e
   "Abrir" à esquerda da segunda; setas na direita da segunda linha. Só a linha de `usage_hold` pode jogar
   as setas para uma terceira linha, ainda à direita. Sem rolagem horizontal (`scrollWidth` igual a 390).
2. Mesma fila em 640 px e 1440 px: uma linha só, nome truncando antes de empurrar o grupo da direita.
3. Repetir em 390 px os três cliques em "Mover … para cima" e conferir o anúncio no `aria-live`.
4. Arraste por eventos em 390 px e no desktop, para confirmar que a reestruturação não mexeu no `drop`.

## Lacunas de teste

| lacuna | veredito |
|--------|----------|
| Sem teste de emulador para `listQueue`/`reorderQueue` | continua aberta, prioridade baixa |
| `BoardRunnersSection` e item "Configuração" do `ProfileDropdown` | continua aberta |
| `BoardSettingsLink` | fechada pelo `/test` |
| `useReorderRunnerQueue` | fechada pelo `/test` |
| Reordenação acima de 200 ids | fechada pelo `/test` |
| Layout da linha da fila | fora do alcance de teste de componente (jsdom não calcula largura); fica com a medição do `/test` |

## Decisões em aberto

- Defeito 2 (título do card e nome da coluna na fila). Muda o DTO `RunnerQueueItemDTO`, a montagem da fila
  na API e a linha. Recomendação: não segurar esta entrega por isso. A spec pede "nome da tarefa", e o slug
  identifica o card sem ambiguidade; registrar como continuação para um card próprio. Se o board preferir
  resolver agora, volta ao `/develop`.

## Gates

| gate | resultado |
|------|-----------|
| `pnpm check` | 1618 arquivos, sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter api test apiErrorCodes` | não rodado: nada de i18n mudou; o `/test` mediu 1 arquivo, 2 testes passam |

## Plano de commits (re-revisão)

1. `test(api): derive runner queue reorder limit from the contract`: `apps/api/__tests__/runnerQueueRoutes.test.ts`
2. `fix(app): keep runner queue row actions full width on mobile`: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/(components)/RunnerQueueRow.tsx`
3. `docs(features): fila-de-runners-hoje-eu review rework`: `docs/features/fila-de-runners-hoje-eu/review/review.md`, `docs/features/fila-de-runners-hoje-eu/STATE.md`

## Commits realizados (re-revisão)

- `d32e0943` test(api): derive runner queue reorder limit from the contract
- `d9e3569e` fix(app): keep runner queue row actions full width on mobile
- `docs(features): fila-de-runners-hoje-eu review rework`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/fila-de-runners-hoje-eu`. O defeito 2 segue como continuação: a revisão não devolveu o card ao `/develop` por ele, porque o `/test` o classificou como de severidade média e não como motivo do bloqueio.
