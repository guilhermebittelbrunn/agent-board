# Plano: escolher modelo e esforço ao disparar ou refazer uma etapa

- Spec: [`specs/features/dispatch-model-override.md`](../spec.md) (aprovada no board; o corte de MVP e o "Fora do corte" valem como decisão de produto)
- Branch: `feat/dispatch-model-override`
- Modo: board, sem ninguém no teclado. Nenhuma pergunta foi feita; as decisões estão em "Decisões tomadas sem você".
- Precedente seguido: `stage-executor-choice` (escolha do executor por disparo, `requestedExecutor`), que atravessa as mesmas camadas.

---

# Etapa 1: análise

## 1. Contexto

### Problema

Cada etapa tem modelo e esforço fixos no `.kanban/board.yml`: `model` com padrão `sonnet` e `effort` com padrão `medium` (`packages/kanban-contract/src/boardConfig.ts:116-117`, enums em `boardConfig.ts:71-72`). A run copia os dois da etapa no momento do disparo (`apps/api/(shared)/lib/orchestrator/decide.ts:139-171`, linhas `model: stage.model` e `effort: stage.effort`), e daí eles seguem para os dois executores:

- runner local: `toRunnerJob` copia `run.model` e `run.effort` (`apps/api/(shared)/lib/runner/runner-job.ts:27-28`) e o runner passa `--model` e `--effort` ao `claude -p` (`apps/runner/src/session.ts:149-152`);
- nuvem: `toStageDispatch` copia os mesmos campos da run (`apps/api/(shared)/lib/orchestrator/decide.ts:1042-1068`), `buildScheduledTaskFireText` põe `model` e `effort` no texto do disparo (`packages/kanban-contract/src/scheduledTask.ts:25-47`) e o prompt da tarefa agendada manda usar esse modelo e esforço nos subagentes (`scheduledTask.ts:50`, passo 3).

Para trocar o modelo de uma execução difícil, hoje a pessoa edita o `board.yml`, o que vale para todos os cards e passa por PR.

### Conferência dos caminhos citados na spec

| Citação da spec | Situação medida |
|-----------------|-----------------|
| `boardConfig.ts:116-117` | Confere |
| `session.ts:149-152` | Confere |
| `requestedExecutor.ts:3-5` | Confere |
| "rotas `run-now`, `move` e reabertura aceitam e gravam a troca" | Só uma rota dispara etapa a pedido de uma pessoa: `POST /boards/[id]/cards/[slug]/runs` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:27-78`). Ela atende o arraste para uma coluna, "Rodar de novo" e "Aprovar e seguir" (o gatilho sai de `decide.ts:122-124`). `run-now` só antecipa uma run que já está na fila esperando o horário (`apps/api/(shared)/lib/orchestrator/run-now.ts:12-60`), e essa run já tem o modelo dela. `move` não dispara etapa (`.../move/route.ts:22`: "entering a stage is the `runs` route"). A reabertura devolve o card parado (`.../reopen/route.ts:16`). Só a rota `runs` muda |
| "tarefa agendada da nuvem precisa aceitar modelo por disparo (conferir)" | Já aceita: o texto do disparo carrega `model` e `effort` da run (`scheduledTask.ts:41-42`). Nada muda na nuvem. A limitação que já existe continua: a sessão principal da tarefa roda no modelo do cadastro da tarefa e só os subagentes recebem o modelo da run (`docs/board/DECISIONS.md:68-69`) |

### Valor

Quem viu uma etapa voltar com retrabalho pode refazê-la com `opus` e esforço `high` só naquela execução, sem commit no `board.yml`. O caso oposto também passa a caber: rodar uma revisão simples com `haiku`.

### Corte de MVP (da spec)

1. O diálogo de disparo e o de refazer etapa mostram modelo e esforço, já preenchidos com os da etapa.
2. A troca vale só para aquela run; a run guarda o que foi usado, e a linha do tempo mostra quando difere do padrão.
3. A API valida contra os mesmos enums do contrato e exige o mesmo papel do disparo.
4. Ciclos e disparos automáticos (`pr_checks`, comentário de PR) continuam usando o padrão da etapa.

### Fora de escopo (da spec)

- Trocar o padrão da etapa pela tela do board: continua no `board.yml`.
- Escolher modelo por card para todas as etapas seguintes.
- Também fora (decisão deste plano, D2): validação de combinação modelo × esforço com `error.code` próprio. A CLI não falha com combinação sem suporte (ver 4.4).

### Apps impactados

`packages/kanban-contract` → `packages/sdk` → `apps/api` → `apps/app` → `packages/internationalization` → `docs/board/`. O `apps/runner` não muda: o job já leva `model` e `effort` da run.

### 1.1 Fontes

- A spec, com a recomendação da pergunta em aberto dela adotada (D1).
- https://code.claude.com/docs/en/model-config, lida em 2026-12-11, seção de níveis de esforço: `opus` resolve para Opus 5.5 em todo provedor e aceita os cinco níveis; na API da Anthropic, `sonnet` (Sonnet 5.5) e `haiku` (Haiku 5.5) também aceitam os cinco. "If you set a level the active model does not support, Claude Code falls back to the highest supported level at or below the one you set." Em outros provedores (Bedrock, por exemplo) `sonnet` e `haiku` podem resolver para modelos sem suporte a esforço; a página não diz que isso gera erro.
- Plano e entrega da `stage-executor-choice` (`docs/features/stage-executor-choice/`) como molde do caminho contrato → API → app.

## 2. Dados (Firestore)

### 2.1 Documento `run`

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `model` | `"opus" \| "sonnet" \| "haiku"` | o da etapa | não | já existe; passa a ser o escolhido no disparo quando houve troca |
| `effort` | `"low" \| ... \| "max"` | o da etapa | não | já existe; idem |
| `modelOverride` (novo) | `{ model, effort } \| null` | `null` | sim | marca a run cuja escolha difere do padrão da etapa **no momento do disparo**. Comparar `run.model` com o `board.yml` atual na hora de exibir erraria depois de uma mudança no arquivo. Documento antigo sem o campo é lido como `null` |

O campo é gravado inteiro por `newRunDocument` (`apps/api/(shared)/mappers/run.mapper.ts:107-130`) dentro da transação de `enqueueOnCard`, como os demais. Nenhum `update` parcial.

### 2.2 Documento `card_event` (evento `action`)

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `modelOverride` (novo) | `{ model, effort } \| null` | `null` | sim | a linha do tempo mostra a troca no evento da ação da pessoa, como já faz com o executor (`requestedExecutor`, `apps/api/(shared)/mappers/card-event.mapper.ts:82` e `:150`). `null` em toda ação sem troca e em todo outro tipo de evento |

O evento de ação expira em 180 dias (`appendPersonAction` grava `expiresAt: boardActivityExpiresAt(at)`, `apps/api/(shared)/repositories/card-event.repository.ts:269-278`; `BOARD_ACTIVITY_RETENTION_DAYS = 180` em `packages/kanban-contract/src/boardActivity.ts:12`). A run não expira, então a aba Execuções também mostra a troca (D8).

### 2.3 Consultas

Nenhuma nova. A lista de runs do card (`runRepository.listByCard`) e a linha do tempo já leem os documentos inteiros. Sem índice novo, sem limite do `BaseRepository` envolvido.

### 2.4 Dados existentes

Runs e eventos antigos não têm `modelOverride`. Os mappers leem ausência ou valor fora do schema como `null`. Sem migração.

## 3. Contrato

### `@repo/kanban-contract`

Arquivo novo `src/runModel.ts`, exportado no `index.ts`:

- `runModelChoiceSchema` (`{ model: modelAliasSchema, effort: effortSchema }`) e o tipo `RunModelChoice`;
- `resolveRunModel(stage, requested)`: devolve o modelo e o esforço da run e o `override` (`null` quando o resultado é igual ao da etapa);
- `inheritedModelOverride(trigger, previous)`: `retry` e `usage_limit` herdam a troca da run anterior; os demais gatilhos voltam ao padrão. Reaproveita `EXECUTOR_INHERITING_TRIGGERS` (`src/executorChoice.ts:37-40`), a mesma regra do executor.

### `@repo/sdk`

- `TriggerStageRequest` (`packages/sdk/src/types/board/run.ts:48-52`) ganha `model?` e `effort?`.
- `RunDTO` (`run.ts:19-46`) e `CardRunDTO` (`run.ts:72-91`) ganham `modelOverride: RunModelChoice | null`.
- O evento `action` de `CardEventDTO` (`packages/sdk/src/types/board/cardEvent.ts:99-103`) ganha `modelOverride: RunModelChoice | null`.
- A action `apiClient.boardCard.trigger` (`packages/sdk/src/actions/boardCard/action.ts:256-270`) não muda: ela já repassa o corpo tipado.

Quem quebra na compilação: fixtures que montam `RunDTO`, `CardRunDTO` ou evento `action` à mão (testes do app e da API). O campo é obrigatório no DTO para o TypeScript apontar todos.

## 4. API

### 4.1 Rota e guard

`POST /boards/[id]/cards/[slug]/runs`, guard `requireBoardApi("trigger")` (`route.ts:27-28`), que exige o papel `operator` ou acima (`canTriggerStages`, `packages/kanban-contract/src/roles.ts:47-49`) limitado pela permissão no GitHub. Não muda: quem pode disparar pode trocar o modelo (D1). Nenhum outro chamador de `triggerStage` passa a troca:

| Chamador | Gatilho | Recebe a troca? |
|----------|---------|-----------------|
| `runs/route.ts:54` | `drag`, `rerun`, `approve` | sim, do corpo |
| `resumeAfterAnswer` (`orchestrator.ts:647-690`) | `answer` | herda a da run que perguntou, quando quem responde é quem disparou (como o executor em `orchestrator.ts:667-671`) |
| conclusão da run (`run.repository.ts:860-873`) | `retry`, `usage_limit` | herda (`inheritedModelOverride`) |
| conclusão da run | `transition` (próxima etapa, retrabalho) | não |
| `cycle.ts:209-216`, `cycle-decisions.ts:154` | `cycle` | não |
| `pull-request-checks.ts:152`, `pull-request-actions.ts:226`, `pull-request-conflict.ts:94` e o comentário de PR | `pr_checks`, `pr_conflict`, `pr_comment` | não |
| `drafts/route.ts:85`, `discovery-accept.ts:118`, `card-discard.ts:68` | `drag`, `discard` | não |

O padrão ("não") sai de graça: o parâmetro é opcional em `triggerStage` e ausente vale o modelo da etapa.

### 4.2 Validação (Zod)

`triggerStageSchema` (`apps/api/(shared)/validation/run.schema.ts:22-26`) ganha `model: modelAliasSchema.optional()` e `effort: effortSchema.optional()`. Valor fora do enum, `null` ou tipo errado → `400 VALIDATION_FAILED`, o mesmo código de hoje.

### 4.3 Persistência

- `newRunFor` (`decide.ts:139-171`) recebe `modelChoice?: Partial<RunModelChoice> | null` e usa `resolveRunModel(stage, modelChoice)`.
- `planTrigger` (`decide.ts:216-275`) e `triggerStage` (`orchestrator.ts:99-130`) repassam `modelChoice`.
- `RunRecord`, `NewRun`, `toDTO`, `toRunDTO` e `toCardRunDTO` (`run.mapper.ts:31-60`, `:86-106`, `:186-230`, `:265-300`) ganham `modelOverride`.
- `recordCardAction` (`apps/api/(shared)/lib/activity-log.ts:28-47`) aceita `modelOverride` no `detail`; `CardEventDocument`, `CardEventWrite`, `cardEventDocument` e a leitura do evento `action` (`card-event.mapper.ts:70-160`, `:362-369`) ganham o campo.

### 4.4 Erros

Nenhum `error.code` novo. Combinação modelo × esforço não é validada além dos enums (D2): na API da Anthropic, que é o que o runner e a tarefa agendada usam com a assinatura, os três apelidos aceitam os cinco níveis, e a CLI rebaixa o nível sem suporte em vez de falhar (fonte em 1.1). O `board.yml` também aceita qualquer combinação hoje (`boardConfig.ts:116-117`, sem `refine`). Criar um erro só para o disparo deixaria o disparo mais restrito que o arquivo.

| Situação | Resposta |
|----------|----------|
| `model` ou `effort` fora do enum | `400 VALIDATION_FAILED` |
| `viewer` ou sem acesso | `403` do guard, antes de ler o corpo |
| demais (`CARD_RUN_ACTIVE`, `CARD_STAGE_OUT_OF_ORDER`, `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, ...) | iguais aos de hoje |

## 5. Front-end (`apps/app`)

### 5.1 Rotas

Nenhuma rota nova. Os diálogos de disparo, de "Rodar de novo" e de "Aprovar e seguir" são o mesmo componente, `TriggerStageDialog` (`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx:248-423`), montado por `StageRunDialogs` (`.../StageRunDialogs.tsx:72-203`) no board e no detalhe do card.

### 5.2 Dados

- `TriggerCardInput` e `triggerMutation` (`.../(hooks)/useBoardCardCrud.tsx:22-27`, `:184-196`) passam `model` e `effort` quando vierem preenchidos.
- Sem `queryKey` nova. Depois do disparo, `refreshEvents` já invalida a linha do tempo (`useBoardCardCrud.tsx:178-182`); a lista de runs tem a própria query (`useListCardRuns`).

### 5.3 Formulário

Tela · diálogo de disparo ou de refazer etapa · o objeto principal é a execução que vai começar · estados: carregando (só o seletor de executor carrega, com o `Skeleton` que já existe; modelo e esforço vêm do `board.config` já carregado), vazio (não se aplica), erro (o `onError` da mutation que já existe; `VALIDATION_FAILED` só aparece com o corpo forjado), cheio (os dois selects preenchidos com os da etapa).

- O formulário RHF do diálogo, que hoje só tem `feedback`, ganha `model` e `effort`. Schema novo `buildTriggerStageSchema(dictionary)` em `(validations)/cardEventSchemas.ts`, estendendo o de `feedback` (`cardEventSchemas.ts:98-110`) com `modelAliasSchema` e `effortSchema` do contrato.
- Ao abrir o diálogo, `reset({ feedback: "", model: stage.model, effort: stage.effort })`. Hoje o `reset` só roda no fechamento (`TriggerStageDialog.tsx:266-270`).
- Os dois campos ficam num `Collapsible` fechado, com o gatilho "Trocar modelo e esforço" (botão `ghost`, mesmo padrão de `RunnerRegistrationPanel.tsx:160-175`). Quem não quer trocar confirma com um clique, como hoje (D6).
- Campos: `model` → `HookFormSelect` com `opus`, `sonnet`, `haiku` (o rótulo é o próprio apelido, como a linha "Modelo e esforço" já mostra em `TriggerStageDialog.tsx:116`); `effort` → `HookFormSelect` com os rótulos de `boardsDictionary.effort` (`packages/internationalization/translations/apps/app/pages/common/boards.ts:1579-1585`). Grade `grid gap-3 sm:grid-cols-2`.
- A linha "Modelo e esforço" da caixa de detalhes (`runDetails`, `TriggerStageDialog.tsx:101-132`) passa a mostrar a escolha atual (`useWatch`) e, quando ela difere da etapa, o texto "padrão da etapa: sonnet · médio" em `text-muted-foreground`.
- No envio, `onConfirm` recebe `model` e `effort` só quando diferem dos da etapa. Sem troca, o corpo do `POST` fica igual ao de hoje.
- O `Collapsible` vive dentro do `DialogContent`, que desmonta ao fechar; ele reabre fechado no próximo disparo sem estado extra.

### 5.4 Exibição da troca

- Linha do tempo: o evento `action` hoje não tem corpo (`CardEventItem.tsx:263-266` devolve `null`). Com `modelOverride`, o corpo vira um `Badge variant="outline"` com "opus · esforço alto, fora do padrão da etapa". O cabeçalho continua o mesmo ("{login} rodou a etapa de novo", com ou sem executor).
- Aba Execuções: `RunSummary` (`CardRuns.tsx:47-58`) acrescenta aos fatos "opus · esforço alto (trocado no disparo)" quando `run.modelOverride !== null`. Cobre o `retry` e o `answer`, que herdam a troca e não geram evento de ação.

### 5.5 Motion

Nenhuma animação nova além da abertura do `Collapsible` do design system. Sem auditoria de motion.

## 6. i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
trigger: {
    // ...existente
    modelChoice: {
        toggle: "Trocar modelo e esforço",
        model: "Modelo",
        effort: "Esforço",
        hint: "Vale só para esta execução. O padrão da etapa continua no board.yml.",
        stageDefault: "padrão da etapa: {model} · {effort}",
    },
},
cardDetail: {
    runs: {
        // ...existente
        modelOverride: "{model} · esforço {effort} (trocado no disparo)",
    },
    timeline: {
        // ...existente
        modelOverride: "{model} · esforço {effort}, fora do padrão da etapa",
    },
},
```

`{effort}` é preenchido com `boardsDictionary.effort[...]`. Nenhuma entrada nova em `apiErrors`.

## 7. Autorização e segurança

- Mesmo guard do disparo (`requireBoardApi("trigger")`, papel efetivo `operator`+). `viewer` não vê os diálogos e a API recusa antes de ler o corpo.
- O corpo só aceita valores dos enums do contrato. Nenhum texto livre chega ao `claude -p` nem ao texto do disparo da nuvem: `--model` e `--effort` recebem um dos valores fixos.
- Custo: a troca é por run e não muda o board (decisão de custo em `docs/board/DECISIONS.md`, "Quanto custa rodar"). O board não mostra valor nem teto de gasto (`DECISIONS.md:129`).
- `firestore.rules`: não se aplica; `run` e `card_event` só são escritos pela API (Admin SDK).

## 8. Testes

Nível mais barato que prova cada comportamento.

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| função pura (contrato) | `packages/kanban-contract/__tests__/runModel.test.ts` (novo) | `resolveRunModel`: nada pedido → da etapa e `override` `null`; pedido igual ao da etapa → `null`; só `effort` → modelo da etapa e `override` preenchido; os dois. `inheritedModelOverride`: `retry` e `usage_limit` herdam; `drag`, `transition`, `cycle`, `pr_checks`, `pr_comment` voltam a `null` |
| função pura (API) | `apps/api/__tests__/orchestratorDecide.test.ts` | `newRunFor` e `planTrigger` com `modelChoice` gravam `model`, `effort` e `modelOverride`; sem `modelChoice` e com gatilho `cycle` ficam no padrão |
| mapper | `apps/api/__tests__/runMapper.test.ts` | documento sem o campo → `null`; valor fora do enum → `null`; `toRunDTO` e `toCardRunDTO` levam o campo |
| mapper | `apps/api/__tests__/cardEventMapper.test.ts` | evento `action` com e sem `modelOverride` |
| helper | `apps/api/__tests__/activityLog.test.ts` | `recordCardAction` grava `modelOverride` |
| rota (com `vi.mock`) | `apps/api/__tests__/cardRunsRoutes.test.ts` | repassa `model`/`effort` ao `triggerStage`; `model: "gpt"` e `effort: null` → `400 VALIDATION_FAILED` sem chamar o orquestrador; `viewer` com `model` → `403` antes de tudo; a ação registrada leva o `modelOverride` da run |
| função (com `vi.mock`) | `apps/api/__tests__/orchestratorResumeAfterAnswer.test.ts` | quem disparou responde → herda a troca; outra pessoa responde → padrão |
| emulador | `apps/api/__tests__/orchestratorRuns.emulator.test.ts`, no caso de retry que já existe (linha 535) | a herança no `retry` sai da transação de `applyCompletion` (`run.repository.ts:860-873`), que só roda contra o Firestore. O teste unitário de `inheritedModelOverride` não prova que o repositório chama o helper |
| componente | `apps/app/__tests__/triggerStageDialog.test.tsx` | campos fechados no `Collapsible` e preenchidos com a etapa; trocar → `onConfirm` recebe `model`/`effort`; sem troca → `undefined`; a linha "Modelo e esforço" mostra a escolha e o padrão |
| componente | `apps/app/__tests__/stageRunDialogs.test.tsx` | a mutation recebe `model`/`effort` do diálogo |
| componente | `apps/app/__tests__/cardEventItemAction.test.tsx` | o selo aparece com `modelOverride` e some sem ele |
| componente | `apps/app/__tests__/cardRuns.test.tsx` | o fato da troca aparece só na run com `modelOverride` |

O `apps/runner` não ganha teste: `buildAgentArgs` já repassa `job.model`/`job.effort` e o job já vem da run. O texto do disparo da nuvem também já é coberto por `packages/kanban-contract/__tests__/scheduledTask.test.ts`.

## 9. O que o `/test` percorre

Tema claro, escuro e mobile 390 px, com o executor `fake` no emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`):

1. **Refazer com troca.** Card em uma coluna de etapa com run encerrada → "Rodar de novo" → abrir "Trocar modelo e esforço" → `opus` e "alto" → confirmar. Medir: a caixa de detalhes mostrou "opus · alto" e "padrão da etapa: ..." antes de confirmar; a linha do tempo mostra o selo no evento da ação; a aba Execuções mostra o fato na run nova; `GET .../runs` traz `modelOverride: { "model": "opus", "effort": "high" }`.
2. **Disparo sem troca.** Arrastar outro card para uma etapa e confirmar sem abrir o `Collapsible`. Sem selo, sem fato; `modelOverride: null`.
3. **Troca igual ao padrão.** Abrir, escolher os mesmos valores da etapa, confirmar. Sem selo.
4. **Aprovar e seguir.** Os campos também aparecem e a troca vale para a etapa aprovada.
5. **Ciclo.** Rodar um ciclo com o card: as runs do ciclo ficam com `modelOverride: null`.
6. **Viewer.** Entrar como `viewer`: sem diálogo; `POST .../runs` com `model` → `403`.
7. **Valor inválido.** `POST .../runs` com `"model": "gpt"` → `400 VALIDATION_FAILED`.

🔒 Sem infra real: o comando do runner local com `--model opus --effort high` (o "sinal de pronto" da spec) depende de um runner registrado e do `claude` instalado. Se houver runner local na máquina do `/test`, conferir no log do runner; senão, fica provado por leitura: `runner-job.ts:27-28` → `session.ts:149-152`. A nuvem real fica igualmente 🔒.

## 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Campos de modelo e esforço no diálogo**
  O diálogo de disparo, o de "Rodar de novo" e o de "Aprovar e seguir" têm a seção "Trocar modelo e esforço", fechada ao abrir, com os selects de modelo (`opus`, `sonnet`, `haiku`) e de esforço (baixo, médio, alto, muito alto, máximo). Os dois vêm preenchidos com os valores da etapa no `board.yml`, e confirmar sem abrir a seção dispara como hoje.

- [ ] **A caixa de detalhes reflete a escolha**
  A linha "Modelo e esforço" mostra o que vai rodar. Quando a escolha difere da etapa, ela mostra também "padrão da etapa: <modelo> · <esforço>"; voltando aos valores da etapa, o texto some.

- [ ] **A troca vale só para aquela run**
  Disparar com `opus` e "alto" cria uma run com `model: "opus"`, `effort: "high"` e `modelOverride` preenchido. O `board.yml` e a próxima etapa do card não mudam: a etapa seguinte, o retrabalho e um novo disparo sem troca usam o padrão.

- [ ] **Escolha igual ao padrão não conta como troca**
  Escolher exatamente os valores da etapa grava `modelOverride: null` e não gera selo. A API compara com a configuração da etapa no momento do disparo.

- [ ] **Retentativa e retomada mantêm a troca**
  Uma retentativa automática (`retry`) e a espera pelo limite de uso (`usage_limit`) herdam a troca da run anterior. A retomada depois de responder perguntas (`answer`) herda quando quem responde é quem disparou; outra pessoa respondendo volta ao padrão.

- [ ] **Linha do tempo mostra a troca**
  O evento da ação ("{login} rodou a etapa de novo", com ou sem executor) ganha o selo "<modelo> · esforço <esforço>, fora do padrão da etapa" quando houve troca. Ações sem troca ficam como hoje, sem corpo.

- [ ] **Aba Execuções mostra a troca**
  A run com troca mostra "<modelo> · esforço <esforço> (trocado no disparo)" entre os fatos, inclusive nas runs de `retry` e `answer` que herdaram a troca. Runs antigas, sem o campo, aparecem como antes.

- [ ] **Validação na API**
  `model` ou `effort` fora dos enums do contrato, `null` ou de outro tipo respondem `400 VALIDATION_FAILED`, e nenhuma run é criada. Qualquer combinação válida de modelo e esforço é aceita, como no `board.yml`.

- [ ] **Mesmo papel do disparo**
  `operator`, `maintainer` e `owner` com permissão no repositório podem trocar. `viewer` não vê o diálogo, e a API recusa `POST .../runs` com `model` antes de ler o corpo.

- [ ] **Ciclos e disparos automáticos usam o padrão**
  Runs com gatilho `cycle`, `pr_checks`, `pr_conflict`, `pr_comment`, `transition`, a escrita de rascunho e o registro de descarte têm `modelOverride: null` e o modelo da etapa.

- [ ] **Executores recebem o modelo da run**
  O job do runner local leva o `model` e o `effort` da run e o `claude -p` recebe `--model` e `--effort` com esses valores. Na nuvem, o texto do disparo leva os mesmos valores nos campos `model` e `effort`.

- [ ] **Tema e responsivo**
  A seção, os selects e o selo ficam legíveis em claro e escuro e não estouram a largura do diálogo em 390 px; em telas estreitas os dois selects empilham.

---

# Etapa 2: blueprint técnico

## 10.1 Contrato (`packages/kanban-contract`)

`src/runModel.ts` (novo):

```ts
import { z } from "zod";
import { effortSchema, modelAliasSchema, type StageConfig } from "./boardConfig";
import { EXECUTOR_INHERITING_TRIGGERS } from "./executorChoice";
import type { RunTrigger } from "./run";

export const runModelChoiceSchema = z.object({
    model: modelAliasSchema,
    effort: effortSchema,
});
export type RunModelChoice = z.infer<typeof runModelChoiceSchema>;

/** `override` is `null` when the run ends up with the stage's own model and effort. */
export function resolveRunModel(
    stage: Pick<StageConfig, "model" | "effort">,
    requested: Partial<RunModelChoice> | null | undefined
): RunModelChoice & { override: RunModelChoice | null } {
    const model = requested?.model ?? stage.model;
    const effort = requested?.effort ?? stage.effort;
    const differs = model !== stage.model || effort !== stage.effort;
    return { model, effort, override: differs ? { model, effort } : null };
}

export function inheritedModelOverride(
    trigger: RunTrigger,
    previous: RunModelChoice | null
): RunModelChoice | null {
    return EXECUTOR_INHERITING_TRIGGERS.includes(trigger) ? previous : null;
}
```

`src/index.ts`: `export * from "./runModel";`.

## 10.2 SDK (`packages/sdk`)

```diff
 // src/types/board/run.ts
 export type RunDTO = {
     ...
     requestedExecutor: RequestedExecutor;
+    /** What the person chose when it differs from the stage; `null` when the run uses the stage's model and effort. */
+    modelOverride: RunModelChoice | null;
     ...
 };

 export type TriggerStageRequest = {
     stageKey: string;
     feedback?: string;
     requestedExecutor?: RequestedExecutor;
+    model?: RunModelChoice["model"];
+    effort?: RunModelChoice["effort"];
 };

 export type CardRunDTO = {
     ...
     requestedExecutor: RequestedExecutor;
+    modelOverride: RunModelChoice | null;
     ...
 };

 // src/types/board/cardEvent.ts
     | (CardEventBase & {
           type: "action";
           action: CardAction;
           requestedExecutor: Exclude<RequestedExecutor, "auto"> | null;
+          /** The model and effort the person picked when they differ from the stage; `null` otherwise. */
+          modelOverride: RunModelChoice | null;
       })
```

## 10.3 API (`apps/api`)

### `(shared)/validation/run.schema.ts`

```diff
 const triggerStageSchema = z.object({
     stageKey: z.string().regex(STAGE_KEY),
     feedback: stageFeedbackSchema.optional(),
     requestedExecutor: requestedExecutorSchema.default("auto"),
+    model: modelAliasSchema.optional(),
+    effort: effortSchema.optional(),
 });
```

### `app/(routes)/boards/[id]/cards/[slug]/runs/route.ts`

```diff
         const result = await triggerStage({
             board: ctx.board,
             slug: ctx.params.slug,
             stageKey: parsed.value.stageKey,
             by: { userId: ctx.profile.id, login: ctx.member.login },
             feedback: parsed.value.feedback || null,
             requestedExecutor,
+            modelChoice: { model: parsed.value.model, effort: parsed.value.effort },
         });
 ...
             await recordCardAction(ctx, result.card, action, {
                 requestedExecutor: result.run.requestedExecutor,
+                modelOverride: result.run.modelOverride,
             });
```

Exemplo de corpo e resposta:

```json
// POST /boards/b1/cards/login-page/runs
{ "stageKey": "develop", "feedback": "quebrar em duas fatias", "model": "opus", "effort": "high" }

// 201
{
  "data": {
    "card": { "slug": "login-page", "stageKey": "develop", "state": "queued", "...": "..." },
    "run": {
      "id": "r9", "stageKey": "develop", "command": "/develop",
      "model": "opus", "effort": "high",
      "modelOverride": { "model": "opus", "effort": "high" },
      "trigger": "rerun", "requestedExecutor": "auto", "status": "queued", "...": "..."
    }
  }
}
```

### `(shared)/lib/orchestrator/orchestrator.ts`

```diff
 export async function triggerStage(input: {
     ...
     requestedExecutor?: RequestedExecutor;
+    modelChoice?: Partial<RunModelChoice> | null;
     ...
 }) {
     ...
             planTrigger(card, {
                 ...
                 requestedExecutor: input.requestedExecutor,
+                modelChoice: input.modelChoice,
                 discard: input.discard,
             }),

 // resumeAfterAnswer
-    const requested =
-        asked !== null && asked.triggeredBy.userId === input.by.userId
-            ? asked.requestedExecutor
-            : "auto";
+    const sameAsker =
+        asked !== null && asked.triggeredBy.userId === input.by.userId;
+    const requested = sameAsker ? asked.requestedExecutor : "auto";
     ...
     await triggerStage({
         ...
         requestedExecutor: requested,
+        modelChoice: sameAsker ? asked.modelOverride : null,
     });
```

### `(shared)/lib/orchestrator/decide.ts`

```diff
 export function newRunFor(input: {
     ...
     requestedExecutor: RequestedExecutor;
+    modelChoice?: Partial<RunModelChoice> | null;
     command?: string;
 }): NewRun {
     const { card, stage } = input;
+    const chosen = resolveRunModel(stage, input.modelChoice);
     return {
         ...
-        model: stage.model,
-        effort: stage.effort,
+        model: chosen.model,
+        effort: chosen.effort,
+        modelOverride: chosen.override,
         ...
     };
 }

 export function planTrigger(card, input: {
     ...
     requestedExecutor?: RequestedExecutor;
+    modelChoice?: Partial<RunModelChoice> | null;
     ...
 }) {
     ...
         run: newRunFor({
             ...
             requestedExecutor: input.requestedExecutor ?? "auto",
+            modelChoice: input.modelChoice,
         }),
```

### `(shared)/repositories/run.repository.ts` (`applyCompletion`, linhas 860-873)

```diff
                     newRunFor({
                         ...
                         requestedExecutor: nextRequestedExecutor({ ... }),
+                        modelChoice: inheritedModelOverride(
+                            next.trigger,
+                            run.modelOverride
+                        ),
                         command: next.command,
                     }),
```

### `(shared)/mappers/run.mapper.ts`

```diff
 export type RunRecord = {
     ...
     requestedExecutor: RequestedExecutor;
+    modelOverride: RunModelChoice | null;
     ...
 };
 export type NewRun = Pick<RunRecord, ... | "requestedExecutor"
+    | "modelOverride"
 >;

 // toDTO
+            modelOverride: modelChoiceOrNull(record.modelOverride),

 // toRunDTO e toCardRunDTO
+        modelOverride: run.modelOverride,

+const modelChoiceOrNull = (value: unknown): RunModelChoice | null => {
+    const parsed = runModelChoiceSchema.safeParse(value);
+    return parsed.success ? parsed.data : null;
+};
```

O helper `modelChoiceOrNull` fica no `run.mapper.ts` e é importado pelo `card-event.mapper.ts`.

### `(shared)/mappers/card-event.mapper.ts` e `(shared)/lib/activity-log.ts`

```diff
 // CardEventDocument
     requestedExecutor: "local" | "cloud" | null;
+    modelOverride: RunModelChoice | null;
 // CardEventWrite: + "modelOverride" no Pick
 // cardEventDocument
         requestedExecutor: write.requestedExecutor ?? null,
+        modelOverride: write.modelOverride ?? null,
 // leitura do "action"
                     requestedExecutor: asRequestedExecutor(row.requestedExecutor),
+                    modelOverride: modelChoiceOrNull(row.modelOverride),

 // activity-log.ts
 export async function recordCardAction(
     actor: Actor,
     card: ...,
     action: CardAction,
-    detail?: { requestedExecutor: RequestedExecutor }
+    detail?: {
+        requestedExecutor: RequestedExecutor;
+        modelOverride: RunModelChoice | null;
+    }
 ) {
     ...
             requestedExecutor: ...,
+            modelOverride: detail?.modelOverride ?? null,
```

### Tabela de erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `VALIDATION_FAILED` | 400 | `model`/`effort` fora do enum, `null` ou tipo errado (já existe) |

Nenhum código novo; nenhuma entrada nova em `apiErrors`.

## 10.4 App (`apps/app`)

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

```
(validations)/cardEventSchemas.ts     + buildTriggerStageSchema, TriggerStageFormValues
(components)/TriggerStageDialog.tsx   form com model/effort, Collapsible, linha de detalhes, onConfirm
(components)/StageRunDialogs.tsx      confirmTrigger repassa model/effort
(hooks)/useBoardCardCrud.tsx          TriggerCardInput + corpo do trigger
(components)/CardEventItem.tsx        corpo do "action" com o selo
(components)/CardRuns.tsx             fato da troca no RunSummary
```

Pseudo-diffs:

```diff
 // (validations)/cardEventSchemas.ts
+export type TriggerStageFormValues = StageFeedbackFormValues & RunModelChoice;
+
+export function buildTriggerStageSchema(dictionary: Dictionary) {
+    return buildStageFeedbackSchema(dictionary).extend({
+        model: modelAliasSchema,
+        effort: effortSchema,
+    });
+}

 // (components)/TriggerStageDialog.tsx
 export type TriggerRequest = {
     card: CardDTO;
     stageKey: string;
     kind: TriggerKind;
     feedback?: string;
+    model?: RunModelChoice["model"];
+    effort?: RunModelChoice["effort"];
 };

-    useEffect(() => {
-        if (request === null) {
-            reset({ feedback: "" });
-        }
-    }, [request, reset]);
+    const stageModel = stage?.model ?? "sonnet";
+    const stageEffort = stage?.effort ?? "medium";
+    useEffect(() => {
+        reset({ feedback: "", model: stageModel, effort: stageEffort });
+    }, [request, stageModel, stageEffort, reset]);

     const submit = (values: TriggerStageFormValues) => {
         if (request && stage) {
             onConfirm(
                 {
                     ...request,
                     feedback: ...,
+                    model: values.model === stage.model ? undefined : values.model,
+                    effort: values.effort === stage.effort ? undefined : values.effort,
                 },
                 showsPicker ? requestedExecutor : "auto"
             );
         }
     };

+    <ModelChoiceSection boardsDictionary={boardsDictionary} />   // Collapsible + 2 HookFormSelect, antes do ExecutorSection
```

Os valores padrão do `reset` usam o `stage` encontrado por `findStageConfig`. O desenvolvedor deve calcular `stage` antes do efeito; hoje ele é calculado depois de `submit` (`TriggerStageDialog.tsx:288-291`). O efeito depende de valores primitivos e do `request`, para um refetch do board com o diálogo aberto não apagar a escolha da pessoa.

```diff
 // (components)/StageRunDialogs.tsx
             {
                 card: request.card,
                 stageKey: request.stageKey,
                 feedback: request.feedback,
                 requestedExecutor: chosen,
+                model: request.model,
+                effort: request.effort,
             },

 // (hooks)/useBoardCardCrud.tsx
 export type TriggerCardInput = {
     ...
+    model?: RunModelChoice["model"];
+    effort?: RunModelChoice["effort"];
 };
             apiClient.boardCard.trigger(boardId, card.slug, {
                 stageKey,
                 ...(feedback ? { feedback } : {}),
                 requestedExecutor,
+                ...(model ? { model } : {}),
+                ...(effort ? { effort } : {}),
             }),

 // (components)/CardEventItem.tsx
         case "action":
+            return event.modelOverride === null ? null : (
+                <Badge className="w-fit" variant="outline">
+                    {fillMessage(timelineCopy.modelOverride, {
+                        model: event.modelOverride.model,
+                        effort: boardsDictionary.effort[event.modelOverride.effort],
+                    })}
+                </Badge>
+            );
         case "reopened":
             return null;

 // (components)/CardRuns.tsx (RunSummary, lista de fatos)
         runRunnerLabel(run, runsCopy),
+        run.modelOverride === null
+            ? null
+            : fillMessage(runsCopy.modelOverride, {
+                  model: run.modelOverride.model,
+                  effort: boardsDictionary.effort[run.modelOverride.effort],
+              }),
```

## 10.5 i18n

Chaves da seção 6, em `packages/internationalization/translations/apps/app/pages/common/boards.ts`. Use a skill `/i18n-sync`.

## 10.6 Documentação do board

- `docs/board/ARCHITECTURE.md:127` (`run`): "modelo, esforço e limite de turnos copiados da etapa no disparo" passa a dizer que modelo e esforço podem vir da troca feita por quem disparou, com `modelOverride` (`null` quando a run usa os da etapa), herdado por `retry`, `usage_limit` e `answer` da mesma pessoa.
- `docs/board/DECISIONS.md:68-69`: no runner, modelo e esforço vêm da etapa ou da troca no disparo. Na tabela da linha 144, uma linha nova "Modelo e esforço de cada execução": quem dispara pode trocar; ciclos e disparos automáticos usam o padrão.
- `docs/board/ACCESS.md:72`: quem dispara escolhe também modelo e esforço daquela execução.

## 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): resolve a run's model and effort from a per-dispatch choice`: `runModel.ts`, `index.ts`, teste.
2. `feat(sdk): accept model and effort when triggering a stage`: tipos.
3. `feat(api): store the model chosen at dispatch on the run`: schema, `decide.ts`, `orchestrator.ts`, `run.repository.ts`, `run.mapper.ts`, rota, testes (`orchestratorDecide`, `runMapper`, `cardRunsRoutes`, `orchestratorResumeAfterAnswer`, emulador).
4. `feat(api): record the model override on the trigger action`: `activity-log.ts`, `card-event.mapper.ts`, testes.
5. `feat(app): pick model and effort in the trigger dialog`: schema, `TriggerStageDialog`, `StageRunDialogs`, `useBoardCardCrud`, testes.
6. `feat(app): show the model override on the timeline and the runs tab`: `CardEventItem`, `CardRuns`, testes.
7. `feat(internationalization): model choice copy`.
8. `docs(board): model and effort per run`.
9. `docs(features): dispatch-model-override`.

Variável de ambiente nova: nenhuma. Infra nova: nenhuma.

## 11. Riscos

- **Fixtures.** `modelOverride` obrigatório em `RunDTO`, `CardRunDTO` e no evento `action` quebra a compilação de vários testes que montam esses objetos à mão. É o efeito esperado; o desenvolvedor ajusta as fixtures no mesmo commit.
- **Outros provedores.** Fora da API da Anthropic, `sonnet` e `haiku` podem resolver para modelos sem suporte a esforço, e a CLI rebaixa ou ignora o nível sem erro (1.1). A run mostra o esforço pedido, não o aplicado. O mesmo já acontece com o padrão do `board.yml`.
- **Nuvem.** A sessão principal da tarefa agendada continua no modelo do cadastro; a troca chega aos subagentes pelo texto do disparo, como o padrão da etapa já chega (`DECISIONS.md:68-69`).
- **Custo.** `opus` com `max` em todo refazer pesa na assinatura. A troca é por run e aparece no card, então dá para ver quem usou.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto/escopo/nome visível? |
|---|---------|-------|------------------------------|
| D1 | Qualquer papel que dispara (`operator`+) pode trocar modelo e esforço, igual à escolha do executor. A rota mantém `requireBoardApi("trigger")` | spec | sim |
| D2 | Sem validação de combinação modelo × esforço e sem `error.code` novo. Na API da Anthropic os três apelidos aceitam os cinco níveis, a CLI rebaixa o nível sem suporte em vez de falhar, e o `board.yml` já aceita qualquer combinação | least_impact | sim (o risco da spec pedia erro com código) |
| D3 | `retry` e `usage_limit` herdam a troca; `answer` herda quando quem responde é quem disparou; `transition` (próxima etapa, retrabalho), ciclo e gatilhos de PR voltam ao padrão. Mesma regra do executor | repo_pattern | sim |
| D4 | Os campos aparecem nos três usos do diálogo (arraste, "Rodar de novo", "Aprovar e seguir"), que são o mesmo componente | least_impact | sim |
| D5 | A run grava `modelOverride` só quando a escolha difere da etapa no momento do disparo; escolher os valores da etapa não conta como troca. O app envia só o que mudou | least_impact | não |
| D6 | Os campos ficam recolhidos em "Trocar modelo e esforço", como a spec sugere; confirmar sem abrir é o mesmo clique de hoje | spec | sim |
| D7 | O rótulo do modelo é o próprio apelido (`opus`, `sonnet`, `haiku`), como o diálogo já mostra hoje; o esforço usa os rótulos existentes do dicionário | repo_pattern | sim |
| D8 | A troca aparece na linha do tempo (evento da ação) e também na aba Execuções, que cobre `retry`/`answer` e não expira | least_impact | sim |
| D9 | Nada muda na nuvem nem no runner: os dois já leem `model` e `effort` da run | repo_pattern | não |
| D10 | Das rotas citadas na spec, só `POST .../runs` muda: `run-now` antecipa uma run que já existe, `move` não dispara e a reabertura deixa o card parado | repo_pattern | não |

## Perguntas em aberto

Nenhuma que impeça a implementação. D2 contraria o texto de risco da spec ("a combinação inválida precisa de erro com `error.code`"): a documentação da CLI mostra que não há combinação inválida na API da Anthropic. Se o board passar a rodar em outro provedor, vale rever.
