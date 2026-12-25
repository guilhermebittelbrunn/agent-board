# Pipeline de tarefas com agents

Como uma tarefa caminha neste repositório, de ponta a ponta, com o Claude Code. Complementa
[`AI-WORKFLOW.md`](AI-WORKFLOW.md) (o que está **instalado**: skills, harness, hooks) — aqui é o **fluxo de
trabalho**.

Tudo em português; código e mensagens de commit em inglês.

## O pipeline

```
Descobrir → Planejar  → Desenvolver → Revisar → QA    → Fechar               (+ opcional)
/spec     → /analyze  → /develop    → /review → /test → /spec --sync <slug>   /observe · /mediate
   ↑                                                           │
   └──── a próxima branch parte da spec já arquivada ──────────┘

           /cycle = a linha inteira de uma vez, sem parar para perguntar
```

Cada papel é um **slash command** (interativo, roda no loop principal e **pergunta antes de decidir**)
apoiado por um **subagent** (o motor autônomo que faz o trabalho pesado).

O ciclo é fechado de propósito. O `/spec` alimenta o pipeline a partir do backlog em
[`specs/`](../specs/README.md); no fim, **na mesma branch da feature**, o `/spec --sync <slug>` confere no
código que o corte foi entregue e arquiva a spec em `docs/features/<slug>/spec.md`. O merge leva código e
spec arquivada para `main` de uma vez, e o board passa a mostrar a próxima tarefa liberada. O `/spec --sync`
sem slug é a auditoria completa do backlog (deriva, regressão, o que escapou do fechamento) e o único que
escreve o `BACKLOG.md`. Sem esse retorno, o backlog vira lista de desejos — e uma lista de desejos que ninguém confere é
pior que nenhuma, porque parece confiável.

> Por que comandos e não só agents? Subagents rodam de forma autônoma e **não pausam para perguntar**. Os
> comandos rodam no loop principal, então conseguem usar `AskUserQuestion` (dúvidas de produto, gate de
> commit, confirmação para subir o app).

O estado vive **no disco**, por feature, em `docs/features/<slug>/` — cada etapa lê o que a anterior
deixou, sem depender da conversa.

## Comandos

| Comando | Papel | O que faz |
|---------|-------|-----------|
| `/spec [ideia \| --sync \| --next]` | Estrategista de Produto | Varre o repo, confronta com padrões de mercado (**com fontes**) e escreve/atualiza as specs em `specs/`. `--sync <slug>` **fecha a spec na branch da feature** (só arquiva); `--sync` audita o backlog inteiro e regrava a fila; `--next` recomenda a próxima. |
| `/analyze <nome-da-spec>` | PO + Tech Lead | **O argumento padrão é o nome de uma spec** (`/analyze card-timeline`). Também aceita descrição livre ou ID/link do ClickUp; vazio, oferece as specs aprovadas do backlog. Salva **o plano** em `analyze/plan.md` + inicializa o `STATE.md`. |
| `/develop [slug? / --force]` | Desenvolvedor | Lê o plano e **implementa** o slice vertical (SDK → API → app → i18n); smoke local; escreve `develop/handoff.md` declarando o instrumento de cada afirmação. Não cria branch nem commita. |
| `/review [foco? / --force]` | Revisor | Revisa o diff contra [`review-checklist.md`](review-checklist.md) **por leitura** + gates estáticos, aplica correções, deixa a lista "Verificar no `/test`", **resolve a branch**, escreve `review/review.md`, **pede aprovação antes de commitar** e, ao final, pergunta se deve dar **push**. |
| `/test [foco? / manual / --force]` | QA | Gera os critérios de aceite (§9.1) **E** roda os testes Vitest dos workspaces afetados + `pnpm test` do root; cria os testes que faltam; dirige o app com `agent-browser`. **Única etapa que executa o produto.** |
| `/observe [slug?]` | Observador *(opcional)* | Observação final de 2–3 parágrafos em linguagem de negócio, pronta para colar num card. Exige só o `/review`. |
| `/mediate [PR?]` | Mediador de PR *(avulso)* | Triagem dos comentários de uma PR aberta → markdown de replies com status por item. **Independente** do pipeline. |
| `/cycle [id? / --audit-only / --max-rounds N]` | Orquestrador do ciclo | Roda a linha inteira — `/spec --sync` → `/analyze` → `/develop` → `/review` → `/test` — **sem parar para perguntar**, acumulando as decisões para um relatório final. Para quando você **não vai acompanhar**. Detalhes em [`AI-WORKFLOW.md`](AI-WORKFLOW.md#cycle--o-ciclo-inteiro-numa-tacada). |

> ⚠️ **Colisão de nome**: existe um `/review` global (revisão de PR do GitHub); o deste projeto tem
> precedência. Para a revisão genérica de diff, use `/code-review`.
>
> O comando do ciclo chama-se **`/cycle`** e não `/loop` justamente por isso: `/loop` é um comando
> **embutido** do Claude Code (agenda um prompt em intervalo recorrente) e o nome ficaria ambíguo.
> `cycle` também é a palavra que o repo já usa — "o ciclo", "fecha o ciclo".

> **`/cycle` é a exceção à regra do quadro acima.** Os comandos rodam no loop principal justamente para
> **perguntar antes de decidir**; o `/cycle` abre mão disso de propósito, em troca de autonomia. Ele decide
> pela recomendação da spec → o padrão do repo → o menor raio de impacto, e leva **toda** decisão ao
> relatório final com a alternativa que descartou. O que ele **não** abre mão: não commita, não pusha, não
> cria branch.

> `/spec` **não** faz parte do gate sequencial: ele roda antes de existir tarefa e pode ser chamado a
> qualquer momento. Uma tarefa não precisa nascer de spec — bug e ajuste pontual vão direto ao `/analyze`.
> Funcionalidade nova genérica, idealmente, nasce.

**Gate sequencial:** cada comando exige a etapa anterior concluída (`/develop`←`analyze`,
`/review`←`develop`, `/test`←`review`). Se faltar, ele **para** e manda rodar a etapa anterior. Use
`--force` (ou `--skip-gate`) para pular em casos legítimos (ex.: hotfix sem plano formal) — o bypass fica
registrado no `STATE.md`.

### Argumentos e foco padrão

O argumento é sempre **opcional**. **Sem foco, todos usam a feature mais recente** (o `STATE.md` mais novo
em `docs/features/`), e `/review`/`/test` focam nas mudanças atuais (`git diff`) à luz dos artefatos dessa
feature. O foco aceita: um **slug/caminho** de `docs/features/<slug>`, um caminho de arquivo, ou uma
descrição.

Assim o fluxo encadeia: `/analyze` gera o plano e o `STATE.md`, e os papéis seguintes leem o **handoff
conciso** da etapa anterior — não o plano inteiro. É o ganho de tokens do pipeline.

## Subagents (`.claude/agents/`)

Use via `@menção` para rodar isolado/em paralelo, ou deixe os comandos os acionarem.

- **`estrategista-produto`** — inventaria o repo, pesquisa o mercado e escreve as specs em `specs/`;
  reconcilia o backlog com o código; **não implementa nada**. Em `docs/features/` só toca para arquivar a
  spec entregue (`spec.md` + o campo `spec:` no `STATE.md`).
- **`planejador-tarefa`** — análise PO+TechLead; lê ClickUp/links; escreve `analyze/plan.md` + `STATE.md`;
  devolve blueprint + "Perguntas em aberto".
- **`desenvolvedor`** — lê o plano, implementa na ordem SDK → API → app → i18n, faz smoke local,
  escreve `develop/handoff.md`; **não cria branch nem commita**.
- **`revisor-codigo`** — revisa o diff + handoff, aplica correções, **é o dono da branch**, escreve
  `review/review.md`, devolve o plano de commits (**não commita nem pusha**).
- **`analista-qa`** — roda e cria testes, gera critérios em `test/`, dirige o app com `agent-browser`.
  **Único agent que executa o produto**, e herda a desconfiança do pipeline: começa pela lista "Verificar
  no `/test`" do `review.md`. **Não cria/nomeia branch nem commita**.
- **`observador-tarefa`** — observação final de negócio (`observacao.md`).
- **`mediador-pr`** — triagem de comentários de PR (`pr-review/pr-<n>.md`).
- **`code-reviewer`** — revisor **read-only** avulso ("revise o diff"), mesmo checklist do
  `revisor-codigo`, sem tocar em arquivos, em branch nem no produto.

## Modo board

Os mesmos comandos rodam sem ninguém no terminal quando o board os chama com `--board <card-id>`
(ou `--board local` para testar sem o board). A regra está em
[`.claude/rules/board-mode.md`](../.claude/rules/board-mode.md) e o contrato em
[`docs/board/CONTRACT.md`](board/CONTRACT.md). O que muda:

- Perguntas não usam `AskUserQuestion`: viram `ask` no card, a etapa termina como `needs_input` e a
  resposta volta no próximo disparo. O que a [`.claude/cycle-policy.md`](../.claude/cycle-policy.md) já decide
  não vira pergunta.
- A branch nasce na Análise (`branchPattern` do `.kanban/board.yml`) e cada etapa termina com commit e push
  nela; o `/review` revisa `main...HEAD` em vez do working tree.
- O slug vem sempre explícito no disparo, nunca do `ls -t`.
- Cada etapa fecha com `complete_stage` e o board decide a próxima coluna.

Sem o argumento, tudo funciona como descrito acima.

## Regras que valem para todos

**Convenções de código** — a fonte de verdade é o [`CLAUDE.md`](../CLAUDE.md) raiz + os `CLAUDE.md`
aninhados (`apps/api`, `apps/app`, `packages`), **carregados automaticamente** ao trabalhar em
cada árvore, + [`AGENTS.md`](../AGENTS.md) para design system/RHF. O destilado acionável sobre um diff é
[`review-checklist.md`](review-checklist.md) — **fonte única** do que uma revisão cobra.

**Roteiro de análise** — [`feature-analysis-guide.md`](feature-analysis-guide.md): o checklist de tech lead
que o `/analyze` preenche e do qual o `/test` deriva os critérios de aceite (formato obrigatório na §9.1).

**Quem executa o produto** — regra de ouro 11: front-end não está pronto sem ser percorrido com
`agent-browser`, e isso acontece **uma vez**, no `/test`. O `/develop` faz smoke para se desbloquear; o
`/review` lê código e roda os gates estáticos. Nenhum dos dois sobe app nem tira screenshot. Rode os
comandos do `agent-browser` **estritamente em sequência**; confira **light + dark + mobile** e os 3
idiomas. **Quem sobe, derruba**: checa a porta antes (`lsof -ti tcp:3000`), reutiliza o que já estiver de
pé (é ambiente do usuário) e mata só os PIDs que abriu, inclusive quando a validação falha. ⛔ Nunca
`pkill -f node`/`killall node`. Divisão e evidência na §7 de [`review-checklist.md`](review-checklist.md).

**A desconfiança entre etapas tem dono** (§7.1 do checklist): em 15 das 17 features entregues o handoff
afirmou algo que a etapa seguinte derrubou. O `/review` derruba por **leitura** o que conseguir e converte
o resto na lista **"Verificar no `/test`"**, com repro sugerido; o `/test` começa por ela. Afirmação
herdada sem medição própria não vira ✅ — vira 🔒 não verificado.

**Escrita** ([`.claude/rules/writing-skills.md`](../.claude/rules/writing-skills.md)) — duas superfícies,
duas skills. O que **fica no repo** (plano, handoff, review, critérios, relatório, spec, observação,
replies de PR) passa pelo **`humanizer`**, em português normal. O que **fica na conversa** (retorno ao
orquestrador, mensagem ao usuário) sai no estilo **`caveman`**, comprimido. A fronteira não se cruza: prosa
comprimida nunca entra em arquivo, código, chave de i18n ou mensagem de commit. Nos comandos, o estilo vale
só enquanto o comando roda — não vira modo da sessão.

**Testes: o nível mais barato que prova o comportamento.** Schema, mapper, hook e rota com `vi.mock` do
repositório e do guard cobrem quase tudo, inclusive guard, `error.code` e ownership 404. Teste que exige
**processo externo de pé** (emulador do Firebase em 9099/8080, app servindo) só quando o objeto do teste for
a **própria infra** — consulta real que depende de índice, `firestore.rules`, serialização `Timestamp`
contra o documento. Teste caro roda em todo `pnpm test` e em toda PR; quando existir, o motivo está escrito
no `test/report.md`.

**O CI é o gate final, não o `/review`.** Toda PR roda `pnpm turbo run lint typecheck test test:emulator` no GitHub
Actions ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)), então lint, tipos e testes
deixam de depender de alguém lembrar de rodá-los. Isso não desobriga ninguém: rodar antes de
commitar continua sendo mais rápido que descobrir na PR. O que muda é o **foco** — o `/review` e o `/test`
passam a valer pelo que a máquina não vê (convenção de camada, autorização, copy errada,
comportamento na tela). ⚠️ O `build` **não** está no CI: `apps/api` exige as `FIREBASE_ADMIN_*`.

**Comentários no código** ([`.claude/rules/code-comments.md`](../.claude/rules/code-comments.md)) — o padrão
é **não comentar**; exceções só para regra de negócio não evidente ou trecho genuinamente difícil,
explicando o *porquê*. E **nunca** referenciar o fluxo de agents (`docs/features/**`, `plan.md`,
`handoff.md`, `review.md`, ID de card, "pedido no review") — mesmo estando versionado, o plano descreve a
intenção de um momento e o ponteiro apodrece; comentário precisa ser autossuficiente.

**Git** ([`.claude/rules/git-commits.md`](../.claude/rules/git-commits.md)):

- **Nenhum commit em `main`/`master`/`production`/`production-backup`** — exige branch nova + PR. O hook
  `PreToolUse` `.claude/hooks/block-protected-branch-write.sh` é a rede de segurança.
- **Só o `revisor-codigo` define e cria branch** — e **valida o nome contra o padrão** (regex) antes de
  entregar o plano de commits. Nome fora do formato barra a entrega. Os demais param e sinalizam.
- **Commit só com aprovação explícita** do usuário, bloco a bloco, no `/review`.
- **Push** só no fim do `/review`, depois de todos os commits, e **com confirmação**.
- Ordem de commit: **`packages/sdk` → `apps/api` → `apps/app` → `packages/internationalization`**.

**ClickUp é somente leitura.** Nenhum agent ou comando escreve lá (sem `clickup_create_comment`,
`clickup_update_task`, anexos). Os artefatos ficam em `docs/features/<slug>/`; levar algo para o card é
colagem manual.

## Estrutura por feature (`STATE.md` + etapas)

```
docs/features/<slug>/          ← versionado: o histórico de como a feature foi construída
  STATE.md            ← índice + gate: status por etapa (pending/in-progress/done/blocked)
  spec.md             ← a spec de origem, movida de specs/ na entrega   [/spec --sync]
  analyze/plan.md     ← blueprint (Etapa 1 + Etapa 2)              [/analyze]
  develop/handoff.md  ← blueprint→arquivos, desvios, pendências     [/develop]
  review/review.md    ← achados, correções, branch, commits         [/review]
  test/               ← criterios-aceite.md, report.md, e2e/        [/test]
  observacao.md       ← resumo de negócio                           [/observe]
  pr-review/          ← triagem de comentários de PR                [/mediate]
```

Com o `spec.md` ao lado do plano, a pasta da feature passa a contar a história inteira em ordem:
**por que** (spec) → **como** (plano) → **o que saiu** (handoff) → **o que foi cobrado** (review) →
**como foi provado** (test). Nem toda feature tem `spec.md` — bugs e ajustes pontuais entram direto pelo
`/analyze`.

O `STATE.md` é a **fonte da ordem** e o **breadcrumb** entre etapas: como o contexto é limpo (`/compact`,
`/clear`) entre comandos, cada um lê esse arquivo pequeno para saber o que já rodou e onde estão os
artefatos. Os **handoffs concisos** (`handoff.md`, `review.md`) fazem a etapa seguinte trabalhar sem reler
o plano inteiro + o diff inteiro.

> `docs/features/` **é versionado de propósito**: junto com o histórico de commits, é o registro de *por
> que* cada feature ficou como ficou — a análise, os trade-offs, os critérios de aceite e as evidências de
> teste. Vale commitá-lo com a feature (o `revisor-codigo` inclui a pasta no plano de commits, tipicamente
> como um commit `docs(features): <slug>` no fim).
>
> Estar no repo, porém, **não** autoriza comentário de código a apontar para lá — ver
> [`.claude/rules/code-comments.md`](../.claude/rules/code-comments.md).

### O `STATE.md` tem de fechar

O `revisor-codigo` deixa `review = in-progress` de propósito: quem aprova e commita é o orquestrador do
`/review`, e é ele quem marca `done`. Só que ele esquece — três features entregues estão com
`review = in-progress` **e** `test = done`, o que é impossível pelo gate sequencial. Pelo mesmo motivo,
três `review.md` seguem com `_A preencher pelo orquestrador._` no campo dos commits realizados, com os
commits já em `main`.

- **`/review`, depois do último commit aprovado**: marque `review = done` no `STATE.md` e preencha os
  commits realizados no `review.md`. Faz parte de commitar, não é opcional.
- **`/test`, ao gravar o seu `STATE.md`**: se `review` ainda estiver `in-progress` e **já houver commits
  da feature**, o orquestrador anterior deixou a etapa aberta. Registre isso no retorno em vez de marcar
  `test = done` por cima e seguir — um gate que mente é pior que um gate ausente.

## Épicos (tarefas grandes com subtarefas)

Quando a tarefa tem **subtarefas**, o `/analyze` a trata como **épico**. Ele gera:

- `docs/features/<épico>/epic.md` + `STATE.md` do épico — visão, **fundações compartilhadas** (ex.: um DTO
  novo no SDK, um guard novo, um campo que várias subtarefas usam), mapa de impacto por app e
  **sequenciamento/dependências**;
- **um plano por subtarefa**: `docs/features/<épico>/<NN>-<subtask>/analyze/plan.md` (+ `STATE.md` próprio).

O `/analyze` pergunta se deve aprofundar **todas as subtarefas agora** ou só montar o `epic.md` + stubs.
Depois, **cada subtarefa roda o pipeline completo**: `/develop <subtask> → /review → /test`.

**Branch:** branch do épico `feat/<epic-slug>` (a partir de `main`); cada subtarefa é uma sub-branch
`<project>/feat/<epic-slug>-<subtask>` → PR **para a branch do épico**; ao final, **1 PR do épico para
`main`**. Siga a ordem de dependências do `epic.md` (a subtarefa-fundação primeiro).

## Exemplo de ponta a ponta

```text
0. /spec                                                                    (opcional, mas é a entrada)
   → varre o repo, pesquisa o mercado, propõe specs em specs/; você aprova "card-timeline";
     o status approved fica no arquivo dela, e a auditoria completa a põe na fila do BACKLOG.md.
1. /analyze card-timeline                          ← o nome da spec é o argumento padrão
   → lê specs/features/card-timeline.md (problema, evidência, corte de MVP já decidido) e produz o blueprint em
     docs/features/card-timeline/analyze/plan.md + STATE.md (analyze=done, spec: card-timeline);
     a spec passa a in-progress e CONTINUA em specs/ durante todo o desenvolvimento.
2. /develop
   → implementa SDK → API → app → i18n; typecheck + pnpm check;
     valida no browser (light/dark/mobile); escreve develop/handoff.md; develop=done.
3. /review
   → revisa (handoff + diff + raio de impacto) por leitura, corrige, cria a branch
     app/feat/card-timeline, propõe os commits e commita bloco a bloco após sua aprovação;
     no fim pergunta se deve dar push; review=done.
4. /test
   → gera critérios (§9.1), roda pnpm --filter app test + pnpm test, cria os testes que faltam,
     dirige o app e salva os prints em test/e2e/; test=done.
5. /observe            (opcional)
   → observação de negócio pronta para colar no card.
6. /spec --sync card-timeline                     ← na mesma branch, antes da PR
   → confere no código da branch que o corte de MVP foi entregue; card-timeline vira done e é MOVIDA
     (git mv specs/features/card-timeline.md docs/features/card-timeline/spec.md);
     a evidência fica em "## Entrega" no próprio arquivo; commit docs(specs): archive card-timeline.
7. PR + merge
   → main recebe código e spec arquivada juntos; o BACKLOG.md espera a próxima auditoria completa.
```

## Skills usadas pelo pipeline

Toda skill de `.claude/skills/` tem pelo menos um agent dono. A regra de cada uma (escopo, o que não fazer,
precedência sobre as regras do repo) está no arquivo do agent; a origem das skills de terceiros está em
[`AI-WORKFLOW.md`](AI-WORKFLOW.md).

| Skill | Agent | Etapa | Quando |
|-------|-------|-------|--------|
| `humanizer` · `caveman` | todos | todas | Sempre: arquivo humanizado, conversa comprimida |
| `spec-audit` | `estrategista-produto` | `/spec --sync` | Fechamento de spec e auditoria do backlog |
| `founder-brand` | `estrategista-produto` | `/spec` | Spec com copy visível; só voz e promessa |
| `brainstorming` | `planejador-tarefa` | `/analyze` | UI nova ou reformulada, antes do plano fechar |
| `impeccable` (`shape`) | `planejador-tarefa` | `/analyze` | Forma da tela, modo Operate |
| `hallmark` | `planejador-tarefa`, `desenvolvedor` | `/analyze`, `/develop` | Tela ou componente novo, escopo App screens/Component |
| `ui-design` | `planejador-tarefa` | `/analyze` | Playbook `operate`; referência Uizze só com o MCP |
| `improve-animations` | `planejador-tarefa` | `/analyze` | Tarefa com motion ou de polimento; achados vão para o `plan.md` |
| `ponytail` | `desenvolvedor`, `mediador-pr` | `/develop`, `/mediate` | Sempre que escreve código |
| `/new-crud` · `/new-api-route` | `desenvolvedor` | `/develop` | Scaffolding do slice |
| `/i18n-sync` | `desenvolvedor`, `mediador-pr` | `/develop`, `/mediate` | Toda chave de UI e todo `error.code` novo |
| `vercel-react-best-practices` | `desenvolvedor` | `/develop` | Componente e data fetching |
| `frontend-design` · `ui-ux-pro-max` · `anti-ui-slop` · `emil-design-eng` · `design-taste-frontend` | `desenvolvedor` | `/develop` | Tela ou componente novo/reformulado, sobre os tokens do design system |
| `animation-vocabulary` | `desenvolvedor` | `/develop` | Efeito de motion descrito sem nome no plano |
| `/code-review` | `revisor-codigo`, `code-reviewer` | `/review` | Passada genérica de bugs e simplificação |
| `security-audit` | `revisor-codigo`, `code-reviewer`, `mediador-pr` | `/review`, `/mediate` | Modo guidance, quando o diff ou o comentário toca guard, sessão, segredo, webhook, contrato dos agentes, runner ou regras |
| `web-design-guidelines` · `review-animations` | `revisor-codigo`, `code-reviewer`, `mediador-pr` | `/review`, `/mediate` | UI, por leitura. A `review-animations` é lida do arquivo: a Skill tool não a invoca |
| `/write-tests` | `desenvolvedor`, `analista-qa` | `/develop`, `/test` | Teste mais barato que prova o comportamento |
| `agent-browser` | `analista-qa` | `/test` | Toda entrega com superfície de runtime |
| `impeccable` (`critique` + `audit`) | `analista-qa` | `/test` | Na passada do `agent-browser`, quando o diff tem UI; achado alto é defeito |
| `hallmark` (`sloplint --scope app`) | `analista-qa` | `/test` | Mesma passada, com o app de pé |
| `/security-review` | loop principal | depois do `/review` | Passada avulsa em mudança de auth, permissão ou dados |

`animation-vocabulary`, `emil-design-eng` e `improve-animations` respondem só com uma saudação quando
chamadas sem pergunta. O agent as invoca já com o efeito, a interação ou a área a auditar.
