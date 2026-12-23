---
description: Revisa o diff atual contra o checklist de convenções do repo, aplica correções, roda os gates estáticos, lista o que o /test precisa medir, garante que nada seja commitado em main/production (branch de feature + PR) e prepara os commits — pedindo sua aprovação antes de commitar e, ao final, se deve dar push. Foco opcional; por padrão usa as mudanças atuais + o handoff da feature mais recente.
argument-hint: '[opcional: slug/foco | --force — padrão: mudanças atuais + feature mais recente]'
allowed-tools: Agent, AskUserQuestion, Read, Write, Edit, Grep, Glob, Bash, Skill
---

# /review

Foco (opcional): **$ARGUMENTS**

Você é o orquestrador (loop principal) do papel **Revisor de Código**, com **gate de commit**.

<!-- board-mode:start -->
## Modo board (`--board <card-id>`)

Se `$ARGUMENTS` contiver `--board <card-id>`, esta execução foi disparada pelo agent-board e **não há
ninguém no teclado**. Siga [`.claude/rules/board-mode.md`](../rules/board-mode.md): onde ela conflitar com
os passos abaixo, ela vence. Nesta etapa, em resumo:

- Revise o diff da branch contra a base (`git diff origin/<baseBranch>...HEAD`) e o working tree.
- O gate de commit e a pergunta de push são automáticos: aplique o plano de commits sem pedir aprovação,
  só com commits novos (nunca reescreva histórico, nunca `--force`) e faça push ao final.
- Achado bloqueante que exige reimplementar → `complete_stage(needs_rework)` com os achados no `summary`.
- Achado fora do escopo da tarefa que não bloqueia (bug vizinho, teste que falta, refatoração) →
  `complete_stage.suggestions` (§4 da regra), não Pendências.
- Com `--cycle <ciclo-id>`, siga a §2.1 da regra: sem `ask`, decisões em `complete_stage.decisions`.
<!-- board-mode:end -->

## Regras de escrita (`humanizer` + `caveman`)

Regra em [`.claude/rules/writing-skills.md`](../rules/writing-skills.md); as skills estão no
`allowed-tools`.

- **`caveman` no que chega até o usuário**: achados, correções aplicadas, opções do `AskUserQuestion`.
  Estilo restrito a este comando — **não** fixe o modo na sessão. **Saia do estilo no gate de commit**: o
  plano de commits, o preview de cada bloco e a pergunta do push são confirmação de ação difícil de
  desfazer, e o usuário aprova em cima do que você escreveu.
- **`humanizer` no que vira arquivo** — inclusive no que **você** anexa ao `review/review.md` depois dos
  commits (commits realizados, se foram para o remoto).
- ⛔ **Mensagem de commit, nome de branch e título de PR não passam por nenhuma das duas**: são inglês, no
  formato fechado de [`.claude/rules/git-commits.md`](../rules/git-commits.md).
- **Repita as regras no prompt do `revisor-codigo`.**

## ⛔ REGRA CENTRAL — INVIOLÁVEL, VALE ACIMA DE QUALQUER OUTRA INSTRUÇÃO DESTE COMANDO

**Nenhum commit pode ser feito em `main` ou `production`** (e, pela mesma razão, em `master` e
`production-backup`). Sem exceção — nem hotfix, nem "só um ajuste", nem pedido explícito do usuário.

Todo código produzido enquanto se está numa dessas branches **exige uma branch nova**, criada a partir
dela, para que o merge aconteça via **Pull Request**. Na prática, **antes de qualquer `git add`**:

1. `git rev-parse --abbrev-ref HEAD`.
2. Se a branch for protegida, o `revisor-codigo` (dono da branch) já deve ter criado a branch de feature no
   padrão de [`.claude/rules/git-commits.md`](../rules/git-commits.md) (`<project>/<type>/<title>`, em
   inglês). Confirme que você **não está mais** numa branch protegida antes de stagear qualquer arquivo. Se
   ainda estiver, **PARE**: crie a branch com o nome que o revisor propôs e só então siga.
3. Se o usuário pedir para commitar direto em branch protegida, **recuse** e explique: o caminho é branch +
   PR. (O hook `PreToolUse` `.claude/hooks/block-protected-branch-write.sh` também bloqueia, mas ele é rede
   de segurança, não o controle.)

## Passo 0 — Determinar o foco e checar o gate (argumento é opcional)

> **Não carregue o diff nem os artefatos na sua própria janela.** Quem lê o diff completo, o handoff e o
> plano é o subagent `revisor-codigo`, uma única vez. O orquestrador só **detecta** o escopo, **checa o
> gate** e **repassa caminhos**.

1. Mudanças atuais: rode **apenas** `git status -s` (nomes de arquivo) para confirmar que há mudanças e
   identificar apps/pacotes afetados. **Não rode `git diff` aqui** — o subagent faz isso.
2. Localizar a feature: se `$ARGUMENTS` trouxer um **slug/caminho** de `docs/features/<slug>`, use-o;
   senão, a mais recente por `ls -t docs/features/*/STATE.md 2>/dev/null | head -1` → `dirname`. Guarde os
   **caminhos** do `develop/handoff.md` e do `analyze/plan.md` — **não leia o conteúdo aqui**.
3. **Gate sequencial — exige `develop` concluído.** Leia o `STATE.md` e confirme `develop = done` (sinal
   alternativo: existência de `develop/handoff.md`). Se faltar, **PARE** e sugira rodar `/develop`.
   - **Bypass**: `$ARGUMENTS` com `--force`/`--skip-gate` prossegue e registra o bypass em "Notas" do
     `STATE.md`.
4. `$ARGUMENTS` pode ainda refinar o foco: um caminho de arquivo a priorizar ou uma descrição.
5. Se não houver mudanças no diff, avise e pare.

## Passo 1 — Acionar o motor

Invoque o subagent **`revisor-codigo`** (Agent tool, `subagent_type: "revisor-codigo"`, `run_in_background: false`), repassando: a
**lista de arquivos alterados** (`git status -s`), os **caminhos** do `develop/handoff.md` e do plano, o
caminho da pasta da feature, e o foco de `$ARGUMENTS` (se houver). Instrua-o a **ler ele mesmo o diff
completo** (`git diff`/`git diff --staged`) e o **handoff** (e o plano só se precisar de intenção mais
profunda) — não cole esse conteúdo no prompt. Peça para:

- analisar o diff (antes/depois + **raio de impacto**, especialmente mudança em `packages/sdk` ou
  `packages/design-system`, que atinge todos os apps);
- aplicar o checklist de [`docs/review-checklist.md`](../../docs/review-checklist.md);
- **resolver a branch** (ele é o dono: cria a branch de feature se a atual for protegida, ou reutiliza a
  branch da feature);
- aplicar correções dos problemas claros;
- **apontar** lacunas de teste do escopo (sem rodar/criar testes — isso é do `/test`);
- rodar **só os gates estáticos**: `pnpm --filter <app> typecheck`, `pnpm check` e, se tocou i18n ou
  adicionou `error.code`, a cobertura do `apiErrors` (`pnpm --filter api test apiErrorCodes`). **Sem `--force`** — o cache do turbo vale
  aqui, o gate com cache sai em ~300 ms contra ~50 s e o número é o mesmo;
- aplicar a skill `security-audit` em **modo guidance** quando o diff tocar guard, sessão, segredo, webhook,
  contrato dos agentes, runner ou regras do Firestore/Storage, e `web-design-guidelines` +
  `review-animations` quando tocar UI — as duas só por leitura (passo 3 do agent);
- **não executar o produto**: subir app, dirigir `agent-browser` e tirar screenshot é do `analista-qa`, no
  `/test` (§7 de [`docs/review-checklist.md`](../../docs/review-checklist.md));
- transformar em lista **"Verificar no `/test`"** toda afirmação de comportamento do handoff que ele
  **não conseguir confirmar lendo o código**, cada item com o **repro sugerido**. Ele nomeia o que precisa
  ser medido; quem mede é o QA;
- escrever o resultado em `review/review.md`, deixar o `STATE.md` com `review = in-progress` e devolver
  achados + **decisões em aberto** + a lista **"Verificar no `/test`"** + **plano de commits proposto**.

(O `review = done` é você, orquestrador, que marca no Passo 3, após os commits.)

## Passo 2 — Apresentar e perguntar

- Apresente os achados e, **explicitamente, as correções aplicadas pelo revisor** — arquivo + o que mudou.
  O usuário deve **conseguir revisar o que foi alterado antes de qualquer commit**; correções **nunca** são
  commitadas automaticamente.
- Entregue a lista **"Verificar no `/test`"** — cada afirmação de comportamento que a revisão não confirmou
  lendo código, com o repro sugerido. É por ela que o `/test` começa, e sem ela o QA recomeça a
  desconfiança do zero.
- Se houver "decisões em aberto" (correções ambíguas que mudam comportamento), faça-as ao usuário com
  `AskUserQuestion` e aplique conforme a resposta.

## Passo 3 — Gate de commit (obrigatório)

**Antes de tudo, confirme a branch** (`git rev-parse --abbrev-ref HEAD`) — ver a **REGRA CENTRAL** no topo.
O `revisor-codigo` é o dono da branch e já deve tê-la resolvido; o nome vem no retorno dele e no
`review/review.md`. **Você não inventa nome de branch.** Se ainda estiver numa branch protegida, **não
stageie nada** até criar a branch de feature.

**Confirme também que o NOME é válido, não só que a branch não é protegida.** Commitar em cima de branch
com nome fora do padrão já aconteceu aqui, e o custo aparece na PR. O `revisor-codigo` deve ter reportado o
resultado da validação; se o retorno dele **não mencionar**, valide você:

```bash
BRANCH=$(git rev-parse --abbrev-ref HEAD)
printf '%s' "$BRANCH" | grep -qE '^((app|api|e2e|sdk|design-system|internationalization|auth|kanban-contract|shared|analytics|security|seo|next-config|typescript-config|packages|claude|specs)/)?(feat|fix|style|chore|ci|refactor|perf|test|docs)/[a-z0-9]+(-[a-z0-9]+)*$' \
  && echo "branch OK: $BRANCH" || echo "BRANCH INVALIDA: $BRANCH"
```

Deu inválida: **pare antes do `git add`**. Peça ao `revisor-codigo` o nome correto (ele é o dono) e
renomeie com `git branch -m <nome>` se a branch não tiver remoto nem commit de terceiro; caso contrário,
crie a correta a partir dela. Você não escolhe o nome sozinho.

**Épico?** Se o plano ou o `STATE.md` indicar que a tarefa é **subtarefa de um épico**: a sub-branch sai
**da branch do épico** (`feat/<epic-slug>`), não de `main` — o revisor cria a branch do épico (a partir de
`main`) se faltar. Nome da sub-branch: `<project>/feat/<epic-slug>-<subtask-slug>` (fará PR para a branch
do épico).

Regras de commit (ver [`.claude/rules/git-commits.md`](../rules/git-commits.md)):

- **Em inglês** (mensagens e nomes). Formato `type(project): short description`. **Não há linter de commit
  neste repo** — o formato é responsabilidade sua.
- `project` = pasta em `apps/` (`app`, `api`, `e2e`) ou nome do pacote sem `@repo/`
  (`sdk`, `design-system`, `internationalization`, …); vários pacotes → `packages`; tooling de IA →
  `claude`.
- **Um commit por aplicação/pacote**, na ordem de dependência **`packages/sdk` → `apps/api` →
  `apps/app` → `packages/internationalization`**. Não misture apps num commit.
- **Pulverize por funcionalidade** dentro de cada app: commits pequenos e coesos, um por unidade de
  mudança (evite commit gigante com +10 arquivos misturando assuntos).
- **`docs/features/<slug>/` é versionado** e entra como **último commit**, separado do código:
  `docs(features): <slug>`. Antes de stagear, confirme que não há credencial em print ou roteiro de teste.

**Plano de commits (apresente ANTES de qualquer ação):** liste **todos os commits que pretende fazer**, em
ordem, e **para cada um**: a **mensagem final** e os **arquivos exatos**. Use `AskUserQuestion` para o
usuário aprovar o plano (agrupamento, arquivos e mensagens).

**Índice limpo antes de começar:** `git add <arquivo> && git commit` commita **tudo** que estiver no
índice, não só o que você acabou de stagear. Siga a seção "Executar o plano de commits — confira o índice"
de [`.claude/rules/git-commits.md`](../rules/git-commits.md): `git diff --cached --stat` tem de sair
**vazio** antes do primeiro commit, e `git show --stat` é conferido contra o plano depois de cada um.

**Commit bloco a bloco, com preview (só após aprovação):** para **cada commit**, na ordem:

1. `git add <arquivos-daquele-bloco>` — **stagea apenas os arquivos do bloco** e mostre a mensagem
   proposta, para o usuário **visualizar no git (staged changes) o que entra naquele commit antes de
   confirmar**. (Se ajudar, mostre `git diff --staged --stat` do bloco.)
2. Confirme aquele bloco com o usuário; **só então** `git commit -m "type(project): ..."`.
3. Confira `git show --stat --oneline HEAD` contra a lista de arquivos daquele bloco. Divergiu, corrija
   **antes** do próximo (`git reset <base>` preserva o working tree, enquanto nada foi pushado).
4. Siga para o próximo bloco. Se o usuário recusar/ajustar um bloco, **pare** e reorganize antes de
   prosseguir.

Garanta que o staging contenha **somente** os arquivos do bloco corrente (não arraste mudanças não
relacionadas/tooling). Se o usuário recusar, não commite.

**Sincronizar com o remoto (após TODOS os commits):** feito o último commit aprovado, **pergunte**
(`AskUserQuestion`) se deve subir os commits. Só com o "sim":

```bash
git push -u origin <branch>      # primeira vez na branch
git push                         # se o upstream já existir
```

Regras do push: **nunca** para branch protegida, **nunca** com `--force`, e **nunca** abra PR por conta
própria. Se o usuário recusar, os commits ficam locais — registre isso no `review/review.md`.

**Finalizar o estado (após os commits aprovados):** marque no `STATE.md` a linha `review` → `done`
(`quando` = `date '+%Y-%m-%d %H:%M'`, `artefato: review/review.md`, `branch` do frontmatter) e anexe ao
`review/review.md` os commits realizados (mensagem + hash curto) e se foram **enviados ao remoto** ou
ficaram locais. Se o usuário não commitou nada, deixe `review = in-progress`.

## Passo 4 — Liberar contexto

Os commits estão no histórico do git e o `review/review.md` + `STATE.md` registram a revisão. Pode
`/compact` (ou `/clear`) antes do `/test` — o `analista-qa` lê o diff, o handoff e o review do disco/git,
não da conversa. Em tarefas simples você pode **pular o `/test`** e seguir direto para `/observe`
(opcional) — o `/observe` só exige que o `review` tenha rodado. Mas o `/test` é a única etapa que executa
o produto: pulá-lo com a lista "Verificar no `/test`" cheia deixa a feature entregue sem ninguém ter
medido nada.

Mantenha tudo em português.
