# Trabalhando com IA neste repo

Este repositório vem integrado com o **Claude Code**. Este guia é o **hub**: o que está configurado e
quando usar cada coisa. O mesmo pipeline constrói o agent-board (dogfooding) e é o que o board dispara nos
repositórios importados.

> **Vai executar uma tarefa?** O fluxo de trabalho (`/spec → /analyze → /develop → /review → /test`,
> fechando com `/spec --sync <slug>` na mesma branch) está em [`TASK-PIPELINE.md`](TASK-PIPELINE.md). Este documento cobre o
> **ferramental**.

## O que está configurado

| Artefato | Caminho | Para quê |
|----------|---------|----------|
| Memória do projeto | [`CLAUDE.md`](../CLAUDE.md) | Lido automaticamente. Mapa do repo, comandos, regras de ouro e ponteiros. **Curto** de propósito. |
| Convenções completas | [`AGENTS.md`](../AGENTS.md) | Fonte de verdade detalhada (API, app, design system/RHF). |
| Regras por escopo | `apps/*/CLAUDE.md`, `packages/CLAUDE.md` | `CLAUDE.md` aninhados, **auto-carregados** ao trabalhar em cada pasta. |
| Regras globais de conduta | `.claude/rules/*.md` | Sempre em contexto: commits/branches e comentários no código. |
| Pipeline de tarefas | [`TASK-PIPELINE.md`](TASK-PIPELINE.md) | Comandos, subagents, `STATE.md`, gates, épicos. |
| Backlog de funcionalidades | [`specs/`](../specs/README.md) | O que **ainda falta** no board, com status auditado contra o código. Entrada do ciclo — a spec entregue **sai daqui** na própria branch da feature e é arquivada em `docs/features/<slug>/spec.md`. |
| Roteiro de análise | [`feature-analysis-guide.md`](feature-analysis-guide.md) | Checklist de tech lead + formato dos critérios de aceite (§9.1). |
| Checklist de revisão | [`review-checklist.md`](review-checklist.md) | **Fonte única** das invariantes que uma revisão cobra. |
| Glossário | [`GLOSSARY.md`](GLOSSARY.md) | Vocabulário do repo (guard, subject, DTO/mapper, slice, card, etapa, runner…). |
| Slash commands | `.claude/commands/*` | `/spec`, `/analyze`, `/develop`, `/review`, `/test`, `/observe`, `/mediate` + `/cycle` (o ciclo inteiro de uma vez). Todos aceitam `--board <card-id>` ([`TASK-PIPELINE.md`](TASK-PIPELINE.md#modo-board)). |
| Subagents | `.claude/agents/*` | Os motores do pipeline + o `code-reviewer` read-only. |
| Skills do projeto | `.claude/skills/*` | Procedimentos invocáveis com `/`. Quem aciona cada uma no pipeline: [`TASK-PIPELINE.md`](TASK-PIPELINE.md#skills-usadas-pelo-pipeline). |
| Harness | `.claude/settings.json` + `.claude/hooks/` | Permissões, auto-format ao editar, bloqueio de commit em branch protegida. |

Documentação de produto/infra: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`SETUP.md`](SETUP.md) (env) ·
[`SECURITY.md`](SECURITY.md) · [`board/`](board/README.md) (o board por dentro).

## Subagents (`.claude/agents/`)

| Agent | Papel | Skills que aciona |
|-------|-------|-------------------|
| `estrategista-produto` | Descobre e especifica o que vale construir → `specs/features/<id>.md`; `specs/BACKLOG.md` só na auditoria completa. | `spec-audit`, `founder-brand` |
| `planejador-tarefa` | Analisa e planeja (PO + Tech Lead) → `analyze/plan.md`. | `brainstorming`, `impeccable` (`shape`), `hallmark`, `ui-design`, `improve-animations` |
| `desenvolvedor` | Implementa o slice vertical → `develop/handoff.md`. | `ponytail`, `new-crud`, `new-api-route`, `i18n-sync`, `write-tests`, `vercel-react-best-practices`, `hallmark`, `frontend-design`, `ui-ux-pro-max`, `anti-ui-slop`, `emil-design-eng`, `design-taste-frontend`, `animation-vocabulary` |
| `revisor-codigo` | Revisa e corrige o diff por **leitura** + gates estáticos, **dono da branch**, propõe os commits → `review/review.md`. Não executa o produto. | `/code-review`, `security-audit`, `web-design-guidelines`, `review-animations` |
| `analista-qa` | Roda/cria testes, critérios de aceite e e2e → `test/`. **Único agent que executa o produto** (app, `agent-browser`, screenshot, suíte). | `agent-browser`, `impeccable` (`critique` + `audit`), `hallmark` (`sloplint`), `write-tests` |
| `observador-tarefa` | Observação final em linguagem de negócio → `observacao.md`. | só as de escrita |
| `mediador-pr` | Triagem de comentários de PR → `pr-review/pr-<n>.md`. | `ponytail`, `security-audit`, `web-design-guidelines`, `review-animations`, `i18n-sync` |
| `code-reviewer` | Revisão **read-only** avulsa ("revise o diff"), sem tocar em arquivos nem em branch. | `/code-review`, `security-audit`, `web-design-guidelines`, `review-animations` |

Todos usam `humanizer` no que grava e `caveman` no que devolve. Quando e como cada skill entra:
[`TASK-PIPELINE.md`](TASK-PIPELINE.md#skills-usadas-pelo-pipeline).

`code-reviewer` e `revisor-codigo` aplicam o **mesmo** [`review-checklist.md`](review-checklist.md) — a
diferença é que o primeiro só relata e o segundo corrige, resolve a branch e monta os commits.

## Skills do projeto

Digite `/` no Claude Code para invocar. Cada skill encapsula o passo a passo já alinhado às convenções.

### Criadas para este repo (descoberta)

- **`/spec-audit`** — reconcilia `specs/` com a realidade do **código** (não com o `status` gravado):
  confere o corte de MVP de cada spec, cruza com `docs/features/*/STATE.md`, aplica transições, detecta
  **deriva** e regressão. A auditoria completa regrava o `BACKLOG.md` (a fila) e o `reference/AUDIT.md` (a evidência). É o motor do `/spec --sync`. Tem
  dois modos: **fechamento** (`--sync <slug>`), que arquiva a spec da feature na própria branch depois do
  `/test`, e **auditoria completa** (`--sync`), que confere o backlog inteiro.

### Criadas para este repo (scaffolding)

- **`/new-crud`** — scaffold de um **CRUD vertical completo** (SDK → API → hooks → UI → i18n), seguindo o
  recurso de referência `boardMember`. Use para "criar o recurso X de ponta a ponta".
- **`/new-api-route`** — cria uma **rota HTTP** em `apps/api` (validação Zod, guard, repositório+mapper
  Firestore, `error.code` traduzível). Use para endpoints isolados.
- **`/i18n-sync`** — adiciona/valida **chaves de tradução** (pt-br) + `apiErrors`. Use sempre que criar
  texto de UI ou um código de erro novo.
- **`/write-tests`** — escreve **testes Vitest** (schema, mapper, rota da API, hook, componente) no setup do
  repo, com mocks de SDK/Firebase.

`new-crud` compõe `new-api-route` e `i18n-sync` automaticamente nas etapas correspondentes.

### Baixadas da comunidade (orientação)

Instaladas via `npx skills add ...` e **movidas para `.claude/skills/`** para o Claude descobri-las e
auto-acioná-las (a pasta `.agents/skills/` original não é varrida pelo Claude Code):

- **`agent-browser`** — automação de browser (CDP) para navegar, preencher, clicar, **tirar screenshots** e
  testar o app. Base da passada de browser descrita abaixo, e **exclusiva do `analista-qa`**. É um stub de descoberta:
  carregue o uso real com `agent-browser skills get core` (e `... get dogfood` para QA exploratório).
  Requer instalação global: `npm i -g agent-browser && agent-browser install`.
- **`vercel-react-best-practices`** — 70 regras de performance React/Next da Vercel (waterfalls, bundle,
  RSC, re-render). Auto-aciona ao escrever, revisar ou refatorar componentes/data fetching.
- **`frontend-design`** — direção de design visual (paleta, tipografia, layout) para UI distintiva,
  não-templated. Útil em telas novas do board.
- **`web-design-guidelines`** — revisão de código de UI contra Web Interface Guidelines (acessibilidade,
  UX). Use em "revise minha UI / cheque acessibilidade".
- **`brainstorming`** — transforma uma ideia em design/spec via diálogo, **antes** de codar. Tem um
  `HARD-GATE`: não implementa nada até apresentar o design e você aprovar. Use ao iniciar features/
  componentes novos.
- **`ui-ux-pro-max`** — base de design UI/UX consultável (estilos, paletas, pares de fonte, guidelines de
  UX, tipos de gráfico) com recomendações por stack. Complementa `frontend-design` (direção) com referência
  estruturada.
- **Design e motion** (terceiros; a direção visual vigente é a da
  [`design-overhaul`](features/design-overhaul/spec.md), e nenhuma delas troca paleta, fonte ou acento):
  `design-taste-frontend`, `anti-ui-slop` e `emil-design-eng` no `desenvolvedor`; `ui-design` (Uizze; a
  busca de referências é paga e opcional) e `improve-animations` no `planejador-tarefa`;
  `animation-vocabulary` no `desenvolvedor`; `review-animations` nos revisores e no `mediador-pr`, lida do
  arquivo porque tem `disable-model-invocation`; `founder-brand` no `estrategista-produto`, só voz e promessa.
- **`caveman`** — modo de resposta comprimido, para a **conversa**. Todo agent e todo comando do fluxo usa
  o estilo dela no retorno ao orquestrador e na mensagem ao usuário. Nunca em arquivo — a fronteira está em
  [`writing-skills.md`](../.claude/rules/writing-skills.md). Par dela é a `humanizer` (global), obrigatória
  antes de salvar qualquer prosa do fluxo.
- **`brag-slim`**: transforma o projeto num vídeo de lançamento de uns 20 segundos, com roteiro, telas
  reais, trilha composta pelo próprio modelo e `ffmpeg`. Veio do next-boilerplate, que a copiou de
  [latent-spaces/brag](https://github.com/latent-spaces/brag) (MIT, `LICENSE` ao lado). Fez o vídeo do
  README (`docs/showcase/`) a partir de telas capturadas contra os emuladores (`pnpm stack:up`), com conta
  fictícia, o repositório `agent-board-demo/sample-app` e o executor de teste. O resultado sai em
  `brag-output/`; copie só o MP4 e o GIF para `docs/showcase/`.

### Baixadas da comunidade (pipeline)

Versionadas em `.claude/skills/` em 2026-12-02, copiadas do repositório de origem sem alteração. Cada uma
tem dono no pipeline; fora dele, invoque com `/`.

| Skill | Origem | Etapa | Como entra |
|-------|--------|-------|------------|
| **`hallmark`** | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) `04977e1` (MIT) | `/analyze`, `/develop` | Tela e componente novos, junto com as outras skills de design. Escopo **App screens**/**Component** sobre os tokens do design system: sem deal de tema, `tokens.css`, stamp nem log em `.hallmark/`. O `sloplint --render` precisa de app de pé e fica no `/test`. |
| **`ponytail`** | [dietrichgebert/ponytail](https://github.com/dietrichgebert/ponytail) `ebd8654` (MIT) | `/develop` | Nível `full`: a menor mudança que resolve a tarefa inteira. O plano, o `CLAUDE.md` e `.claude/rules/` vencem; o comentário `shortcut:` da skill só entra se couber em `code-comments.md`. Só a skill base foi trazida; `ponytail-review`, `-audit`, `-debt`, `-gain` e `-help` ficaram de fora. |
| **`impeccable`** | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) `f91e91d`, v4.13.1 (Apache-2.0) | `/test` (e `shape` no `/analyze`) | `critique` + `audit` no modo Operate, na mesma passada do `agent-browser`. Achado alto é defeito. O launcher `scripts/impeccable` baixa um binário verificado por checksum na primeira execução, para `~/.impeccable/` ou `scripts/bin/` (gitignored); se falhar, a skill segue sem ele. |
| **`security-audit`** | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) `c1c8a8c` (Apache-2.0) | `/review`, `code-reviewer` | **Modo guidance** sobre o diff que toca guard, sessão, segredo, webhook, contrato dos agentes, runner ou regras do Firestore/Storage. O full audit (seis fases, diretório de saída fora do repo, sandbox) só a pedido explícito. Soma-se à `/security-review` global. |

O que cada etapa aciona, numa tabela só: [`TASK-PIPELINE.md`](TASK-PIPELINE.md#skills-usadas-pelo-pipeline).

> Para baixar mais skills da comunidade: rode `npx skills add <repo> --skill <nome>` e **mova a pasta
> resultante de `.agents/skills/<nome>` para `.claude/skills/<nome>`** (é lá que o Claude Code descobre
> skills do projeto).

## Quem executa o produto (uma etapa, não quatro)

**Política** (regra de ouro 11): fluxo que toca front-end (`apps/app`,
`packages/design-system`) não está pronto sem ser percorrido com `agent-browser` — e isso acontece **uma
vez**, no `/test`, pelo `analista-qa`.

| etapa | executa | evidência que persiste |
|-------|---------|------------------------|
| `/develop` | smoke local, só para se desbloquear | nenhuma |
| `/review` | `pnpm check` · `typecheck` · cobertura do `apiErrors` | nenhuma |
| `/test` | suíte Vitest **e** passada de browser com `agent-browser` | o **texto** do `test/report.md` |
| CI | lint · typecheck · test · E2E (Playwright) · cobertura | log e artefatos do job |

A suíte E2E do CI (`pnpm e2e`, Playwright, em `apps/e2e`) é outra coisa: rede de regressão dos fluxos
críticos contra o emulador, a cada PR. Ela não julga tema, responsivo nem idioma, então não substitui a
passada com `agent-browser` numa entrega de front-end.

Até 2026-09-18 os quatro agents validavam visualmente. A medição sobre as 17 features entregues derrubou
a prática: a validação visual do `/review` rendeu **4** achados no total e **zero em 13 delas**, enquanto
custava uma terceira passada pelo mesmo fluxo, uma conta de QA a mais por rodada e screenshots que o
`.gitignore` descarta. Os achados graves da revisão vieram de **remedir afirmação do handoff** — com
`curl`, cronômetro, `elementFromPoint`, leitura do documento no Firestore —, não de olhar imagem.

**A desconfiança entre etapas não sumiu, mudou de dono.** Em 15 das 17 features o `develop/handoff.md`
afirmou algo que a etapa seguinte derrubou, e **7 dessas eram afirmações de validação visual**: o
`/develop` tirou print, olhou e concluiu errado. Então:

- o **`/develop`** declara o **instrumento** de cada afirmação (comando, consulta, contagem). Sem
  instrumento, escreve "a verificar no `/test`";
- o **`/review`** derruba por leitura o que conseguir e converte o resto na lista **"Verificar no
  `/test`"**, com repro sugerido;
- o **`/test`** começa por essa lista. Afirmação herdada é **hipótese**: ou o QA mede, ou o critério fica
  🔒 não verificado — nunca ✅.

Operacional da passada de browser, no `/test`:

1. **Cheque a porta antes de subir** (`lsof -ti tcp:3000`): ocupada significa que o ambiente é seu — o
   agent reutiliza e **não derruba**. Livre, ele sobe guardando o PID: `pnpm --filter app dev` (3000) /
   `pnpm --filter web dev` (3001) — e `pnpm --filter api dev` (3002) quando o fluxo carrega dados.
2. Carregue o workflow da skill: `agent-browser skills get core` (e `... get dogfood` para QA
   exploratório/bug hunt).
3. **Uma passada, bem feita**: os fluxos do diff, light/dark/mobile e os cenários dos
   critérios de aceite na mesma execução. Diff sem superfície de runtime (só API, só config, só teste)
   **não sobe nada**.
4. ⚠️ **Rode os comandos do `agent-browser` estritamente em sequência.** Chamadas concorrentes travam o
   daemon e os screenshots passam a sair da aba errada, silenciosamente.
5. **Devolva as portas**: mate os PIDs que o agent abriu, inclusive quando a validação falha ou é
   abortada. ⛔ Nada de `pkill -f node` ou `killall node`, que derrubariam seu editor e os outros
   workspaces. Detalhe na §7 de [`review-checklist.md`](review-checklist.md).
6. **Screenshot é instrumento, não entregável.** O `.gitignore` descarta
   `docs/features/**/screenshots/` e `**/test/e2e/` desde 2026-09-09 — o print serve para o agent olhar
   agora. O que prova comportamento é o **texto** do `report.md`: o valor medido, o rótulo exato, o
   status, o contraste. Hoje 8 dos 17 `review.md` apontam para prints que já não existem.

## Skills globais úteis

- **`/code-review`** — revisão de diff de propósito geral (bugs + simplificação). Usada dentro do
  `/review`.
- **`/security-review`** — revisão de segurança das mudanças pendentes (importante para auth, permissões e execução de agentes).
  No pipeline, o `/review` já aplica a `security-audit` do projeto no diff; a `/security-review` continua
  sendo a passada avulsa.
- **`/verify`** e **`/run`** — sobem o app e confirmam que uma mudança funciona de verdade.

## Harness (`.claude/settings.json`)

- **Permissões**: allowlist dos comandos rotineiros do repo (`pnpm check/fix/test/dev`, `turbo`,
  `pnpm --filter ...`, `git` read-only, `agent-browser`) para reduzir prompts.
- **Hook de formatação** (`PostToolUse`): a cada `Edit/Write`, o `.claude/hooks/format-edited-file.sh` roda
  `biome check --write` **apenas no arquivo editado**. É não-bloqueante (sempre sai com 0).
  ⚠️ Ele **apaga imports não usados** — ao adicionar um import antes do uso, escreva os dois juntos.
- **Hook de proteção de branch** (`PreToolUse`): o `.claude/hooks/block-protected-branch-write.sh` nega
  `git commit` em `main`/`master`/`production`/`production-backup`, `git push` para uma dessas branches e
  qualquer `git push --force`. É rede de segurança para
  [`.claude/rules/git-commits.md`](../.claude/rules/git-commits.md), não substituto da verificação
  proativa.
- **Typecheck**: não roda por hook (custo alto por edição). Rode
  `pnpm turbo run lint typecheck test test:emulator` antes de concluir — os gates de uma vez, e é o que o CI
  vai rodar de qualquer jeito. Os três primeiros são cacheados; `test:emulator` sobe os emuladores e exige
  JDK 21.
- **Rede de segurança fora da máquina**: o hook de branch e a disciplina de rodar os comandos existem só no
  clone com o ferramental de IA. Quem garante lint/tipos/testes em toda PR é o
  [`ci.yml`](../.github/workflows/ci.yml) — inclusive num clone sem nada disso instalado.
- `.claude/settings.local.json` é pessoal e **não** vai para o git.

> ⚠️ Os dois hooks e todos os comandos `pnpm` dependem de `node_modules` **no workspace atual**. Em
> workspaces do Conductor isso é resolvido pelo `scripts.setup` de
> [`.conductor/settings.toml`](../.conductor/settings.toml) — ver a seção Conductor em
> [`SETUP.md`](SETUP.md). Fora dele, rode `pnpm install` antes de pedir validação a um agent.

## Regras sempre em contexto (`.claude/rules/`)

Estes arquivos são carregados em toda sessão — por isso são curtos:

- [`git-commits.md`](../.claude/rules/git-commits.md) — branch protegida, padrão de branch/commit, um commit
  por app, push só com aprovação.
- [`code-comments.md`](../.claude/rules/code-comments.md) — o padrão é não comentar; e **nunca** referenciar
  o fluxo de agents no código, mesmo `docs/features/` estando versionado (o ponteiro apodrece; o comentário
  tem de ser autossuficiente).
- [`writing-skills.md`](../.claude/rules/writing-skills.md) — `humanizer` no que vira arquivo, `caveman` no
  que fica na conversa, e a fronteira entre os dois: prosa comprimida **nunca** entra em arquivo, código,
  chave de i18n ou mensagem de commit.

## Fluxo recomendado para uma feature

Formal, com rastreio em disco → use o [pipeline](TASK-PIPELINE.md):
`/spec → /analyze → /develop → /review → /test → /spec --sync <slug>` (+ `/observe`), e só então a PR.

### Fechar a spec na mesma branch

O último passo de toda feature que nasceu de uma spec é **`/spec --sync <slug>` na branch da feature**,
depois do `/test` e antes da PR. Ele confere no código da branch que o corte de MVP foi entregue, move a
spec para `docs/features/<slug>/spec.md` e registra a evidência numa seção `## Entrega` do próprio arquivo.
O movimento vira o commit `docs(specs): archive <id>` na mesma branch.

Por que aqui e não no começo do ciclo seguinte: antes, o arquivamento esperava a PR ser mergeada e só
acontecia na auditoria da rodada seguinte, então cada feature nova começava refazendo a leitura do que a
anterior tinha entregado. Fechando na própria branch, o merge leva para `main`, de uma vez, o código e a spec
arquivada. O board lê a entrega pelo arquivo, então a próxima tarefa aparece liberada depois de sincronizar.

Algumas regras que vêm junto:

- `test` em `blocked` não fecha: defeito aberto não é entrega.
- Feature que entregou só uma fatia do corte não arquiva. A spec fica `in-progress` com a nota do que falta.
- `depends_on` só conta como satisfeito quando a spec está arquivada **em `main`**. Arquivada numa branch
  ainda aberta, ela não libera ninguém, porque o código dela ainda não está na base.
- Se a PR for fechada sem merge, nada chega a `main` e a spec de lá continua aberta.
- O fechamento não edita `BACKLOG.md` nem `AUDIT.md`. Os dois são da auditoria completa, que tira da fila o
  que foi entregue e a reordena.

Autônomo, quando você não vai acompanhar → **`/cycle`** (abaixo).

Informal, para mudanças pequenas:

1. Descreva o recurso. Se for CRUD, peça `/new-crud`.
2. As regras do escopo (`apps/*/CLAUDE.md`, `packages/CLAUDE.md`) carregam automaticamente; aponte o
   recurso de referência `boardMember`.
3. Ao concluir: `pnpm turbo run lint typecheck test test:emulator` — é o mesmo comando que o CI roda em toda PR
   ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)), cobre lint, tipos e testes de uma vez, e é
   cacheado. (⚠️ `turbo build` depende de `test`, e o `build` **não** está no CI.)
4. **Se tocou front-end**: percorra o fluxo com `agent-browser` (light/dark/mobile). No
   pipeline formal isso é do `/test`; numa mudança informal, quem fizer a mudança faz a passada.
5. Passe o agente `code-reviewer` (ou `/code-review`) no diff. Para mudanças sensíveis (auth, permissões,
   dados, execução de agentes), rode `/security-review`.

## `/cycle` — o ciclo inteiro numa tacada

[`/cycle`](../.claude/commands/cycle.md) roda `/spec --sync`, escolhe a próxima spec do
[`BACKLOG.md`](../specs/BACKLOG.md) e a leva por `/analyze → /develop → /review → /test`, fechando com
`/spec --sync <slug>` na mesma branch, **sem parar para perguntar**. Existe para uma situação específica: **você não vai estar na frente da tela**.

```bash
/cycle                      # audita o backlog e ataca a spec recomendada
/cycle cursor-pagination    # força uma spec específica (vence a recomendação, mas registra a divergência)
/cycle --audit-only         # só o /spec --sync
/cycle --max-rounds 3       # teto do vai-e-volta /test ↔ /review (padrão 2)
```

**O que ele faz com as perguntas.** Onde o `/analyze` ou o `/develop` parariam, ele decide nesta ordem: a
recomendação da **spec** → o **padrão vigente no repo** → a opção de **menor raio de impacto**. Cada decisão
vai para o relatório final **com a alternativa que não foi escolhida** — é isso que permite você desfazer o
que não gostar. Só chegam até você as perguntas de **julgamento humano** (aprovar spec, adotar serviço pago,
mudar prioridade), agrupadas e com resposta recomendada.

**O que ele não faz.** ⛔ **Não commita, não pusha, não abre PR, não cria branch.** Ele deixa o working tree
pronto e apresenta o plano de commits. Rodar o `/cycle` **não é** aprovação de commit
([`git-commits.md`](../.claude/rules/git-commits.md)).

**Onde as pendências ficam.** Tudo que exige ação externa (console de provedor, DNS, cartão, IAM, variável
em produção) é escrito em [`PRE-PRODUCTION.md`](PRE-PRODUCTION.md) — com o passo a passo, o que acontece sem
aquilo, e como verificar. O relatório da conversa some quando você fecha a janela; o arquivo não.

### Por que ele é desconfiado de propósito

Três comportamentos do `/cycle` parecem paranoia e são cicatriz de rodada real:

- **Cada etapa reverifica a afirmação de maior risco da anterior.** Um handoff já deu como validado um
  fallback de imagem que na verdade **derrubava a página inteira** — apareceu porque o revisor não aceitou
  o screenshot de terceiro. Vale para 15 das 17 features entregues, e o instrumento é definido por etapa:
  o `/review` derruba o que conseguir **lendo código** e passa o resto para a lista "Verificar no
  `/test`"; o `/test` mede. Quem abre o browser é o QA.
- **Defeito de produção achado no `/test` volta ao `/review`**, não vira nota de rodapé — e a correção que o
  QA sugere é tratada como **hipótese**: o revisor implementa, **mede**, e reverte se não funcionar. Numa
  rodada a correção sugerida não resolvia e a alternativa óbvia era uma regressão de segurança disfarçada.
- **Critério que ninguém consegue verificar sem infra externa fica 🔒 "não verificado"** — nem aprovado
  (seria mentira), nem reprovado (seria alarme falso que some no ruído).

### Limites honestos

- Uma rodada completa é **cara e longa**, e pode esbarrar em limite de sessão. Nada se perde: o estado vive
  no `STATE.md` e nos artefatos de cada etapa. Ao retomar, retome o **subagent pelo `agentId`** em vez de
  abrir outro.
- Ele **não** substitui os comandos individuais. Quem acompanha de perto deve rodar um a um — o feedback
  chega mais cedo e sai mais barato. `/cycle` troca interatividade por autonomia, conscientemente.
- O nome é `/cycle` e não `/loop` de propósito: **`/loop` é um comando embutido** do Claude Code (agenda um
  prompt em intervalo recorrente). São coisas diferentes e o nome ficaria ambíguo — inclusive porque os dois
  se combinam (veja abaixo).

## Rodar várias features em paralelo

O gargalo do desenvolvimento paralelo **não é** agendamento, é escolher specs que não brigam. Duas coisas
governam isso, e elas são diferentes:

| campo | pergunta que responde | exemplo |
|-------|----------------------|---------|
| `depends_on` | "pode ser feito **antes**?" | `account-settings` precisa de `file-upload-storage` entregue |
| `contends_on` | "pode ser feito **ao mesmo tempo**?" | `cursor-pagination` e `audit-log` alteram as duas o `base.repository.ts` |

`depends_on` vazio **não** significa paralelizável. O `/spec --sync` calcula os **lotes paralelos** a partir
do `contends_on` e escreve a tabela no [`AUDIT.md`](../specs/reference/AUDIT.md#lotes-paralelos) — é de lá que você tira o que
rodar junto.

**A regra de processo que evita estrago:** só **um** workspace roda a auditoria (`/cycle --audit-only` ou
`/cycle` normal); todos os outros rodam `/cycle <id> --no-audit`. Senão três agents reescrevem o
`BACKLOG.md` ao mesmo tempo e você acorda com um conflito de 68 KB.

```bash
# workspace A (o que audita)
/cycle
# workspaces B e C
/cycle dashboard-home --no-audit
/cycle cookie-consent --no-audit
```

Lote disjunto em `contends_on` **reduz** conflito, não elimina: duas features ainda podem brigar num arquivo
que nenhuma das duas previu. E o teto prático é **3 specs** — acima disso o custo em tokens e a revisão
humana no dia seguinte deixam de compensar.

## Agendar o ciclo (trabalho noturno)

Configuração declarativa em [`.claude/cycle-schedule.jsonc`](../.claude/cycle-schedule.jsonc): horário,
workspace, comando, modelo e esforço por job. Quem lê o arquivo é
[`scripts/cycle-runner.sh`](../scripts/cycle-runner.sh), que invoca o Claude Code em modo headless
(`claude -p`) dentro do workspace certo.

**Configure nesta ordem** — cada passo só faz sentido se o anterior passou:

```bash
scripts/cycle-runner.sh --selftest            # 1. ambiente + headless (~10 s, modelo barato)
scripts/cycle-runner.sh --list                # 2. o que está configurado
scripts/cycle-runner.sh --dry-run nightly-audit  # 3. workspace, branch e comando, sem executar
scripts/cycle-runner.sh nightly-audit         # 4. uma execução real, você acompanhando
scripts/cycle-runner.sh --install             # 5. só depois que o passo 4 tiver dado certo
scripts/cycle-runner.sh --uninstall           #    desfaz o passo 5
```

O `--selftest` confere as dependências (`claude`, `jq`, `perl`, `caffeinate`, `git`), valida o JSONC,
checa que cada job aponta para um workspace existente fora de branch protegida, e **prova que
`claude -p` resolve um slash command do projeto** — a suposição que sustenta o resto. Job desabilitado
com problema **avisa**, não reprova: os do arquivo de exemplo são template por preencher.

**O que funciona e o que não funciona**, sem ilusão:

- O `/loop` embutido e o `CronCreate` vivem **na sessão**: morrem quando você fecha o Claude Code e só
  disparam com o REPL ocioso. Servem para "daqui a 2h faça X" na mesma sessão — **não** para trabalho
  noturno.
- O que sobrevive a você fechar o terminal é o **launchd** (macOS) chamando o runner. O Mac precisa estar
  **ligado e acordado** — o runner usa `caffeinate` enquanto roda, mas não acorda uma máquina suspensa.
  Agende com a tampa aberta ou com "Prevent sleep" ligado.
- O runner escreve **dentro do workspace do Conductor**, na branch dele. De manhã você abre o Conductor,
  vê o diff e revisa normalmente — é o mesmo fluxo de sempre, só que o trabalho já estava lá.
- ⛔ O runner roda o `/cycle`, que **não commita**. Você acorda com working tree sujo e um plano de commits,
  não com commits que ninguém revisou. É deliberado — e o log confere: uma linha `commits criados` diferente
  de zero vira aviso, porque significa que algo saiu do contrato.
- ⚠️ **`--install` e dias úteis**: o launchd não aceita intervalo no dia da semana, então um cron com
  `1-5` é instalado **sem restrição de dia** (roda todo dia). Para dias úteis de verdade, crie 5 jobs — um
  por `dow`. O `--install` avisa quando encontra intervalo, em vez de instalar em silêncio.
- O runner **recusa rodar em branch protegida**, antes de gastar um token.

Cada execução deixa log em `.claude/cycle-logs/<job>-<data>.log` (gitignored). Comece com **`--dry-run`**,
depois um job só, e só então paralelize.

## Mantendo a base de IA saudável

- **Feche cada entrega com `/spec --sync <slug>` na própria branch**, e rode o `/spec --sync` completo de
  vez em quando. É o que impede o backlog de virar ficção: ele confere no código o que foi entregue, em vez
  de acreditar no `status` gravado. Backlog que ninguém audita
  é pior que backlog nenhum, porque parece confiável.
- Nota de pesquisa vencida (`revalidate_after`) → revalide **só o que mudou** (preço, versão, prevalência),
  não a nota inteira.
- Atualize o `CLAUDE.md` (regras de ouro / mapa) quando uma convenção mudar — mas mantenha-o **curto**,
  deixando o detalhe em `AGENTS.md` e nos `CLAUDE.md` aninhados.
- Invariante nova que a revisão deve cobrar → entra em [`review-checklist.md`](review-checklist.md)
  (**um** lugar; os dois revisores leem de lá).
- Padrão novo reutilizável → considere transformá-lo em skill (`.claude/skills/<nome>/SKILL.md`).
- Vocabulário novo do board entra no [`GLOSSARY.md`](GLOSSARY.md), seção Board.
