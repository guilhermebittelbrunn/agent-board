# Revisão: ícone de quem age no selo de status e selo de ciclo nos cards pendentes

Escopo: `git diff origin/main...HEAD` (commits `683b5c6c`, `e1e2e7cf`, `f56e701b` e o merge `eff7caa1`) mais o
working tree com os três ajustes feitos depois do merge. Só `apps/app`, `packages/internationalization` e
documentação mudaram. Nenhum SDK, rota da API ou `error.code` novo.

## Branch

- `feat/melhorar-os-elementos-visuais-no`, reutilizada. O nome vem do `branchPattern` do board, que no modo
  board é quem nomeia a branch; não renomeei nem criei outra. Base: `origin/main`, já mesclada em `eff7caa1`.
- Regex de validação do nome: `branch OK: feat/melhorar-os-elementos-visuais-no` (forma sem `project`,
  aceita para mudança que cruza app e pacote).
- Índice vazio antes do plano de commits (`git diff --cached --stat` sem saída).

## Revisão

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

- `SpecDraftDetail.tsx:203` e `:213`: `draftStatus(card)` era calculado duas vezes no mesmo render, uma para
  o texto do selo e outra para o ícone. Passou a ser calculado uma vez em `status`. Corrigido.
- `CardNextStep.tsx:94`: o painel "Próximo passo" do detalhe do card continua com `ClockIcon` no tom
  `waiting`, que agora inclui `usage_limit` (`nextStepOf.ts:62`). Não é selo de status e a spec lista os
  lugares do ícone (colunas, modo lista, detalhe do card, detalhe do rascunho, tabela de progresso do
  ciclo); o selo do detalhe do card é o `CardTurnBadge` em `CardDetailClient.tsx:120`, que já tem o robô.
  Ficou como está. Se quiserem o mesmo vocabulário no painel, é outra tarefa.
- `useListBoardCycles.tsx`: `data ?? []` cria um array novo a cada render enquanto a consulta não tem dado,
  e o `useMemo` de `BoardClient.tsx:365` recalcula `pendingCycleBySlug` nesses renders. O custo é um laço
  vazio. Não mexi.

### ✅ OK

- Ajuste pós-merge 1, `turnActor.ts:8`: `usage_limit: "agent"`. O `Record<CardTurnStatus["kind"], …>`
  obriga a cobrir todo estado novo, então o typecheck pegaria a falta. A escolha bate com a decisão 1 da
  spec: no limite de uso a IA retoma sozinha e a pessoa só espera.
- Ajuste pós-merge 2, `CardTurnBadge.tsx:78`: o selo `usage_limit` troca `ClockIcon` por `TurnActorIcon`.
  Não sobrou import de `ClockIcon` no arquivo. O selo continua `warning` (amarelo), cor que a base escolheu;
  o robô é o que separa esse amarelo do "Sua vez", que leva a pessoa.
- Ajuste pós-merge 3, `useStageRunDialogsRunNow.test.tsx:23-28`: o mock de `useListBoardCycles` devolve
  `{ data: [] }`, a mesma forma que o hook devolve, e fica antes do `await import`, como pede a §5 do
  checklist.
- Outros lugares que a base trouxe: `CardRunControls.tsx:101` desenha o `CardTurnBadge`, então "Rodar
  agora" e "Cancelar espera" ficam ao lado de um selo que já tem ícone. Os selos de contagem
  (`CardRunControls.tsx:107` e `:115`, voltas de retrabalho e tentativas) não dizem de quem é a vez e ficam
  sem ícone. Nenhum outro ponto desenha `draftStatusBadge`, `CardStateBadge` ou `CardTurnBadge` sem o ícone
  (busca com `rg` nos três).
- `TurnActorIcon` é filho direto do `Badge`, então herda `[&>svg]:size-3` e a cor do texto do selo
  (`badge.tsx:7`); tem `aria-hidden` e `shrink-0`.
- Sem `<a>` dentro de `<a>`: no `BoardCardItem` o título é um `Link` irmão do `CycleBadge`, e o `Card` não é
  link. O mesmo vale para a linha do modo lista.
- `BoardClient.tsx:335` e `useStageRunDialogs.tsx:47` usam a mesma `queryKey` (`queryKeys.boards.cycles`),
  então o React Query faz uma leitura só por board. O polling de 15 s só liga com ciclo `queued` ou
  `running` (`cycleRefetch.ts`).
- O selo "Ciclo" do card que o ciclo já roda vem de `card.cycleId` (`cardCycleMark.ts`), não da lista de
  ciclos, então não depende da consulta nova para aparecer.
- i18n: as duas chaves novas (`board.card.cycleBadgePending`, `trigger.cyclePending`) estão no arquivo-folha
  `boards.ts`. Nenhuma string solta em JSX no diff.
- Comentários: os JSDoc novos explicam o papel da prop, sem citar o fluxo de agents.
- Corte de MVP da spec: os nove itens estão implementados. O único desvio é o `CycleQueueNotice` extraído
  como componente interno do `TriggerStageDialog`, que o handoff registra (complexidade cognitiva do Biome).

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx`:
  `const status = draftStatus(card)` reaproveitado no `draftStatusBadge` e no `TurnActorIcon`.

## Raio de impacto

Nenhum contrato público mudou. `BoardCardItem`, `BoardColumns`, `BoardListView` e `TriggerStageDialog`
ganharam props opcionais. O `BoardCardItem` tem um consumidor só (`BoardColumns.tsx:100`), e antes o selo
"Ciclo" saía de `card.cycleId` dentro dele; agora só aparece se o pai passar `cycleLink`, e o único pai
passa. O `CardStateBadge` ganhou ícone, o que muda também `CycleProgressTable.tsx:64`. O detalhe do card
(`CardDetailClient.tsx:648`) passa a ler a lista de ciclos através do `useStageRunDialogs`.

## Afirmações do handoff conferidas por leitura

- Item 5 (foco visível no selo de ciclo): o `Badge` com `asChild` repassa `focus-visible:ring-2
  focus-visible:ring-ring` ao `Link` (`badge.tsx:7`). O anel existe no código; falta ver o contraste dele.
- Item 6 (falha em `GET /boards/<id>/cycles`): `useListBoardCycles` devolve `[]` com erro, `BoardClient`
  ignora o `error` e o `QueryProvider` não tem `onError` global. O board carrega sem selo de pendente e sem
  aviso. Confirmado por leitura; o `/test` só precisa medir se tiver tempo.

## 👁 Verificar no `/test`

Em ordem de risco:

1. Selo "Ciclo · na fila" ao vivo, que sustenta a segunda metade da spec. Repro: ciclo com três specs e
   `concurrency: 1`; a primeira mostra "Ciclo" e as outras duas "Ciclo · na fila" desde a criação; quando a
   segunda começa, o selo troca para "Ciclo" em até um polling (15 s); pular um item ou parar o ciclo faz o
   selo sumir. Criar um segundo ciclo com o primeiro rodando também marca as specs dele.
2. Aviso no diálogo de disparo e disparo confirmado. Repro: arrastar para a primeira etapa uma spec
   pendente de ciclo; o aviso aparece; confirmar dispara a etapa. Repetir pelo menu "⋯" no celular e pelo
   "Rodar de novo" do detalhe do card.
3. Selo `usage_limit` com o robô (ajuste pós-merge, sem teste de componente). Repro: run com
   `waitsForUsageLimit: true` e `notBefore` no futuro; o selo amarelo mostra o robô e nenhum relógio.
4. Arrastar o card começando em cima do selo de ciclo não navega, e clicar no selo abre
   `/boards/<id>/cycles/<cycleId>`. O título do card usa o mesmo padrão (`Link` com `draggable={false}`).
5. Ícone e texto lado a lado em coluna estreita e em 375 px, com runner de nome com 40 ou mais caracteres:
   o ícone mantém 12 px e o texto trunca.
6. Contraste do ícone nos selos `neutral`, `info` e `warning` no tema escuro, e o anel de foco do selo de
   ciclo navegando por teclado.
7. Ícone no detalhe do rascunho e na tabela de progresso do ciclo.
8. Papel `viewer`: vê ícones e selos, segue o link do ciclo, não dispara.

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| `SpecDraftDetail` e `CycleProgressTable` sem teste de ícone (do handoff) | aberta |
| `BoardClient` sem teste da montagem de `cycleLinkOf` (do handoff) | aberta; as funções puras estão cobertas |
| Leitura de ciclos com erro sem teste (do handoff) | aberta, baixa prioridade; o comportamento foi confirmado por leitura |
| `usage_limit` sem caso em `turnActor.test.ts` e `cardTurnBadge.test.tsx` (nova, do merge) | aberta; um caso em cada fecha |

## Decisões tomadas sem você

- Manter o `ClockIcon` do `CardNextStep`: fora do corte da spec, que fala de selo de status.
- Commitar os três ajustes pós-merge junto com a correção desta revisão, em dois commits de `apps/app`:
  um para o estado `usage_limit` (`turnActor.ts` + `CardTurnBadge.tsx`) e outro para o mock do teste.

## Decisões em aberto

Nenhuma.

## Gates

- `pnpm --filter app typecheck`: sem erro.
- `pnpm check`: 1188 arquivos, nenhum ajuste.
- Cobertura do `apiErrors`: não rodada; nenhum `error.code` novo.
- Suíte de testes: não rodada nesta etapa. O orquestrador informou 1166 testes do app passando depois do
  merge; a correção desta revisão não muda comportamento.

## Plano de commits

1. `feat(app): show robot icon on the usage limit badge`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/turnActor.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTurnBadge.tsx`
2. `test(app): mock board cycles in the run now dialog test`
   - `apps/app/__tests__/useStageRunDialogsRunNow.test.tsx`
3. `refactor(app): compute draft status once in the draft detail`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx`
4. `docs(features): melhorar-os-elementos-visuais-no review`
   - `docs/features/melhorar-os-elementos-visuais-no/review/review.md`
   - `docs/features/melhorar-os-elementos-visuais-no/STATE.md`

Nenhum commit de `packages/internationalization` nesta etapa: o i18n já entrou em `683b5c6c`.

Commits realizados:

- `eff7caa1` merge de `origin/main` na branch, com o conflito de `useStageRunDialogs.tsx` resolvido (o `runNowMutation` da base e o `useListBoardCycles` da feature ficaram juntos).
- `91a1a550` feat(app): show robot icon on the usage limit badge
- `20812e9f` test(app): mock board cycles in the run now dialog test
- `d7e5a23f` refactor(app): compute draft status once in the draft detail
- Este registro sai no commit `docs(features): melhorar-os-elementos-visuais-no review`.

Os commits foram enviados ao remoto (`git push`) no fim da etapa, na branch do card.
