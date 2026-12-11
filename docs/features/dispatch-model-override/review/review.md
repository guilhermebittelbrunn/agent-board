# Revisão: modelo e esforço por disparo

Revisão por leitura de `git diff origin/main...HEAD` (43 arquivos), feita em modo board. Nenhum achado
bloqueante. Uma correção de documentação aplicada; o código segue como o `/develop` deixou.

## Branch

- `feat/dispatch-model-override`, reutilizada. No modo board quem nomeia a branch é o board, então ela não
  foi renomeada nem recriada. Já contém o merge de `origin/main`.
- Regex de validação do nome: passou (`branch OK: feat/dispatch-model-override`).

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

| `arquivo:linha` | Problema | Ação |
|-----------------|----------|------|
| `docs/board/DECISIONS.md:68-71` | O texto dizia que a tarefa agendada passa "o modelo da etapa" ao subagente. Com a troca por disparo, o que chega ao subagente é o modelo da run (`toStageDispatch` em `decide.ts` copia `run.model`/`run.effort`). A linha também passava de 110 colunas. | Corrigido. |
| `apps/app/.../TriggerStageDialog.tsx:255` | A classe `group` no `CollapsibleTrigger` não tem `group-*` correspondente; o giro do ícone usa `[&[data-state=open]>svg]`. | Mantido: inofensivo e fora do que vale uma edição. |
| `apps/app/.../TriggerStageDialog.tsx:199-200` | `"sonnet"`/`"medium"` repetem o padrão do contrato (`boardConfig.ts:116-117`) como fallback quando a etapa não é encontrada. Nesse caso a linha de detalhes nem aparece e o envio cai em `undefined`, então não muda comportamento. | Mantido. |
| `packages/internationalization/.../boards.ts:634` | Na nuvem a sessão principal continua no modelo do cadastro da tarefa e só os subagentes recebem a troca. O texto "Vale só para esta execução" não conta isso. É limitação conhecida (plano, D9) e está documentada em `DECISIONS.md`. | Registrado como decisão de produto, sem mudança de copy. |

### ✅ OK

- Autorização: o `POST .../runs` continua em `requireBoardApi("trigger")` (`runs/route.ts:28`). `model` e
  `effort` entram no mesmo corpo, então a troca exige exatamente o papel do disparo. Nenhuma outra rota
  aceita os campos.
- Validação na borda: `run.schema.ts:28-29` usa `modelAliasSchema` e `effortSchema` do contrato. Valor fora do
  enum cai em `VALIDATION_FAILED`. Não há `error.code` novo, e `apiErrors` não precisou de entrada.
- Contrato primeiro: `runModelChoiceSchema`, `resolveRunModel` e `inheritedModelOverride` estão em
  `@repo/kanban-contract` (`runModel.ts`). O app reaproveita os mesmos enums no formulário.
- Herança: `applyCompletion` (`run.repository.ts:873-876`) só repassa a troca em `retry` e `usage_limit`,
  pela mesma lista que o executor usa (`EXECUTOR_INHERITING_TRIGGERS`). `transition`, `rework`, `cycle` e
  gatilhos de PR recebem `null`. Em `answer`, `resumeAfterAnswer` (`orchestrator.ts:691`) herda só quando
  quem responde é quem disparou a run que perguntou, igual ao executor.
- Disparos automáticos no padrão da etapa: `pull-request-checks.ts`, `pull-request-actions.ts`,
  `pull-request-conflict.ts`, `cycle.ts`, `cycle-decisions.ts`, `card-discard.ts`, `discovery-accept.ts` e a
  rota de `drafts` chamam `triggerStage` sem `modelChoice`, e `resolveRunModel` devolve os valores da etapa com
  `override: null`.
- Runner e nuvem: os dois já leem da run. `runner-job.ts:28` copia `run.effort` para o job,
  `session.ts:149-152` passa `--model`/`--effort`, e `buildScheduledTaskFireText` põe os valores no texto do
  disparo. Nenhum dos dois precisa mudar.
- Documento antigo: `modelChoiceOrNull` no mapper lê run e evento sem o campo como `null`.
- Segurança (modo guidance): o único dado novo que chega ao agente é um valor de enum fechado, passado como
  argumento do `claude -p` e como campo JSON no texto da nuvem. Não há texto livre, token nem segredo novo.
- UI: os dois selects usam `HookFormSelect` com `label`; o gatilho do `Collapsible` é um botão do Radix com
  `aria-expanded`; o selo e o fato da run vêm do dicionário. O giro do chevron usa `transition-transform`,
  150 ms, `--ease-out`, dentro do padrão de `review-animations`. O conteúdo recolhido abre sem animação.
- Comentários: os JSDoc novos descrevem o campo e não citam o fluxo.

### Divergência da spec

- A tabela de impacto da spec cita as rotas `run-now`, `move` e reabertura. Nenhuma delas cria run com escolha
  de pessoa: `move` e `reopen` não chamam `triggerStage`, e `run-now` adianta uma run que já existe (e que já
  carrega o `modelOverride`). O único disparo de pessoa com diálogo é `POST .../runs`, que é onde a troca
  entrou. A spec estava imprecisa; a implementação cobre o corte de MVP.
- O risco "combinação inválida precisa de `error.code`" não virou código novo (decisão D2 do plano): a CLI
  aceita toda combinação de modelo e esforço.

## Correções aplicadas

- `docs/board/DECISIONS.md:68-71`: o parágrafo "Modelo e esforço" diz agora que os valores vêm da coluna ou da
  troca feita no disparo, que no runner valem para a sessão inteira e que na tarefa agendada só os subagentes
  recebem o modelo da execução. Linhas quebradas em até 110 colunas.

## Raio de impacto

- `RunDTO`, `CardRunDTO` e o evento `action` de `CardEventDTO` ganharam `modelOverride` obrigatório. Os
  consumidores compilam: `api`, `app`, `runner`, `e2e`, `@repo/kanban-contract` e `@repo/sdk` passaram no
  typecheck.
- `TriggerStageRequest` ganhou `model?` e `effort?`, opcionais. Cliente antigo continua válido.
- `NewRun` exige `modelOverride`; `discovery-start.ts` e `backlog-audit-start.ts` gravam `null`.

## Verificar no `/test`

1. Teste de emulador de retry (`orchestratorRuns.emulator.test.ts`, caso `silent-retry`): escrito, não
   executado (sem JDK 21 na máquina do `/develop`). Repro: `pnpm stack:run pnpm --filter api test:emulator orchestratorRuns`
   com JDK 21. Espera `modelOverride` `{ haiku, max }` nas runs `drag` e `retry`.
2. Herança em `usage_limit` contra o Firestore real: só há prova unitária (`runModel.test.ts`). Repro: no
   emulador, disparar com `opus`/`high`, encerrar com `usage_limited` e conferir a run `usage_limit` criada.
3. Diálogo de disparo, em claro, escuro e 390 px: seção recolhida por padrão, selects preenchidos com o padrão
   da etapa, linha "padrão da etapa: ..." só quando a escolha difere, selects empilhados em 390 px.
4. Sem piscada ao abrir: o reset do formulário roda num `useEffect` depois da montagem
   (`TriggerStageDialog.tsx:206`). Repro: numa etapa cujo padrão não é `sonnet`/`medium`, abrir o diálogo e
   conferir que a linha de modelo não mostra `sonnet · médio` nem a nota de padrão no primeiro quadro.
5. Reabrir o diálogo depois de trocar o modelo e cancelar: os selects devem voltar ao padrão da etapa.
6. Selo na linha do tempo e fato na aba Execuções, com o texto exato do dicionário. `GET .../runs` devolvendo
   `modelOverride`.
7. API: `viewer` recebe 403 no `POST .../runs` com `model`; `{"model":"gpt"}` recebe 400 `VALIDATION_FAILED`.
8. Runner real: o comando sai com `--model opus --effort high` (sinal de pronto da spec). Por leitura,
   `runner-job.ts:28` e `session.ts:149-152` fecham o caminho; sem runner, fica 🔒.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `StageRunDialogs` repassando `model`/`effort` à mutation (do handoff) | Aberta. Uma linha de repasse; baixo risco. |
| `useBoardCardCrud` montando o corpo do `POST` com `model`/`effort` (do handoff) | Aberta. Vale um teste de hook com o `apiClient` mockado conferindo que o campo some quando é `undefined`. |
| `applyCompletion` herdando em `usage_limit` | Aberta, coberta só pelo unitário do contrato e pelo item 2 acima. |

## Decisões tomadas sem você

- Corrigir o parágrafo de `DECISIONS.md` sem mexer na copy do diálogo. O texto do diálogo não está errado, e
  explicar a limitação da nuvem nele é decisão de produto.

## Decisões em aberto

- Copy do diálogo para execução na nuvem: avisar que a troca chega só aos subagentes? Recomendação: não mudar
  agora. A limitação é a mesma do padrão da etapa e está documentada.

## Gates

- `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk --filter=runner --filter=e2e`:
  6 de 6 tarefas passaram.
- `pnpm check`: 1523 arquivos, sem erro.
- Cobertura do `apiErrors`: não rodada. Não há `error.code` novo no diff nem nas correções.
- Suíte de testes: não rodada aqui (é do `/test`). O handoff registra api 2380, app 1802 e contrato 767
  testes passando.

## Plano de commits

1. `docs(board): note that scheduled tasks pass the run model to subagents`
   - `docs/board/DECISIONS.md`
2. `docs(features): dispatch-model-override`
   - `docs/features/dispatch-model-override/review/review.md`
   - `docs/features/dispatch-model-override/STATE.md`

## Commits realizados

- `f7c54fec` docs(board): note that scheduled tasks pass the run model to subagents
- `docs(features): dispatch-model-override`, com este arquivo e o `STATE.md`

Em modo board, os dois commits foram enviados para `origin/feat/dispatch-model-override` no fim da etapa.
