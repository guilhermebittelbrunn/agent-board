# Revisão: pedir mudança num rascunho de spec já pronto

## Segunda passada (2026-12-24)

Escopo: `git diff origin/main...HEAD` até `b72e07ab`, com foco em `f018441d` (layout dos botões) e `730e79a4` (teste do
repasse do pedido). O resto do diff foi lido de novo. Só leitura e gates estáticos; nenhum processo do produto foi
executado.

**Veredito:** segue para o `/test`. Nenhum achado bloqueante e nenhuma mudança de código nesta passada. O layout
corrigido ainda não foi medido num navegador.

Branch: `feat/draft-revision-request`, reutilizada, com o nome dado pelo board e válido no padrão.

### Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:127` | Continua aberto da primeira passada: "Rodar de novo" sem texto, depois de uma rodada de pedido que falhou de vez ou foi parada, não leva o pedido. O agente pode terminar com `success` sem aplicar nada. | Mantido: a spec pede "refazer como hoje". Vira sugestão de tarefa |
| 🟢 | `boards/(components)/SpecDraftDetail.tsx:292` | "Pedir mudança" continua clicável enquanto a aprovação está em andamento. Se a aprovação chegar primeiro, a API recusa a rodada (`decideTrigger`, `CARD_STAGE_NOT_FOUND`). | Sem ação: nada é gravado |

O achado sobre o repasse de `feedback` em `triggerStage` está fechado por `730e79a4`.

### O que a leitura confirmou

`f018441d`:

- **Container query:** o repo usa Tailwind 4.1.16, que traz `@container` no núcleo, e `field.tsx` já a usa. O contêiner é filho
  de um `Card` em coluna, então recebe a largura do painel em vez de encolher até zero.
- **Limiar:** `@md` vale 448 px. Pelas medidas do `test/report.md`, "Pedir mudança" ocupa 124 px (239 − 107 − 8) e o rótulo do
  Aprovar pede 258 px, então a linha precisa de 390 px. Em 448 px sobram 316 px para o Aprovar. Entre 390 e 447 px os
  botões ficam empilhados mesmo cabendo lado a lado, sem corte.
- **Larguras reprovadas:** os painéis medidos tinham de 239 a 374 px, e todos passam a empilhar. Só o de 239 px (modo "Janela"
  em 768 px) fica abaixo dos 258 px, e nele o rótulo deve ocupar duas linhas.
- **Classes do `Button`:** o `cn` usa `tailwind-merge`, então `h-auto` substitui `h-8` e `whitespace-normal` substitui
  `whitespace-nowrap`. Os `div` internos, inclusive o do estado `loading`, não fixam largura nem altura e deixam o texto
  quebrar.
- **Altura:** com uma linha, o Aprovar soma 20 px de texto e 12 px de `py-1.5`, os mesmos 32 px do `h-8` ao lado.
- **Alcance:** `ApproveSpecButton` só é usado em `SpecDraftDetail`. O `Button` do design system não mudou.

API:

- **Recusa:** `planTrigger` roda dentro de `runTransaction` em `enqueueOnCard`, sobre o card lido ali, e a recusa retorna antes
  de qualquer escrita.
- **Refazer:** `canApproveSpec` exige card `idle`, sem pergunta e com a última rodada concluída com sucesso. Falha e
  interrupção ficam de fora e continuam aceitando texto vazio.
- **Só espaços:** `stageFeedbackSchema` apara o texto, e a rota troca vazio por `null`. `cardRunsRoutes.test.ts` cobre esse
  caso.
- **Herança do pedido:** `originOf` volta, na mesma etapa, até a rodada que não é `retry`, `answer`, `usage_limit` nem
  `continue`. O evento do pedido fica ligado a essa rodada, então `get_card.feedback.request` o encontra.
- **Teste de `730e79a4`:** ele executa o `plan` real que `triggerStage` entrega ao repositório, e por isso acusa a remoção do
  repasse.

### Segurança e interface

Diff lido em modo guidance da `security-audit`, sem achado: o disparo continua atrás de `requireBoardApi("trigger")`, e o
pedido herdado sai só dos eventos do próprio card. Na leitura contra a `web-design-guidelines`, a correção mantém `button`
nativo, nome acessível e anel de foco. O diff não cria nem altera animação, e a `review-animations` não se aplica.

### Raio de impacto

O registrado na primeira passada continua valendo. `f018441d` e `730e79a4` não tocam `packages/*`. As seções do modo board em
`kit/commands/spec.md` e `.claude/commands/spec.md` são iguais, e as duas cópias de `kit-version` dizem 10.

### Verificar no `/test`

1. **Rótulo do Aprovar inteiro.** Num rascunho pronto, abra o card no painel lateral com a janela em 640, 700, 768, 800 e
   860 px, e no modo "Janela" em 768, 800, 860 e 900 px. Em cada uma, compare `scrollWidth` e `clientWidth` do botão.
2. **Duas linhas.** Modo "Janela" em 768 px: rótulo em duas linhas, centralizado, dentro do botão.
3. **Virada da linha.** Com o contêiner logo abaixo e logo acima de 448 px: empilhados com a largura toda, depois na mesma
   linha, os dois com 32 px de altura.
4. **O que já passava.** 390 px, página inteira e página do card em 1280 px, nos temas claro e escuro.
5. **Estados no painel estreito.** Aprovar desabilitado, com o motivo embaixo. Aprovar carregando, com a resposta de
   `POST .../spec/approve` atrasada: o botão não muda de altura e o indicador fica no centro.

### Lacunas de teste

- `triggerStage` com `feedback` num rascunho pronto: **fechada** por `730e79a4`.
- Recusa na transação real de `enqueueOnCard`: **aberta, baixa prioridade**. O `/test` mediu à mão que nada é gravado.
- Largura dos botões: **sem teste automatizado**. O jsdom não calcula layout; a prova é a medição no navegador.
- Rascunhos na suíte `pnpm e2e`: **fora de escopo**.

### Decisões

| Decisão | Regra |
|---------|-------|
| Manter o limiar em `@md`, sem criar um valor próprio de 390 px | `least_impact` |
| Manter o pedido fora do "Rodar de novo" feito por pessoa | `spec` ("refazer como hoje") |

Nenhuma decisão em aberto.

### Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1729 arquivos, sem erro |
| `typecheck` de `app`, `api`, `@repo/kanban-contract`, `@repo/design-system` e `@repo/internationalization` | sem erro |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passam |

### Plano de commits

1. `docs(features): draft-revision-request`
   - `docs/features/draft-revision-request/review/review.md`
   - `docs/features/draft-revision-request/STATE.md`

Commits realizados: `docs(features): draft-revision-request`, com este arquivo e o `STATE.md`, enviado a
`origin/feat/draft-revision-request` ao fim da etapa.

## Primeira passada

As seções abaixo são o registro da revisão feita até `89233de3`.

Escopo: `git diff origin/main...HEAD` (33 arquivos). Revisão por leitura e gates estáticos; nenhum processo do produto
foi executado.

**Veredito:** segue para o `/test`. Nenhum achado bloqueante.

## Branch

`feat/draft-revision-request`, reutilizada. O board nomeou a branch, com base em `origin/main`, já incorporada. O nome
passa na regex de `git-commits.md`, na forma sem `project` que vale para vários apps.

## Achados

`boards/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `apps/api/(shared)/lib/orchestrator/orchestrator.ts:129` | Nenhum teste cobre o repasse de `feedback` de `triggerStage` para `planTrigger` num rascunho pronto. Sem essa linha, todo "Pedir mudança" receberia 422 e a suíte unitária continuaria passando: o teste da rota simula o orquestrador, o de `decide` chama a função pura, e o caso com `feedback` do `orchestratorRuns.emulator.test.ts` usa a etapa `analyze`. | Aberto, para o `/test` |
| 🟡 | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:127` | Se a rodada do pedido falha de vez ou é parada, "Rodar de novo" sem texto não leva o pedido. Ele também não chega em `feedback.comments`, que só traz comentários com `runId` nulo. O agente pode terminar com `success` sem aplicar nada, e a spec volta a ser aprovável. | Decisão D3 do plano, coerente com "refazer como hoje" da spec. Fica como está; vira sugestão de tarefa |
| 🟢 | `packages/design-system/components/ui/textarea-input.tsx:36` | O campo obrigatório mostrava o asterisco, mas o `textarea` não tinha `aria-required`. O `HookFormInput` já tem. | Corrigido |
| 🟢 | `boards/(components)/useStageRunDialogs.tsx:13` | O comentário listava os comandos que abrem confirmação e deixava de fora `revise`; `continue`, que começa na hora, também faltava. O handoff dizia que a lista não existia. | Corrigido |

## Corte de MVP da spec

| Item | Situação |
|------|----------|
| Botão ao lado de Aprovar no rascunho pronto | Atendido: `cardRunActions.revise` usa `canApproveSpec` |
| Diálogo existente, texto obrigatório, modelo, esforço e executor opcionais | Atendido |
| Recusa da API com código próprio; falha e interrupção aceitam vazio | Atendido: a checagem usa o card lido na transação de `enqueueOnCard`, que retorna antes de qualquer escrita |
| A rodada ajusta a spec atual e o relatório diz o que mudou e o que recusou | Atendido no texto do kit. Só um agente real mostra se ele obedece |
| Novas perguntas a partir do pedido | Atendido: a rodada `answer` herda o pedido, e a aprovação exige `pendingAsk` nulo e última rodada com sucesso |
| Aprovar indisponível durante a rodada | Atendido na tela e na API, que confere de novo na transação de `approveDraft` |
| Falha mantém a spec e oferece refazer | Atendido. O segundo achado descreve o limite |
| Trecho do `/spec` com a precedência, inclusive para `refine: false` | Atendido. As seções novas são iguais em `kit/` e `.claude/` |
| Papel conferido na tela e na API | Atendido: `canTrigger` na tela, guard `trigger` na rota |

A implementação não desvia do corte. A herança do pedido em `usage_limit` e `continue` está fora da lista, mas sem ela o
pedido se perderia quando a rodada esbarrasse no limite de uso ou de turnos.

## Correções aplicadas

- `packages/design-system/components/ui/textarea-input.tsx`: `aria-required={required}` no `Textarea`.
- `boards/(components)/useStageRunDialogs.tsx`: comentário reescrito. "Run now" e "continue" começam na hora; os demais
  comandos abrem a confirmação.

## Raio de impacto

- `CardRunActions.revise`: lido só por `SpecDraftDetail`. `CardRunControls` monta os botões por nome e o ignora.
- `planTrigger`: a recusa só vale para disparo de pessoa (`trigger` ausente ou `drag`) num card que passa em
  `canApproveSpec`. Criação de rascunho, aceite de proposta e rascunho de sugestão usam `drag` em card sem `lastRun`, então
  passam. `answer`, `cycle`, `discard` e os gatilhos de PR não entram na checagem. `planContinue` é outra função.
- `CONTINUES_PREVIOUS`: a herança em `usage_limit` e `continue` vale para todas as etapas. A janela de
  `feedback.comments` dessas rodadas passa a contar da rodada de origem e pode repetir comentários já lidos, como já
  acontecia em `retry` e `answer`.
- `TriggerStageDialog`: `drag`, `rerun` e `approve` mantêm os textos. O schema só exige o campo em `revise`.
- `buildStageFeedbackSchema` e `buildTriggerStageSchema`: a opção é nova e o padrão mantém o campo opcional.
- `TextareaInput`: a correção alcança também `CardQuestions` e `CardEventItem`, que já marcavam o campo como obrigatório.
- `KIT_VERSION` 10: todo repositório importado passa a ver o aviso de kit desatualizado.

## Segurança

Diff lido em modo guidance da `security-audit`, sem achado. O disparo continua atrás de `requireBoardApi("trigger")`. O
texto passa por `stageFeedbackSchema` (aparado, até 20.000 caracteres). O pedido herdado vem do evento ligado à run de
origem, do mesmo card e da mesma etapa. O kit trata o pedido como dado e o limita à spec do card.

## Interface

Lida contra a `web-design-guidelines`: botão com texto visível, campo com label, erro junto do campo, confirmar em
carregamento durante a requisição. O diff não tem animação, então a `review-animations` não se aplica.

## Verificar no `/test`

1. **O disparo com texto chega ao fim.** Num rascunho pronto, `POST /boards/<id>/cards/<slug>/runs` com
   `{ "stageKey": "spec", "feedback": "tire o item 3" }`: espere 201, card `queued` e um evento `comment` com o `runId` da
   rodada. É a afirmação de maior risco, pela lacuna do primeiro achado.
2. **A recusa não grava nada.** O mesmo `POST` sem `feedback`, com `""` e com `"   "`: 422
   `CARD_DRAFT_FEEDBACK_REQUIRED`, com a mesma contagem de runs e eventos antes e depois.
3. **Refazer aceita vazio.** Com `apps/api/scripts/fake-executor.mjs script <boardId> <slug> failed failed failed`, espere
   "Rodar de novo" e confirme sem texto. Repita com uma rodada parada por "Parar".
4. **Aprovar trava e volta.** Peça a mudança e veja "Libera quando a rodada atual terminar" até o fim da rodada. Repita com
   `needs_input`, responda e confira que Aprovar só volta depois da rodada da resposta.
5. **Foco.** Confirme vazio: o foco vai para "O que mudar". Cancele: volta para "Pedir mudança". Dispare: cai num controle
   do card, não no `body`.
6. **Layout.** Os dois botões em 1280 e 390 px, claro e escuro, na página do card e no detalhe sobre o quadro. Em 640 px,
   confira se "Aprovar tarefa e mandar para Tarefas" cabe ao lado do outro botão.
7. **A spec aberta se atualiza.** Com o detalhe aberto, o fim da rodada dispara um novo `GET .../spec`.
8. **Papel.** Como `viewer`, o botão não aparece e o `POST` é recusado.
9. **`aria-required`.** No diálogo de "Pedir mudança" o campo tem `aria-required="true"`; no de "Rodar de novo", `"false"`.

O agente real editando a spec depende de infraestrutura externa e fica sem verificação local.

## Lacunas de teste

- **Aberta, prioritária:** `triggerStage` com `feedback` num rascunho pronto. Um teste unitário que simule
  `runRepository.enqueueOnCard` e execute o `plan` recebido cobre o repasse e a recusa, sem emulador.
- **Aberta, baixa prioridade:** a transação de `enqueueOnCard` com essa recusa, citada no handoff. A leitura mostra o
  retorno antes de qualquer escrita, e outras recusas usam o mesmo caminho.
- **Fora de escopo:** Rascunhos na suíte `pnpm e2e`, citada no handoff.

## Decisões

| Decisão | Regra |
|---------|-------|
| Corrigir `aria-required` no `TextareaInput`, e não só no diálogo | `policy` (§3, corrigir na raiz) |
| Manter o pedido fora do "Rodar de novo" feito por pessoa | `spec` ("refazer como hoje") |

Nenhuma decisão em aberto.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1728 arquivos, sem erro, depois das correções |
| `typecheck` de `app` e `@repo/design-system` | sem erro, depois das correções |
| `typecheck` de `api`, `@repo/kanban-contract`, `@repo/internationalization` e `@repo/sdk` | sem erro |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passam |

## Pendência

Atualizar o kit nos repositórios importados (`node kit/apply.mjs <repo> --update`) e recarregar a configuração de cada
board. Até lá, um rascunho de proposta com `refine: false` ainda pode perder mudanças pedidas.

## Plano de commits

1. `fix(design-system): expose the required state of the textarea input`
   - `packages/design-system/components/ui/textarea-input.tsx`
2. `docs(app): describe which run commands open a confirmation`
   - `boards/(components)/useStageRunDialogs.tsx`
3. `docs(features): draft-revision-request`
   - `docs/features/draft-revision-request/review/review.md`
   - `docs/features/draft-revision-request/STATE.md`

Commits realizados:

- `c5dfbb2f` fix(design-system): expose the required state of the textarea input
- `2b86ac4b` docs(app): describe which run commands open a confirmation
- `docs(features): draft-revision-request`, com este arquivo e o `STATE.md`

Os três vão para `origin/feat/draft-revision-request` ao fim da etapa.
