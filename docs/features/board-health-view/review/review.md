# Revisão: Cards sem movimento na página Números

Escopo: `git diff origin/main...HEAD` em `feat/board-health-view`, mais a correção desta revisão, que está no working tree. `B` abaixo é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

Nada bloqueia nem pede reimplementação. A revisão corrigiu um erro de agrupamento.

## Branch

`feat/board-health-view`, nomeada pelo board e reutilizada, com base em `main`. Não é protegida e passa no regex de `git-commits.md`.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `B/(components)/stalledCardGroups.ts:34` | Card à espera do limite semanal do Claude caía em "Rodando". `pumpBoard` promove na hora a execução local que ainda espera o horário (`apps/api/(shared)/lib/orchestrator/orchestrator.ts:758`), e `promote` grava `state: "running"` com `phase: "waiting_runner"` (`run.repository.ts:1274`). A espera vai até 8 dias (`packages/kanban-contract/src/run.ts:106`), e o quadro mostra "Limite do Claude" no mesmo card. O mesmo vale para execução que espera vaga num runner ocupado. O plano (2.3) dizia que "Rodando" na lista só apareceria com execução travada, e isso não procede. | Corrigido: `running` com `cardTurn` igual a `waiting_runner` vai para "Na fila". |
| `packages/kanban-contract/src/stalledCards.ts:39` | Duas mudanças que o card registra não gravam nenhum dos instantes usados no cálculo. (1) Resposta a pergunta sem executor disponível: `answer` limpa `pendingAsk` e grava só `updatedAt` (`card-event.repository.ts:505`), e `resumeAfterAnswer` sai sem disparar (`orchestrator.ts:693`). (2) Escalada por checks da PR: passa o card para `waiting_input` sem `movedAt` (`pull-request-checks.ts:111`). O card respondido ou escalado hoje aparece como "há 5 dias". | Sem mudança. O card continua precisando de uma pessoa, e a correção pede um instante novo gravado pela API, que a spec deixa fora. Vai como sugestão. |

### 🟢 Sugestão / nit

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `packages/kanban-contract/src/stalledCards.ts:42` | O plano diz que `movedAt` marca todo disparo de etapa. "Continuar" não grava `movedAt` (`apps/api/(shared)/lib/orchestrator/decide.ts:283`). O card volta a contar como movido quando a execução é promovida, então o efeito só aparece se ela ficar presa na fila. | Sem mudança. |
| `B/(components)/StalledCards.tsx:162` | A coluna vem do `board.yml` sem tamanho máximo (`boardConfig.ts:127`) e fica num bloco `shrink-0`. Um nome muito longo espreme o título a partir de 640 px. | Sem mudança; medir no `/test`. |
| `B/(components)/StalledCards.tsx:119` | A mensagem de erro substitui o `<output>` e não é anunciada por leitor de tela, porque `LoadErrorState` não tem `role`. O componente é assim em todas as telas. | Sem mudança. |
| `B/(pages)/[id]/metrics/BoardMetricsClient.tsx:144` | Trocar o período e, antes de a navegação terminar, trocar o limite usa `searchParams` antigo nas duas URLs. Uma das trocas pode se perder. | Sem mudança; medir no `/test`. |

A `/code-review` nativa, no nível `low`, não devolveu achado.

### ✅ OK

- `movedAt` é gravado ao mover, disparar, descartar, reabrir e ao mudar de etapa no fim da execução. `lastRun.finishedAt` cobre fim, falha e parada, inclusive quando o card fica na mesma etapa. A reabertura zera `lastRun`, mas grava `movedAt`.
- `updatedAt` fora do cálculo procede: `pullRequestSnapshotChanged` compara `behindBy`, e reordenação, sincronização e fim de ciclo também gravam nele.
- Limite: `>=` com blocos de 24 h; 72 h exatas entram com "há 3 dias". Data futura ou ilegível fica fora.
- `?stalled=` ausente, vazio, com texto ou fora da lista vira 3. O valor só é comparado com a lista fechada; não chega à API nem ao HTML.
- A consulta traz todos os cards não apagados do board, sem paginação nem corte (`card.repository.ts:172`), incluindo Concluído e Descartados. O filtro de raia acontece no contrato. As leituras seguintes trazem só a diferença, e `mergeCardChanges` junta por slug.
- Estados: `isPending` cobre a espera da sessão, erro com lista em cache mantém a lista, e o vazio só aparece depois da leitura.
- i18n: nenhum texto solto; as chaves novas estão em `metrics.stalled`.
- `web-design-guidelines`, por leitura: `h2` e `h3` em ordem, seletor com nome acessível, link com foco visível, `<time>` com `dateTime`, números tabulares e estado na URL.
- `review-animations`: o diff não cria movimento. O `Skeleton` já usa `motion-safe`.
- Sem superfície de segurança: nenhum guard, rota, token ou regra mudou, e o título do card é texto escapado pelo React.
- O diff corresponde ao corte de MVP da spec.

## Correções aplicadas

- `B/(components)/stalledCardGroups.ts`: execução que nenhum runner pegou entra em "Na fila".

```ts
if (state === "running" && cardTurn(card) === "waiting_runner") {
    return "queued";
}
```

## Raio de impacto

- `useListBoardCards` só ganhou o campo `isPending`. Os outros consumidores (`BoardClient`, `NewCycleClient`, `DiscoveryDetailClient`, `CardColumnNav`, `BoardSearchDialog`) não o leem e não mudam.
- `FlowDeliveries` só passou a exportar `LINK_CLASS`.
- O export novo do contrato não colide com nome existente e só o app o usa. API e runner não mudam.
- A página Números passa a ler os cards e a fazer polling a cada 15 s enquanto houver etapa na fila ou rodando, como o quadro. Trocar o período agora preserva os outros parâmetros da URL.

## Verificar no `/test`

1. Card à espera do limite do Claude em "Na fila". Grave um card com `state: "running"`, `activeRunId: "r1"`, `activeRun: { id: "r1", phase: "waiting_runner", startedAt: <4 dias atrás>, notBefore: <2 dias à frente> }` e datas antigas. Ele deve sair em "Na fila". Com `phase: "running"`, em "Rodando".
2. Trocar o limite sem requisição. Com a aba de rede aberta, clique em 1, 7 e 14 dias; a lista e o botão marcado mudam, e a URL ganha `?stalled=`. Ao voltar para 3, o parâmetro sai.
3. Período e limite juntos. Abra com `?period=30&stalled=7` e troque os dois, devagar e depois em cliques seguidos. Registre se alguma troca se perde.
4. Abrir o card e voltar preserva `?period=` e `?stalled=`.
5. Erro só na seção. Faça `/boards/[id]/cards` responder 500; o app tenta mais uma vez antes de mostrar a mensagem, e as métricas continuam na tela. Com rede lenta, o texto de vazio não pode aparecer antes da resposta.
6. `updatedAt` recente não tira o card da lista. Grave um card em Aguardando PR com 5 dias e `updatedAt` de agora.
7. Light, dark, 390 px e 360 px, com título longo e nome de coluna longo; também a 640 px. Percorra o seletor com Tab e setas.

## Lacunas de teste

- Aberta, nova: `groupStalledCards` com `state: "running"` e `phase: "waiting_runner"` deve devolver `queued`. A fixture `activeRun` de `stalledCardFixtures.ts` só aceita `queued` e `running`.
- Aberta, do handoff: `useListBoardCards` devolvendo `isPending` com a sessão pendente.

## Decisões

| Decisão | Regra | Produto |
|---|---|---|
| Execução que nenhum runner pegou aparece em "Na fila", não em "Rodando". | `repo_pattern` (`cardTurn` e o selo do quadro já separam os dois casos) | sim |
| Resposta sem disparo e escalada por checks continuam sem contar como movimento. | `spec` (sem mudança na API) | sim |

Nenhuma decisão em aberto e nenhuma pendência de infraestrutura.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | passa, repetido depois da correção |
| `pnpm --filter @repo/kanban-contract typecheck` | passa |
| `pnpm --filter @repo/internationalization typecheck` | passa |
| `pnpm check` | 1738 arquivos, sem erro, repetido depois da correção |
| `pnpm --filter api test apiErrorCodes` | 2 testes passam |

Depois da correção rodaram só `stalledCardGroups`, `stalledCards` e `boardMetricsClient`: 16 testes passam. Nenhum deles cobre o caso `waiting_runner`. A suíte inteira do app fica para o `/test`.

## Plano de commits

1. `fix(app): group runs waiting for a runner under queued`
   - `B/(components)/stalledCardGroups.ts`
2. `docs(features): board-health-view review`
   - `docs/features/board-health-view/review/review.md`
   - `docs/features/board-health-view/STATE.md`

## Commits realizados

- `29f719be` fix(app): group runs waiting for a runner under queued
- `docs(features): board-health-view review`, com este arquivo e o `STATE.md`

O push dos dois para `origin/feat/board-health-view` fecha a etapa.
