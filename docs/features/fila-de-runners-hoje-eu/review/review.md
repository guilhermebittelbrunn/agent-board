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
