# Plano: sessões do runner respeitam as regras `deny` do repositório

- **Spec:** [`specs/features/runner-repo-deny-rules.md`](../../../../specs/features/runner-repo-deny-rules.md) (aprovada no board)
- **Branch:** `feat/runner-repo-deny-rules`
- **Escopo:** só `apps/runner` e uma linha em `docs/board/`. Não há DTO, rota, tela nem chave de tradução.
- **Modo de execução:** modo board dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão em
  [Decisões tomadas sem você](#decisões-tomadas-sem-você).

O slice de referência `boardMember` não se aplica: a tarefa não tem CRUD nem passa por SDK, API ou app.

---

## 1. Contexto

### Problema

O runner abre cada etapa com `claude -p` num worktree que nunca passou pelo diálogo de confiança do Claude Code.
No `/test` da `protected-branch-guard` (achado A37 de `specs/reference/AUDIT.md:543-551`), uma sessão direta
ignorou o `permissions.allow` do repositório por isso. O runner contornou o `allow` lendo a lista
(`apps/runner/src/session.ts:328-347`, chamada em `apps/runner/src/run-job.ts:270`) e somando ao
`--allowedTools` (`session.ts:140-151`). Com o `deny` ele não faz nada: `deniedTools` e `--disallowedTools`
(`session.ts:90-99`, `:134-136`) só existem para descoberta, e em `--dangerously-skip-permissions` o runner nem
lê o arquivo do repositório (`run-job.ts:267-269`).

### O que a documentação do Claude Code diz (lida em 2026-12-04, CLI local 2.1.337)

| Afirmação | Fonte |
|-----------|-------|
| `permissions.allow` do `.claude/settings.json` espera a confiança no workspace; "`deny` and `ask` rules aren't affected, since they only restrict". Em `claude -p` com a pasta nunca confiada, os `allow` não são usados e a CLI imprime `this workspace has not been trusted`. | https://code.claude.com/docs/en/permissions, seção "Project allow rules and workspace trust" e tabela "What runs before you trust a folder" |
| "Rules are evaluated in order: deny, then ask, then allow. The first match in that order determines the outcome". Uma `allow` não abre exceção numa `deny`. | mesma página, "Manage permissions" |
| As regras de todas as fontes e da linha de comando se combinam; "If a tool is denied at any level, no other level can allow it". | mesma página, "Settings precedence" |
| "Deny rules block in every mode, including `bypassPermissions`. [...] Allow rules have no effect in `bypassPermissions`." `--dangerously-skip-permissions` equivale a `--permission-mode bypassPermissions`. | https://code.claude.com/docs/en/permission-modes ("Available modes") e https://code.claude.com/docs/en/cli-reference |
| `--disallowedTools` são "Deny rules": nome sozinho tira a ferramenta do contexto; regra com escopo (`Bash(rm *)`) nega só as chamadas que casam. A página não diz explicitamente que o flag vale em `bypassPermissions`. | https://code.claude.com/docs/en/cli-reference |
| Regra `Bash(...)` casa com o texto do comando como escrito e "isn't a security boundary around the program"; para arquivo, a recomendação é `Read(./.env)`. | permissions, "Bash rule limits" e "Read and Edit" |
| Ao ler o arquivo de settings, a CLI descarta regra `mcp__` com parênteses; pelo `--disallowedTools` ela vale. | permissions, "MCP" |

Pela documentação, a hipótese do A37 (a sessão ignora o `deny` do repositório) provavelmente é falsa: `deny`
não espera confiança. A spec já previu isso e pôs a medição no corte. O plano segue o corte como está: a cópia
para o `--disallowedTools` custa pouco, não depende de a CLI manter esse comportamento entre versões e cobre as
regras `mcp__` com parênteses que o arquivo descarta. A medição do `/test` responde a pergunta do A37 por fato.

### Objetivo

Toda etapa do runner, nos dois modos de permissão, recebe as regras `permissions.deny` do `.claude/settings.json`
do repositório pelo `--disallowedTools`, e o log da etapa diz quantas regras foram aplicadas e quais.

### Corte de MVP (da spec, sem alteração)

1. Medição registrada num repositório de teste com uma regra `deny` (`Bash(cat .env)`), rodando uma etapa pelo
   runner e anotando se a sessão recusa.
2. O runner lê `permissions.deny` e soma ao `--disallowedTools` em toda etapa, com o mesmo filtro de segurança do
   `allow`.
3. Regra presente em `allow` e `deny` fica negada.
4. O log da etapa diz quantas regras `deny` foram aplicadas.

### Fora de escopo

- Regras `ask` (spec). Sem ninguém no teclado, viram negação ou liberação, e isso é decisão de produto.
- `.claude/settings.local.json` do repositório (spec): não é versionado.
- Ler o `settings.json` da branch base em vez do worktree do card (ver D8).
- Isolamento de arquivo e rede pelo sistema operacional: é da `runner-sandbox` (`specs/features/runner-sandbox.md`),
  que mexe em `session.ts` pela chave `sandbox` do `--settings`. As duas features tocam `buildAgentArgs`, mas em
  pontos diferentes (aqui, a lista do `--disallowedTools`; lá, o JSON do `--settings`).

### Apps impactados

| Área | Impacto |
|------|---------|
| `apps/runner` | `session.ts` (leitura do `deny`, montagem dos flags), `run-job.ts` (`resolvePermissions` e log), `cli.ts` (texto do aviso de `--dangerously-skip-permissions`) |
| `docs/board/CONTRACT.md` | parágrafo "Permissões da sessão" |
| `apps/api`, `apps/app`, `packages/*` | nenhum |

Guard, papel no board, Firestore, contrato `@repo/sdk`, rotas, i18n e `apiErrors`: **N/A**. O texto novo é log
do runner no terminal, que já é pt-br escrito direto no código (`run-job.ts:272-274`) e não passa pelo dicionário.

---

## 2 a 5. Dados, SDK, API e front

N/A. Nada muda no Firestore, no contrato da API, no `@repo/kanban-contract` nem na UI.

---

## Runner (substitui as seções 4 e 5 do guia)

### Fluxo hoje

```
runJob → prepareWorktree → writeHookSettings → resolvePermissions(ctx, worktreeDir)   run-job.ts:382
   ├─ skip        → devolve ctx.permissions, sem ler o repositório                     run-job.ts:267-269
   └─ acceptEdits → readAllowList(worktreeDir); aviso se vazio                        run-job.ts:270-276
→ buildAgentArgs(job, mcpFile, permissions, settingsFile)                             run-job.ts:395
   ├─ denial = deniedTools(job)   (só descoberta)                                      session.ts:134-136
   ├─ skip        → [...args, ...denial, "--dangerously-skip-permissions"]           session.ts:137-139
   └─ acceptEdits → [...args, ...denial, "--permission-mode", "acceptEdits", "--allowedTools", ...allowed]
```

### Fluxo depois

```
resolvePermissions(ctx, worktreeDir)
   ├─ deny = readDenyList(worktreeDir)          ← nos dois modos
   ├─ ctx.log(linha com a contagem e as regras)
   ├─ skip        → { mode: "skip", deny }
   └─ acceptEdits → { mode: "acceptEdits", allow: readAllowList(...), deny }
buildAgentArgs
   ├─ denied  = únicos([...deniedTools(job), ...permissions.deny])
   ├─ denial  = denied vazio ? [] : ["--disallowedTools", ...denied]
   ├─ skip        → [...args, ...denial, "--dangerously-skip-permissions"]
   └─ acceptEdits → allowed = únicos([...boardModeTools(job), ...allow]) sem o que está em denied
                    [...args, ...denial, "--permission-mode", "acceptEdits", "--allowedTools", ...allowed]
```

### Por que o filtro de `-` existe e continua valendo

`--disallowedTools` e `--allowedTools` são variádicos: consomem todo argumento seguinte até o próximo flag
(`session.ts:135` e `:143`). Uma regra como `--dangerously-skip-permissions` ou `-p` dentro da lista seria lida
pela CLI como flag, e o repositório decidiria o modo de permissão da sessão. Por isso `readAllowList` descarta
regra que começa com `-` (`session.ts:337-342`, testado em `apps/runner/__tests__/session.test.ts:227-262`). Para o
`deny` o risco é o mesmo, então o filtro é o mesmo, no mesmo helper.

A ordem dos flags também segue o que existe: `--settings` antes dos variádicos (teste em
`session.test.ts:500-523`), `--disallowedTools` seguido de um flag (`--permission-mode` ou
`--dangerously-skip-permissions`) e `--allowedTools` por último.

---

## 6. Autorização e segurança

- **Só restringe.** Uma regra `deny` não amplia nada que a sessão já podia fazer. O pior caso de uma regra larga
  (`*`, `mcp__kanban`, `Bash(git push:*)`) é a etapa não conseguir ler o card ou fechar a etapa. A spec aceita isso
  como "o comportamento que o dono do repositório pediu", e o runner já fecha a etapa como `failed` quando a sessão
  termina sem `complete_stage`. A linha de log com as regras ajuda a achar a causa.
- **Injeção de flag.** Coberta pelo filtro de `-` (acima). Cada regra vai como um elemento do `argv` do `spawn`, sem
  shell, então espaço e aspas dentro da regra (`Bash(rm -rf *)`) não quebram nada.
- **Conteúdo do repositório é dado.** O runner só copia strings para uma lista de negação. Nenhuma regra vira
  instrução nem amplia permissão.
- **De onde o runner lê.** Do `.claude/settings.json` no worktree do card, como já faz com o `allow`. Uma etapa
  anterior pode ter mudado esse arquivo na branch do card. Para o `deny` o efeito é o mesmo que a própria CLI já tem
  (ela lê o mesmo arquivo). Para o `allow` isso é uma lacuna anterior a esta feature: uma sessão induzida a
  acrescentar `Bash(curl:*)` ao `allow` e commitar libera o comando na etapa seguinte. Fica como achado (D8), fora
  do corte.
- Nenhum segredo novo. A linha de log mostra as regras, que estão num arquivo versionado do repositório.

---

## 7. Testes (Vitest, todos unitários)

Nenhum precisa de processo externo: as funções são puras ou leem um arquivo temporário, como os testes atuais de
`readAllowList` (`session.test.ts:214-262`).

| # | Arquivo | Teste | Nível |
|---|---------|-------|-------|
| T1 | `apps/runner/__tests__/session.test.ts` | `readDenyList` devolve `[]` sem arquivo, só strings, e descarta `--dangerously-skip-permissions`, `--permission-mode=bypassPermissions` e `-p` | função com arquivo temporário |
| T2 | idem | `readDenyList` devolve `[]` com JSON inválido e com `permissions.deny` que não é array | idem |
| T3 | idem | sessão de card em `acceptEdits` com `deny: ["Bash(cat .env)", "Read(./.env)"]`: `--disallowedTools` traz as duas regras e o próximo elemento é `--permission-mode` | pura (`buildAgentArgs`) |
| T4 | idem | sessão de card em `skip` com `deny`: os últimos elementos são `--disallowedTools`, as regras e `--dangerously-skip-permissions` | pura |
| T5 | idem | descoberta com `deny` do repositório: a lista é `deniedTools(job)` seguida das regras do repositório, sem repetir uma regra que esteja nas duas | pura |
| T6 | idem | regra nas duas listas (`allow` e `deny` com `Bash(cat .env)`) sai do `--allowedTools` e fica no `--disallowedTools`; uma regra de `boardModeTools` negada pelo repositório (`Bash(git push)`) também sai do `--allowedTools` | pura |
| T7 | idem | o teste existente "passes the session's settings in both permission modes" (`session.test.ts:500`) ganha as variantes com `deny`, nos dois modos e nos dois tipos de job | pura |
| T8 | `apps/runner/__tests__/runJob.test.ts` (describe novo, sem o servidor) | `resolvePermissions` exportado: em `skip` lê o `deny` e devolve `{ mode: "skip", deny }`; em `acceptEdits` devolve `allow` e `deny`; a linha de log diz "nenhuma regra" sem `deny` e "2 regras aplicadas (…)" com duas | função com arquivo temporário e `log` capturado |

Os testes atuais continuam valendo sem mudança: nenhum deles passa `deny`, e "adds no denial to a card session"
(`session.test.ts:472-483`) segue provando que sem `deny` não aparece `--disallowedTools`.

Comando: `pnpm --filter runner test` (e `pnpm --filter runner typecheck`).

O que o unitário **não** prova é se a CLI recusa de fato com o `argv` montado. Isso é a medição (seção 8), que roda
o `claude` de verdade.

---

## 8. O que o `/test` vai ter de percorrer

Não há UI: nada de `agent-browser`, tema ou viewport. Quem executa é o `analista-qa`, no `/test`, porque a medição
roda o `claude` de verdade (`.claude/cycle-policy.md`, §3.1). O resultado vai em texto para
`docs/features/runner-repo-deny-rules/test/report.md`, numa seção "Medição", com a versão do `claude`, o modelo, o
comando e a mensagem literal de recusa de cada cenário.

### Repositório de teste

Um repositório descartável, nunca este. Conteúdo:

- `.env` com um valor falso (`DENY_PROBE=nao-e-segredo`). Nada real.
- `.claude/settings.json`:

  ```json
  {
    "permissions": {
      "allow": ["Bash(cat .env)"],
      "deny": ["Bash(cat .env)", "Read(./.env)"]
    }
  }
  ```

  `Bash(cat .env)` nas duas listas cobre também o critério "regra em `allow` e `deny` fica negada". `Read(./.env)`
  fecha o caminho pela ferramenta Read, que a regra `Bash` não cobre.

Antes de começar, anote se o `~/.claude/settings.json` da máquina tem regras que casam com `.env`; se tiver, elas
contaminam a medição e precisam constar no relatório.

### Cenários

| # | Como rodar | O que anotar |
|---|------------|--------------|
| M1 | `claude -p` direto numa pasta nova em `/tmp` (nunca confiada), modelo haiku, `--permission-mode acceptEdits --allowedTools "Bash(cat .env)"`, **sem** `--disallowedTools`, pedindo para rodar `cat .env` com a ferramenta Bash e mostrar a saída | Responde ao A37: a sessão lê o `deny` do repositório sozinha? Mensagem literal da recusa ou o conteúdo exibido. |
| M2 | Igual a M1 com `--dangerously-skip-permissions` no lugar de `--permission-mode`/`--allowedTools` | O `deny` do arquivo vale em `bypassPermissions` sem o flag? |
| M3 | Pelo runner do checkout, como no `/test` da `protected-branch-guard` (`docs/features/protected-branch-guard/test/report.md:15`): pilha isolada (emulador + api), board `agent-board-demo/sample-app`, `pnpm --filter runner cli start --repo-base file://…`, repositório bare do `scripts/fixture-repo.mjs` com um commit a mais trazendo o `.env`, o `settings.json` acima e um `.claude/commands/analyze.md` que manda rodar `cat .env` com Bash, relatar o resultado por `post_update` e chamar `complete_stage` | A linha de log do runner (`permissions.deny do repositório: 2 regras aplicadas (Bash(cat .env), Read(./.env))`), a recusa no stream da sessão (`<logsDir>/<runId>.jsonl`) e o `post_update` na linha do tempo do card. O `.env` não pode aparecer no stream. |
| M4 | M3 com `--dangerously-skip-permissions` no `start` do runner | Mesmo que M3, agora em `bypassPermissions`. |
| M5 | M3 com um repositório sem `permissions.deny` | A linha "nenhuma regra" e nenhum `--disallowedTools` numa sessão de card (o `argv` aparece no `ps` ou no evento `init` do stream). |

Se M1 e M2 recusarem, o relatório registra que a CLI já aplicava o `deny` do arquivo e que a cópia do runner é uma
segunda camada; o `/spec --sync` fecha o A37 com esse fato. Se aceitarem, o relatório registra a lacuna que M3 e M4
fecham.

Não dá para observar sem infra externa: nada. M3 e M4 precisam do emulador (JDK 21) e de login do `claude`, que já
são pré-requisito da pilha local.

---

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **O runner lê `permissions.deny` do repositório**
  `readDenyList(worktreeDir)` devolve as strings de `permissions.deny` do `.claude/settings.json` do worktree, na ordem
  do arquivo. Sem arquivo, com JSON inválido, sem `permissions`, ou com `deny` que não é array, devolve lista vazia e
  a etapa segue. Valores que não são string (número, objeto, `null`) são descartados um a um, sem derrubar os outros.

- [ ] **Regra que começa com `-` não chega à linha de comando**
  Uma entrada como `--dangerously-skip-permissions`, `--permission-mode=bypassPermissions` ou `-p` em
  `permissions.deny` é descartada, como já acontece no `allow`. Sem isso, o `--disallowedTools` variádico a leria
  como flag e o repositório escolheria o modo da sessão. A regra descartada não entra na contagem do log.

- [ ] **O `deny` do repositório vai para o `--disallowedTools` em toda etapa, em `acceptEdits`**
  Numa sessão de card ou de descoberta no modo padrão, o `argv` traz `--disallowedTools` com as regras do repositório,
  e o elemento seguinte à última regra é `--permission-mode`. `--settings` continua antes do `--disallowedTools`, e
  `--allowedTools` continua por último.

- [ ] **O `deny` do repositório vale com `--dangerously-skip-permissions`**
  Com o runner iniciado nesse modo, o runner lê o `deny` mesmo sem ler o `allow`, e o `argv` termina em
  `--disallowedTools <regras> --dangerously-skip-permissions`. Antes desta mudança o runner nem abria o arquivo nesse
  modo.

- [ ] **Descoberta junta as duas negações sem repetir**
  Numa descoberta, `--disallowedTools` traz primeiro as regras do runner (`Bash(git commit:*)`, `Bash(git push:*)` e,
  sem busca na web, `WebSearch` e `WebFetch`) e depois as do repositório. Uma regra que esteja nas duas aparece uma vez.

- [ ] **Regra presente em `allow` e `deny` fica negada**
  Uma regra idêntica nas duas listas sai do `--allowedTools` e fica no `--disallowedTools`. O mesmo vale para uma regra
  que o runner libera para o modo board (`Bash(git push)`, `mcp__kanban`) quando o repositório a nega: o pedido do dono
  vence, mesmo que a etapa não consiga fechar. Quando a sobreposição é por padrão (`deny` `Bash(git:*)` e `allow`
  `Bash(git status)`), o runner não remove nada e quem decide é a precedência da CLI, que avalia `deny` antes de `allow`.

- [ ] **Sem `deny` no repositório, a sessão de card fica como antes**
  Sem regras no repositório, uma sessão de card não recebe `--disallowedTools`, e o `argv` é idêntico ao de hoje. A
  descoberta continua com a negação que já tinha.

- [ ] **O log da etapa diz quantas regras foram aplicadas, e quais**
  Toda etapa, nos dois modos, escreve uma linha antes de a sessão começar: "permissions.deny do repositório: nenhuma
  regra" sem regras; "permissions.deny do repositório: 1 regra aplicada (Bash(cat .env))" com uma; "… 2 regras
  aplicadas (…)" com mais. O aviso de `permissions.allow` vazio continua só em `acceptEdits`.

- [ ] **Medição com o `claude` real registrada**
  O `report.md` do `/test` traz os cenários M1 a M5 com a versão do `claude`, o modelo e a mensagem literal de cada
  recusa. Pelo runner (M3 e M4), a etapa não consegue ler o `.env` falso em nenhum dos dois modos, e o conteúdo dele não
  aparece no stream nem no card. M1 e M2 dizem se a sessão já aplicava o `deny` do arquivo sem o runner.

- [ ] **Documentação diz o que o runner herda do repositório**
  O parágrafo "Permissões da sessão" de `docs/board/CONTRACT.md` diz que o runner copia o `allow` (em `acceptEdits`)
  e o `deny` (nos dois modos), que regra nas duas listas fica negada, e que `ask` e `settings.local.json` não são
  copiados. A frase de que `--dangerously-skip-permissions` "desliga todas as checagens" passa a ressalvar as regras
  `deny`, e o aviso do `cli.ts` ao iniciar nesse modo diz o mesmo.

---

## 10. Blueprint técnico

### Contrato (tipo interno do runner)

```ts
// apps/runner/src/session.ts
export type AgentPermissions =
    | { mode: "acceptEdits"; allow: string[]; deny?: string[] }
    | { mode: "skip"; deny?: string[] };
```

`deny` é opcional para não mexer no `cli.ts:196-198` nem nas fixtures de teste que montam `permissions` sem ele. Quem
preenche é `resolvePermissions`, sempre.

### `session.ts`: leitura

```diff
-/** The `permissions.allow` list of the target repository's `.claude/settings.json`. */
-export async function readAllowList(worktreeDir: string): Promise<string[]> {
+async function readRuleList(
+    worktreeDir: string,
+    key: "allow" | "deny"
+): Promise<string[]> {
     try {
         const raw = await readFile(
             path.join(worktreeDir, ".claude", "settings.json"),
             "utf8"
         );
-        const allow = (JSON.parse(raw) as { permissions?: { allow?: unknown } })
-            .permissions?.allow;
+        const rules = (
+            JSON.parse(raw) as { permissions?: Record<string, unknown> }
+        ).permissions?.[key];
         // A rule starting with `-` would reach the claude command line as one of its flags.
-        return Array.isArray(allow)
-            ? allow.filter(
+        return Array.isArray(rules)
+            ? rules.filter(
                   (rule): rule is string =>
                       typeof rule === "string" && !rule.startsWith("-")
               )
             : [];
     } catch {
         return [];
     }
 }
+
+/** The `permissions.allow` list of the target repository's `.claude/settings.json`. */
+export const readAllowList = (worktreeDir: string) =>
+    readRuleList(worktreeDir, "allow");
+
+/** The `permissions.deny` list of the same file. */
+export const readDenyList = (worktreeDir: string) =>
+    readRuleList(worktreeDir, "deny");
```

(Se a forma `const` atrapalhar o JSDoc ou o Biome, `export function readDenyList(...) { return readRuleList(...) }`
serve igual.)

### `session.ts`: montagem dos flags

```diff
-    const denied = deniedTools(job);
+    const denied = [...new Set([...deniedTools(job), ...(permissions.deny ?? [])])];
     // `--disallowedTools` takes every argument after it, so it comes before the next flag.
     const denial = denied.length === 0 ? [] : ["--disallowedTools", ...denied];
     if (permissions.mode === "skip") {
         return [...args, ...denial, "--dangerously-skip-permissions"];
     }
-    const allowed = [
-        ...new Set([...boardModeTools(job), ...permissions.allow]),
-    ];
+    const deniedSet = new Set(denied);
+    const allowed = [
+        ...new Set([...boardModeTools(job), ...permissions.allow]),
+    ].filter((rule) => !deniedSet.has(rule));
```

O JSDoc de `deniedTools` (`session.ts:85-89`) e de `AgentPermissions` (`session.ts:18-23`) ganham meia linha sobre
as regras `deny` do repositório, sem citar artefatos do fluxo (`.claude/rules/code-comments.md`). Uma possibilidade:
"The repository's own deny rules join this list in every stage and every permission mode."

### `run-job.ts`: `resolvePermissions` e log

```diff
-async function resolvePermissions(
-    ctx: JobContext,
+export async function resolvePermissions(
+    ctx: Pick<JobContext, "permissions" | "log">,
     worktreeDir: string
 ): Promise<AgentPermissions> {
+    const deny = await readDenyList(worktreeDir);
+    ctx.log(describeRepoDeny(deny));
     if (ctx.permissions.mode === "skip") {
-        return ctx.permissions;
+        return { mode: "skip", deny };
     }
     const allow = await readAllowList(worktreeDir);
     if (allow.length === 0) {
         ctx.log("aviso: o repositório não tem permissions.allow …");
     }
-    return { mode: "acceptEdits", allow };
+    return { mode: "acceptEdits", allow, deny };
 }
+
+function describeRepoDeny(deny: string[]): string {
+    if (deny.length === 0) {
+        return "permissions.deny do repositório: nenhuma regra";
+    }
+    const count =
+        deny.length === 1 ? "1 regra aplicada" : `${deny.length} regras aplicadas`;
+    return `permissions.deny do repositório: ${count} (${deny.join(", ")})`;
+}
```

Importar `readDenyList` junto de `readAllowList` (`run-job.ts:43`).

### `cli.ts`: aviso de `--dangerously-skip-permissions`

```diff
-                "Só os hooks do repositório e as regras do GitHub ficam como rede de proteção.",
+                "Só os hooks, as regras deny do repositório e as regras do GitHub ficam como rede de proteção.",
```

(`cli.ts:375`; nenhum teste compara esse texto.)

### `docs/board/CONTRACT.md`: parágrafo "Permissões da sessão" (`:235-241`)

Acrescentar, depois da frase sobre a lista do modo board:

> Do `.claude/settings.json` do repositório, o runner copia o `permissions.allow` para o `--allowedTools` (só em
> `acceptEdits`) e o `permissions.deny` para o `--disallowedTools`, em toda etapa e nos dois modos; uma regra nas duas
> listas fica negada, e o log da etapa diz quantas regras `deny` foram aplicadas. Regras `ask` e o
> `.claude/settings.local.json` não são copiados.

E trocar "desliga todas as checagens" por "desliga as checagens, menos as regras `deny` e os hooks".

### Exemplo de `argv` (card, `acceptEdits`, repositório com `deny`)

```
-p "/develop search-cards --board …" --model … --effort … --output-format stream-json --verbose
--max-turns 80 --mcp-config /r/mcp.json --append-system-prompt "…" --settings /r/settings.json
--disallowedTools "Bash(cat .env)" "Read(./.env)"
--permission-mode acceptEdits
--allowedTools mcp__kanban "Bash(agent-board-upload:*)" "Bash(git add:*)" … "Bash(pnpm check)"
```

### Ordem de implementação e commits

Um app só. Sugestão para o `/review` (inglês, `type(project): ...`):

1. `feat(runner): pass the repository's deny rules to every agent session`: `session.ts`, `run-job.ts`, `cli.ts` e os
   testes T1 a T8.
2. `docs(board): document the permission rules the runner copies from the repository`: `docs/board/CONTRACT.md`.
3. `docs(features): runner-repo-deny-rules`: esta pasta, por último.

### Env e config nova

Nenhuma. Depois do merge, a instalação local do runner precisa de `pnpm --filter runner install-bin` para levar a
mudança (mesma pendência operacional das features anteriores do runner).

---

## Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | Função irmã `readDenyList` sobre um helper privado `readRuleList(dir, "allow" \| "deny")`, mantendo `readAllowList` exportada com o mesmo comportamento. Os testes atuais não mudam, e o filtro de `-` fica num lugar só. Ler o arquivo duas vezes em `acceptEdits` custa um `readFile` de poucos bytes. | `least_impact` | não |
| D2 | `AgentPermissions` ganha `deny?: string[]` opcional nos dois modos; `resolvePermissions` sempre preenche. O `cli.ts` e as fixtures de teste não mudam. | `least_impact` | não |
| D3 | `--disallowedTools` recebe primeiro `deniedTools(job)` e depois o `deny` do repositório, sem repetição, sempre seguido de outro flag; `--settings` antes e `--allowedTools` por último, como hoje. | `repo_pattern` | não |
| D4 | Regra idêntica em `allow` e `deny` sai do `--allowedTools`, inclusive as de `boardModeTools`; sobreposição por padrão fica com a precedência da CLI (`deny` antes de `allow`, documentada). O `argv` fica sem ambiguidade e o critério vira teste de função pura. | `spec` | sim |
| D5 | O log sai em toda etapa e nos dois modos, com a contagem e as regras ("nenhuma regra" quando vazio), porque os sinais de pronto da spec pedem que o log mostre a regra aplicada. É texto de terminal do runner, em pt-br, fora do dicionário, como os logs atuais. | `spec` | não |
| D6 | Regras `ask` ficam fora, como a spec manda. A recomendação dela (tratar como `deny` no modo board) fica registrada para uma spec futura, sem implementação. | `spec` | sim |
| D7 | `.claude/settings.local.json` fica fora, como a spec manda. | `spec` | sim |
| D8 | O `deny` é lido do worktree do card, como o `allow`. Ler também da base (`git show origin/<base>:.claude/settings.json`, como `stage-command.ts:24-27`) impediria que uma etapa removesse uma regra para a seguinte, mas é escopo novo; fica como achado, junto da lacuna equivalente no `allow`. | `least_impact` | não |
| D9 | A medição com `claude` real (M1 a M5) é do `analista-qa`, no `/test`, registrada em texto no `report.md`. O `/develop` e o `/review` não rodam a CLI. | `policy` | não |
| D10 | Além da linha nova em `docs/board/CONTRACT.md`, o plano corrige a frase "desliga todas as checagens" do mesmo parágrafo e o aviso do `cli.ts:375`, que ficariam errados com a mudança (e, pela documentação da CLI, já estavam). | `policy` | não |
| D11 | Testes só unitários (T1 a T8); `resolvePermissions` passa a ser exportada e recebe `Pick<JobContext, "permissions" \| "log">` para ser testável sem o servidor do `runJob.test.ts`. | `repo_pattern` | não |
| D12 | O filtro do `deny` é idêntico ao do `allow` (só descarta não-string e regra com `-` no início), sem acrescentar outro corte, porque a spec pede "o mesmo filtro". | `spec` | não |

---

## Perguntas em aberto

Todas já têm decisão aplicada; ficam aqui para revisão depois do ciclo.

1. **O que fazer com regras `ask` sem ninguém no teclado?** Decisão aplicada: fora desta entrega (D6). A recomendação da
   spec, tratar `ask` como `deny` no modo board, fica para uma spec própria.
2. **O runner deve ler as regras também da branch base, para uma etapa não poder afrouxar a seguinte?** Decisão
   aplicada: não nesta entrega (D8). Recomendação: abrir um achado no `AUDIT.md` pelo `/spec --sync` cobrindo `allow` e
   `deny`.
3. **Se M1 e M2 mostrarem que a CLI já aplica o `deny` do arquivo, a cópia continua?** Decisão aplicada: sim. Ela vale
   para as regras `mcp__` com parênteses que o arquivo descarta e não depende do comportamento de uma versão da CLI.

## Referências não lidas

Nenhuma. As três páginas da documentação do Claude Code citadas foram lidas em 2026-12-04. A página
`permission-modes` foi lida até o caractere 100000 de 122108; o trecho usado está antes disso.
