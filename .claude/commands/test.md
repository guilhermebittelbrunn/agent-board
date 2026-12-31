---
description: QA unificado e única etapa que executa o produto — gera os critérios de aceite (formato §9.1), roda só os testes que alcançam o que a branch mudou (a suíte completa é do CI) e valida o fluxo ponta a ponta dirigindo o app com agent-browser, com screenshots em test/e2e/. Foco opcional; por padrão usa as mudanças atuais + a feature mais recente.
argument-hint: "[opcional: slug/foco | 'manual' | --force]"
allowed-tools: Agent, AskUserQuestion, Read, Write, Edit, Grep, Glob, Bash, Skill
---

# /test

Foco (opcional): **$ARGUMENTS**

Você é o orquestrador (loop principal) do papel **Analista de QA**. Este comando **unifica** geração de
critérios de aceite + execução de testes + validação executável.

**É a única etapa do pipeline que executa o produto.** O `/develop` faz smoke e não guarda nada; o
`/review` roda gates estáticos e lê código. Subir app, dirigir `agent-browser`, tirar screenshot e rodar a
suíte são seus — e a evidência que sobrevive é o **texto** do `test/report.md`, não o print (§7 de
[`docs/review-checklist.md`](../../docs/review-checklist.md)).

<!-- board-mode:start -->
## Modo board (`--board <card-id>`)

Se `$ARGUMENTS` contiver `--board <card-id>`, esta execução foi disparada pelo agent-board e **não há
ninguém no teclado**. Siga [`.claude/rules/board-mode.md`](../rules/board-mode.md): onde ela conflitar com
os passos abaixo, ela vence. Nesta etapa, em resumo:

- Sem perguntas: gere sempre o roteiro de teste manual; rode e2e só se o ambiente tiver browser.
- Rode só os testes que alcançam o que a branch mudou, uma vez, com o código pronto. Use o comando que o
  repositório tiver para isso (ex.: `pnpm test:changed`) ou o filtro da ferramenta (`vitest related`,
  `jest --findRelatedTests`, `turbo --affected`) contra `origin/<base>`. Vários cards dividem a mesma máquina,
  e a suíte completa é do CI, que a roda na PR; rode-a aqui só se o repositório não tiver CI, ou se a branch
  mudou lockfile ou configuração de build ou de teste. Diga no relatório o que ficou para o CI.
- Valide no browser as telas e os fluxos que a branch toca, e não o produto inteiro.
- Nunca reutilize uma porta ocupada: suba a sua própria pilha em portas livres e derrube só o que você subiu.
- Teste relacionado falhando por defeito do código → `needs_rework`; por ambiente → `failed` com o motivo.
- Defeito ou teste faltando fora do escopo da tarefa → `complete_stage.suggestions` (§4 da regra), não
  Pendências; defeito da tarefa continua sendo `needs_rework`.
- Mudança visual: envie ao board um print por tela tocada, claro e escuro, com `agent-board-upload`
  (§4 da regra).
- Termine com commit dos testes criados e de `docs/features/<slug>/test/`, e push.
- Com `success` e `spec: <id>` no `STATE.md`, feche a spec na mesma branch antes do push, se o repositório
  tiver a skill `spec-audit`: siga o §9 dela para conferir o corte e arquivar em `docs/features/<slug>/spec.md`,
  com a evidência numa seção `## Entrega` do próprio arquivo, e faça um commit próprio,
  `docs(specs): archive <id>`. Não edite `specs/BACKLOG.md` nem `specs/reference/AUDIT.md`, mesmo que a skill
  mande: quem escreve os dois é a auditoria completa, e o board lê a entrega pelo arquivo da spec. Entrega
  parcial planejada não arquiva. Sem esse passo, as specs que dependem dela continuam bloqueadas.
- Com `--cycle <ciclo-id>`, siga a §2.1 da regra: sem `ask`, decisões em `complete_stage.decisions`.
<!-- board-mode:end -->

## Regras de escrita (`humanizer` + `caveman`)

Regra em [`.claude/rules/writing-skills.md`](../rules/writing-skills.md); as skills estão no
`allowed-tools`.

- **`caveman` no que chega até o usuário**: pass/fail, lacunas, status por critério, próximo passo. Estilo
  restrito a este comando — **não** fixe o modo na sessão. Saia do estilo para avisar estado de dev
  alterado (dado criado/apagado) e para o roteiro manual, onde a ordem dos passos é o conteúdo.
- **`humanizer` no que vira arquivo**: `test/criterios-aceite.md` e `test/report.md`, incluindo o que você
  acrescentar a eles depois do subagent. O formato §9.1 manda; a skill ajusta o texto dentro dele.
- **Repita as regras no prompt do `analista-qa`.**

## Passo 0 — Determinar o foco e checar o gate (argumento é opcional)

> **Não carregue o diff nem os artefatos na sua própria janela.** Quem lê o diff completo, o handoff, o
> review e o plano é o subagent `analista-qa`, uma única vez. O orquestrador só **detecta** o escopo,
> **checa o gate** e **repassa caminhos**.

1. Escopo alterado: rode **apenas** `git diff --name-only`. **Não rode `git diff` completo aqui.**
2. Localizar a feature: se `$ARGUMENTS` trouxer **slug/caminho**, use-o; senão, a mais recente por
   `ls -t docs/features/*/STATE.md 2>/dev/null | head -1` → `dirname`. Guarde os **caminhos** do
   `develop/handoff.md`, do `review/review.md` e do `analyze/plan.md` — **não leia o conteúdo aqui**.
3. **Gate sequencial — exige `review` concluído.** Leia o `STATE.md` e confirme `review = done` (sinal
   alternativo: existência de `review/review.md`). Se faltar, **PARE** e sugira rodar `/review`.
   - **Bypass**: `$ARGUMENTS` com `--force`/`--skip-gate` prossegue e registra o bypass em "Notas".
4. `$ARGUMENTS` pode conter: um caminho a focar, uma descrição, e/ou a palavra **`manual`** para já incluir
   o roteiro de teste manual sem perguntar.
5. Determine o `<slug>` da feature para salvar a saída em `docs/features/<slug>/test/`.

## Passo 1 — Acionar o motor (critérios + testes)

Invoque o subagent **`analista-qa`** (Agent tool, `subagent_type: "analista-qa"`, `run_in_background: false`), repassando a **lista de
arquivos alterados**, os **caminhos** do `develop/handoff.md`, do `review/review.md` e do plano, o caminho
da pasta da feature, e o foco. Instrua-o a **ler ele mesmo o diff, o handoff e o review** — não cole esse
conteúdo no prompt. Peça para, **na mesma execução**:

- **Começar pela lista "Verificar no `/test`"** do `review/review.md`, mais o que o handoff marcou como
  "a verificar". Afirmação herdada é **hipótese**, não critério aprovado: ou ele mede, ou o critério fica
  **🔒 não verificado**. Cada item volta com veredito — confirmado, derrubado ou impossível de medir sem
  infra externa. Em 15 das 17 features entregues o handoff afirmou algo que a etapa seguinte derrubou;
- **Gerar os critérios de aceite** no formato **§9.1** de
  [`docs/feature-analysis-guide.md`](../../docs/feature-analysis-guide.md) e salvar em
  `docs/features/<slug>/test/criterios-aceite.md`;
- **Rodar só os testes do que a branch mudou**, uma vez, com o código pronto: `vitest related` com os arquivos
  alterados de cada workspace (o comando está no passo 2 do `analista-qa`). Se o diff tocou i18n ou adicionou
  `error.code`, rode também `pnpm --filter @repo/internationalization test` e
  `pnpm --filter api test apiErrorCodes`. Mais `pnpm --filter <app> typecheck` nos apps afetados. ⛔ A suíte
  completa (`pnpm test`, `pnpm e2e`) é do CI, que a roda em toda PR: não a repita aqui;
- **Criar os testes que faltam** (skill `/write-tests`), cobrindo caminho feliz e **cada** caminho de erro
  — validação, não encontrado, sem permissão e **ownership de outro usuário (404)** — sempre no **nível
  mais barato que prova o comportamento**. Schema, mapper, hook e rota com `vi.mock` do repositório e do
  guard já cobrem tudo isso. Teste que exige **processo externo de pé** (emulador do Firebase em
  9099/8080, app servindo) só quando o objeto do teste for a **própria infra**: consulta real que depende
  de índice, `firestore.rules`, serialização `Timestamp` contra o documento. Se a rota já tem teste e o
  contrato de infra não mudou, **rodar o que existe** vale mais que somar cenário. Cada decisão dessas vai
  registrada no `report.md`;
- **Dar veredito às lacunas de teste herdadas** do `review/review.md`: cada uma sai como **fechada** (o
  teste foi criado), **aberta** (fica como follow-up, com o motivo) ou **fora de escopo** (com a razão).
  Copiar a lacuna adiante sem veredito é o que a faz atravessar o pipeline inteira sem dono;
- **Validação executável** dirigindo o app com `agent-browser`, quando houver fluxo de usuário (Passo 4);
- **Gravar os artefatos**: `test/criterios-aceite.md` e `test/report.md` são **entregáveis obrigatórios do
  pipeline**, escritos direto com a ferramenta `Write`. A diretriz genérica de "não criar arquivo de
  relatório" **não se aplica a eles** — ela já bloqueou a gravação em 5 features, que terminaram sem
  registro nenhum;
- Ao final, atualizar o `STATE.md` (`test = done`; `blocked` se algum teste falhar).

> O `analista-qa` **não cria branch, não nomeia branch e não commita** — isso é do `revisor-codigo`
> (`/review`). Se ele reportar que está numa branch protegida, **pare**: rode o `/review` para criar a
> branch antes de qualquer commit dos testes gerados.

## Passo 2 — Apresentar

Mostre, juntos: o veredito de cada item da lista **"Verificar no `/test`"**, o resultado dos testes
(pass/fail + lacunas, cada lacuna herdada com seu veredito), o checklist de critérios de aceite **com o
status por item** (✅ aprovado · ❌ reprovado · 🔒 não verificado) e o
que ficou para o CI.

Critério que ninguém conseguiu medir sem infra externa fica **🔒 não verificado** — nem aprovado, nem
reprovado. Marcá-lo como aprovado é mentira; como reprovado, é alarme falso que some no ruído.

## Passo 3 — Critérios/teste manual (sob demanda)

Se `$ARGUMENTS` contiver `manual`, **já inclua** no `test/criterios-aceite.md` o **roteiro de teste manual**
passo a passo (inputs → resultado esperado). Caso contrário, **pergunte** (`AskUserQuestion`) se deseja
gerar esse roteiro também.

## Passo 4 — Validação executável end-to-end (com confirmação)

O objetivo é **acessar o app rodando e percorrer o fluxo como usuário**, não só buildar. Se fizer sentido,
**pergunte antes** (`AskUserQuestion`) — especialmente se puder alterar estado real.

**Uma passada, bem feita.** O pipeline inteiro tem direito a uma única sessão de browser, e ela é esta —
o `/develop` e o `/review` não abrem outra. Então vale gastar tempo nela: o fluxo de ponta a ponta, os
estados de erro e vazio, light + dark + mobile.

**E nenhuma quando não há o que dirigir.** Diff que só toca teste, documentação, `specs/` ou tooling não
tem superfície de runtime — subir o app ali é custo sem achado. Pule e registre o motivo no `report.md`.

Ao autorizar, instrua o `analista-qa` a:

- **subir a própria pilha** com `pnpm stack:up` (portas livres reservadas para este worktree; as URLs saem
  na saída e em `.test-stack/env`), dirigir o app só nessas URLs e rodar `pnpm stack:down` no final —
  inclusive quando o e2e falha ou é abortado. Suíte de emulador e e2e, quando o diff pedir:
  `pnpm stack:run pnpm --filter api test:emulator` e `pnpm stack:run pnpm e2e`. ⛔ Nunca reutilizar porta ocupada e nunca `pkill -f node`/`killall node`;
  se o `stack:up` esgotar as tentativas, a etapa termina `failed` com a mensagem do comando;
- usar a skill **`agent-browser`** (`agent-browser skills get core`) — **não** instalar Playwright por
  conta própria;
- **dirigir o app de fato**: navegar, preencher, submeter e **observar o resultado** — não parar em
  "compilou e serviu";
- conferir **light + dark + mobile** e salvar **todos** os screenshots em
  `docs/features/<slug>/test/e2e/` com nomes ordenados;
- em diff com UI, aplicar o `impeccable` (`critique` + `audit`, modo Operate) nas telas tocadas, na mesma
  passada do `agent-browser`: achado alto é defeito, médio e baixo vão para a seção "Qualidade visual" do
  `report.md` (passo 5, item 4.1 do agent);
- ⚠️ rodar os comandos do `agent-browser` **estritamente em sequência** (chamadas concorrentes travam o
  daemon e os screenshots saem da aba errada).

**Credenciais de DEV**: se o fluxo exigir login, **pergunte ao usuário** (`AskUserQuestion`) e repasse ao
agente. Usar **apenas em dev**. ⛔ **Nunca persista credenciais em arquivo versionado** — se o usuário
quiser reuso entre rodadas, oriente-o a colocá-las em `.claude/dev-credentials.local.md` (gitignored).

Caso não seja autorizado ou não haja como dirigir o app, fique no roteiro manual e registre o motivo.

Ao receber o retorno, **confirme que as portas voltaram**: se o agent subiu algo, o `report.md` tem de
dizer as portas que usou e que o `pnpm stack:down` as liberou. Se ele não mencionar, rode
`pnpm stack:down` você mesmo (ele só derruba a pilha deste worktree) antes de fechar o comando.

## Passo 5 — Cross-check

Liste os ambientes a conferir quando a mudança os afetar: papéis no board, mobile ×
desktop, light × dark. Registre os
follow-ups.

**Não escreva no ClickUp** (comentário/update/anexo): a integração é somente leitura em todo o fluxo. Os
critérios e o relatório ficam em `docs/features/<slug>/test/` para o usuário levar ao card se quiser.

## Passo 6 — Liberar contexto

Critérios e resultados já estão salvos e o `STATE.md` marca `test = done`. Pode `/compact`/`/clear` ao
concluir, ou seguir para `/observe` (opcional) para gerar a observação final não-técnica.

Se o `STATE.md` tiver `spec: <id>` e `test = done`, o próximo passo é **`/spec --sync <slug>`, nesta mesma
branch e antes da PR**: ele confere no código o que foi entregue, arquiva a spec em
`docs/features/<slug>/spec.md`, com a evidência em `## Entrega`. Assim o merge leva para `main` o código e a
spec arquivada. O `BACKLOG.md` fica para a auditoria completa.

Mantenha tudo em português e em Markdown estruturado.
