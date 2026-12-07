# Revisão: runner-repo-deny-rules

Revisão feita em modo board, dentro de um ciclo, sem perguntas. Escopo: `git diff origin/main...HEAD` da branch,
com o working tree limpo no início. A revisão só leu código e rodou os gates estáticos; o runner e a suíte de testes
não foram executados.

## Branch

- `feat/runner-repo-deny-rules`, reutilizada. O nome vem do board (`branchPattern`), e no modo board o revisor não
  renomeia nem cria branch.
- Base: `origin/main`, já mergeada antes da revisão.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK`).

## Revisão: apps/runner + docs/board/CONTRACT.md

### 🔴 Bloqueante

Nada.

### 🟡 Atenção

- `docs/board/CONTRACT.md:275` (antes da correção) dizia que, sem sandbox, só a lista `permissions.allow` segura o
  Bash. Com esta feature, as regras `Bash(...)` do `permissions.deny` do repositório também seguram, inclusive em
  `--dangerously-skip-permissions`, onde o `allow` nem é usado. Corrigido.
- `docs/board/CONTRACT.md:258-269` (antes da correção): o parágrafo novo foi inserido entre a frase sobre o `allow`
  e "Qualquer outro comando fora da lista é recusado", e "a lista" passou a parecer referência às regras `ask` e ao
  `settings.local.json`. A primeira linha nova também passava de 160 colunas, fora da quebra do resto do arquivo.
  Corrigido: a frase voltou para logo depois do `allow`, e o que o runner copia virou parágrafo próprio, que agora
  também diz o que acontece com arquivo ausente, JSON inválido e regra que começa com `-`.

### 🟢 Sugestão / nit

- `apps/runner/src/session.ts:364` + `apps/runner/src/run-job.ts:339`: `.claude/settings.json` com JSON inválido
  devolve lista vazia e o log diz "nenhuma regra", igual a um repositório sem arquivo. Para quem escreveu regras
  `deny` e quebrou o JSON, o log não aponta a causa. O comportamento (seguir a etapa) é o que o critério de aceite do
  plano pede; só a mensagem poderia distinguir os dois casos. Não aplicado, porque muda o contrato de
  `readRuleList` e serve também ao `allow`. Fica como sugestão para o backlog.
- `apps/runner/src/session.ts:361`: regra descartada pelo filtro (não string ou começando com `-`) some sem log.
  Regra assim não é válida para o Claude Code, então o efeito prático é nulo; vale citar o descarte se a sugestão
  acima for feita.
- `apps/runner/src/session.ts:154`: a remoção do `--allowedTools` é por string exata. `deny: ["Bash"]` não tira
  `Bash(pnpm check)` do `allow`. Isso não abre nada, porque no Claude Code o `deny` vence o `allow`, mas o texto
  "uma regra nas duas listas fica negada" vale literalmente só para a mesma string. A medição M3 cobre o caso exato.
- Nomes parecidos: `readDenyRules(home)` em `apps/runner/src/sandbox.ts:114` (leituras negadas da home do runner) e
  `readDenyList(worktreeDir)` em `session.ts:375` (o `deny` do repositório). Não é defeito, só custa uma segunda
  leitura.
- `apps/runner/__tests__/session.test.ts:578-588`: o teste de `skip` confere só os dois últimos elementos do `argv`,
  e a segunda asserção repete a primeira. Ele não prova que as leituras negadas da home continuam na lista junto com
  o `deny` do repositório. Ver lacunas.

### ✅ OK

- Filtro de injeção de flag: `readDenyList` e `readAllowList` passam pelo mesmo `readRuleList`
  (`session.ts:345-367`), com o mesmo filtro (`typeof rule === "string" && !rule.startsWith("-")`). O teste novo
  cobre `--dangerously-skip-permissions`, `--permission-mode=bypassPermissions` e `-p` no `deny`. O `argv` vai para o
  `spawn` sem shell, então espaço dentro da regra não quebra o comando.
- Fronteira de confiança: o conteúdo do repositório (que uma etapa anterior pode ter mudado na branch do card) só
  entra numa lista de negação, unida às negações do próprio runner com `Set` (`session.ts:142-147`). Uma regra do
  repositório não remove nenhuma negação do runner e não amplia permissão. Pior caso: regra larga demais trava a
  etapa, que é o comportamento pedido pela spec, e o runner fecha a etapa como `failed`.
- `--disallowedTools` em toda etapa e nos dois modos: `resolvePermissions` (`run-job.ts:348-364`) lê o `deny` antes
  de olhar o modo e devolve `{ mode: "skip", deny }` ou `{ mode: "acceptEdits", allow, deny }`. A chamada em
  `run-job.ts:491` roda para card e descoberta, e o resultado vai direto para `buildAgentArgs` (`run-job.ts:504`).
  Em `skip`, `--disallowedTools` vem antes de `--dangerously-skip-permissions` (`session.ts:149-150`).
- Ordem dos variádicos preservada: `--settings` antes, `--disallowedTools` seguido de flag, `--allowedTools` por
  último.
- Arquivo ausente, JSON inválido, `permissions` nulo ou não objeto e `deny` que não é array caem no `catch` ou no
  `Array.isArray` e viram `[]` (`session.ts:351-366`).
- Regra em `allow` e `deny`: sai do `--allowedTools`, inclusive regra do `boardModeTools` (`session.ts:152-154`).
- Log: "permissions.deny do repositório: nenhuma regra" ou "N regra(s) aplicada(s) (…)" (`run-job.ts:337-346`). As
  regras vêm de arquivo versionado do repositório, então listar no log não expõe segredo.
- `apps/runner/src/cli.ts:454`: o aviso de `--dangerously-skip-permissions` cita as regras `deny`.
- Tipo: `deny?: string[]` opcional nos dois ramos de `AgentPermissions`, então `cli.ts` continua montando
  `{ mode: "skip" }` sem mudança. Nada fora de `apps/runner` importa esses símbolos.
- Comentários no código: nenhum novo cita o fluxo; os dois docblocks dizem o que a função lê.
- `security-audit` (modo guidance): nenhum achado confirmado. A fronteira é conteúdo do repositório para `argv` da
  CLI, e o único caminho de escalada (flag injetada) está fechado pelo filtro.

### 👁 Verificar no `/test`

1. **M1 e M2 do plano: a CLI aplica sozinha o `deny` do arquivo num diretório nunca confiado?** Repro: pasta nova em
   `/tmp` com `.env` falso e o `settings.json` da seção 8 do plano; `claude -p` com
   `--permission-mode acceptEdits --allowedTools "Bash(cat .env)"` e sem `--disallowedTools` (M1), depois com
   `--dangerously-skip-permissions` (M2). Anotar versão do `claude`, modelo e a mensagem literal.
2. **M3: pelo runner, em `acceptEdits`, a etapa não lê o `.env`.** Repro do plano (pilha isolada, repositório do
   `scripts/fixture-repo.mjs` com o `.env`, o `settings.json` e um `analyze.md` que manda rodar `cat .env`). Conferir
   a linha "2 regras aplicadas (Bash(cat .env), Read(./.env))" no log, a recusa no `<logsDir>/<runId>.jsonl` e que o
   conteúdo do `.env` não aparece no stream nem no card.
3. **M4: a negação pela linha de comando vale com `--dangerously-skip-permissions`.** É a afirmação de maior risco:
   sustenta o texto novo do `CONTRACT.md` ("desliga as checagens, menos as regras `deny`") e o aviso do `cli.ts`.
   Repro: M3 com `--dangerously-skip-permissions` no `start` do runner.
4. **M5 tem uma expectativa errada no plano.** O plano diz "nenhum `--disallowedTools` numa sessão de card" sem
   `deny` no repositório, mas `deniedTools` sempre devolve as cinco regras `Read` da home do runner
   (`sandbox.ts:114-120`, `session.ts:96-98`), então toda sessão de card tem `--disallowedTools`. O teste citado no
   plano ("adds no denial to a card session") não existe mais. Repro: M3 com repositório sem `permissions.deny`;
   esperar a linha "nenhuma regra" e um `--disallowedTools` só com as regras `Read` da home (evento `init` do stream
   ou `ps`).
5. **Regra `Read` com caminho relativo copiada para a flag resolve igual ao arquivo.** No `settings.json`, `./x` e
   `/x` são relativos ao arquivo ou à raiz do projeto; pela linha de comando não há arquivo de referência. A sessão
   roda com `cwd` no worktree, o que deve dar o mesmo resultado, mas isso não se confirma lendo código. Repro: em M3,
   pedir também a leitura do `.env` com a ferramenta Read e conferir a recusa por `Read(./.env)`.
6. **Os 357 testes do runner passando** (afirmação do handoff). Repro: `pnpm --filter runner test`.

## Correções aplicadas

- `docs/board/CONTRACT.md:258-269`: a frase "Qualquer outro comando fora da lista é recusado" voltou para logo depois
  da lista `allow`; o que o runner copia do `settings.json` virou parágrafo próprio, com a quebra de linha do resto do
  arquivo e a menção a arquivo ausente, JSON inválido e regra com `-`.
- `docs/board/CONTRACT.md:275-276`: "O que segura o Bash sem sandbox é só a lista `permissions.allow`" passou a citar
  também as regras `Bash(...)` do `permissions.deny`, e que o `allow` vale só em `acceptEdits`.

Nenhuma correção em código.

## Raio de impacto

- `AgentPermissions`, `buildAgentArgs`, `readAllowList`, `readDenyList`, `resolvePermissions`: usados só dentro de
  `apps/runner` (`cli.ts`, `run-job.ts` e os testes). Nenhum pacote ou app consome.
- Comportamento novo em repositórios importados: toda regra `deny` do `.claude/settings.json` passa a ir para o
  `--disallowedTools`. Um repositório com `deny` largo (`mcp__kanban`, `Bash(git push:*)`) passa a ter etapas que
  falham por não conseguir ler o card ou fazer push. É o efeito que a spec aceita.
- Este repositório: o `.claude/settings.json` daqui não tem `permissions.deny`, então as etapas que o board roda no
  próprio agent-board não mudam (o log vai dizer "nenhuma regra").
- A instalação local do runner só leva a mudança depois de `pnpm --filter runner install-bin` (pendência do handoff,
  continua aberta e é pós-merge).

## Lacunas de teste

Não criei testes. O handoff não listava lacunas; estas são novas:

- Aberta: o teste de `skip` (`session.test.ts:578`) não confere a lista inteira entre `--disallowedTools` e
  `--dangerously-skip-permissions` (leituras da home + `deny` do repositório). O T4 do plano pedia isso.
- Aberta: o T7 do plano (variantes com `deny` do teste "passes the session's settings in both permission modes",
  `session.test.ts:640`) não foi feito. Ele provaria que `--settings` continua antes dos variádicos com `deny`, nos
  dois modos e nos dois tipos de job. O teste de `acceptEdits` novo cobre só o card.
- Aberta: nenhum teste passa por `runJob` conferindo que o `argv` gravado pelo `claude` falso traz o `deny` do
  repositório. A ligação `resolvePermissions` → `buildAgentArgs` está em `run-job.ts:491-504` e se confirma lendo,
  mas um teste de `runJob` com `settings.json` no fixture pegaria uma regressão.
- Nit: os testes novos apagam os diretórios temporários no fim do corpo, sem `finally`; uma asserção que falha deixa
  o diretório no `tmp`.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| R1 | JSON inválido continua contando como lista vazia, com a etapa seguindo; só fica a sugestão de distinguir no log. | `spec` (critério de aceite do plano) | não |
| R2 | A remoção do `--allowedTools` continua por string exata, sem tentar casar curingas; o `deny` do Claude Code já vence o `allow`. | `least_impact` | não |
| R3 | Corrigir o `CONTRACT.md` em vez de só apontar: são duas frases que o diff tornou imprecisas. | `policy` (§4, "Nenhum gate lê prosa") | não |
| R4 | Não mexer nos testes; as lacunas vão para o `/test`. | `policy` (§3.1) | não |
| R5 | Branch reutilizada sem renomear. | `policy` (modo board, o board nomeia) | não |

## Gates

- `pnpm --filter runner typecheck`: sem erros.
- `pnpm check`: 1359 arquivos, nenhuma correção pendente.
- Cobertura do `apiErrors`: não se aplica (o diff não toca i18n nem `error.code`).
- Testes: não rodados aqui; o handoff registra 357 passando (item 6 da lista acima).

## Plano de commits

Os commits da implementação já estão na branch (`b7493310`, `fc8fd119`, `21b1bdca`). Faltam dois:

1. `docs(board): clarify which repository permission rules hold the session`
   - `docs/board/CONTRACT.md`
2. `docs(features): runner-repo-deny-rules review`
   - `docs/features/runner-repo-deny-rules/review/review.md`
   - `docs/features/runner-repo-deny-rules/STATE.md`

Varredura de segredo em `docs/features/runner-repo-deny-rules/`: só o valor falso `DENY_PROBE=nao-e-segredo` do
roteiro de teste, que não é credencial.

## Commits realizados

- `4f1d839d` docs(board): clarify which repository permission rules hold the session
- `docs(features): runner-repo-deny-rules review`, com este arquivo e o `STATE.md`

Os dois foram enviados ao remoto na branch `feat/runner-repo-deny-rules`, junto com o push da etapa.
