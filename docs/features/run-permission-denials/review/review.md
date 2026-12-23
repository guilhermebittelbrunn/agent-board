# Revisão: permissões negadas da execução

Revisão em modo board, dentro de um ciclo. Escopo: `git diff origin/main...HEAD` (42 arquivos, 5 commits do
`/develop`) mais as correções desta etapa.

## Branch

- `feat/run-permission-denials`, reutilizada. No modo board quem nomeia a branch é o board, e ela já veio no disparo.
- Base `origin/main`, já mergeada, sem nada novo.
- Regex do `git-commits.md`: passou (`branch OK: feat/run-permission-denials`).

## Revisão: run-permission-denials

### 🔴 Bloqueante

Nenhum. Nada aqui exige reimplementar.

### 🟡 Atenção

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `apps/runner/src/permission-denial.ts:152` | Um comando composto com o mesmo subcomando duas vezes (`pnpm a && pnpm a`) gerava duas regras iguais. O app usa a regra como `key` em `RunPermissionDenials.tsx` e o React acusaria chave duplicada, além de mostrar o mesmo botão de copiar duas vezes. | Corrigido: `suggestAllowRules` tira as repetidas antes de conferir máscara e tamanho. |
| 🟡 | `apps/runner/src/permission-denial.ts:23` e `:124` | O `splitShell` acompanha aspas mas não acompanha escape com barra invertida. Em `echo \"a && b\"` ele trata o `&&` como se estivesse entre aspas, devolve uma parte só e a regra sugerida não corresponde a nenhum subcomando que o Claude Code compara. Isso contraria o critério "sem sugestão quando ela seria errada". | Corrigido: parte de Bash com `\` não gera regra, como já acontecia com `*`. O `splitShell` continua igual, então a classificação de bloqueio (`blockedBy`) não muda. |
| 🟡 | `apps/runner/src/session-log.ts:145-170` | Negação que não veio de falta de `allow` recebe sugestão de `allow` mesmo assim. Dois casos: (a) com `--dangerously-skip-permissions` (`permissions.mode === "skip"`) nenhuma regra de `allow` é necessária, então só sobra negação por `deny` ou por hook; (b) os hooks do runner (branch protegida, `gitleaks`) recusam chamadas que já casam com uma regra de `allow`, como `git commit:*`. Se o hook gerar entrada em `permission_denials`, o card sugere uma regra que já existe ou que não passa pelo hook. | Não corrigido. Depende de medir se uma recusa de hook PreToolUse aparece no stream (lista do `/test`). Corrigir pede um motivo novo no contrato e outra frase no lugar de `noRule`. Ficou como sugestão. |
| 🟡 | `apps/app/.../RunPermissionDenials.tsx:26` | `missing = total - events.length`. Durante a execução, o heartbeat leva a contagem total, mas o lote leva só os 100 eventos mais antigos ainda não confirmados. A tela pode dizer que "N negações mais antigas saíram do registro" quando elas apenas ainda não chegaram. Some no lote seguinte ou no `finish`. | Não corrigido (menor impacto). Fica na lista do `/test`, junto do F2. |

### 🟢 Sugestão / nit

- `apps/runner/src/permission-denial.ts:63`: `&` isolado recusa o comando inteiro, e isso inclui `2>&1`, comum em
  comando de agente (`pnpm test 2>&1`). Resultado conservador: o item aparece sem regra. Não gera regra errada.
- `apps/runner/src/session-log.ts:181`: `toolUses` guarda o `input` inteiro de toda chamada da sessão, inclusive o
  `content` de cada `Write`. A negação só precisa de `command`, `url`, `file_path`, `path`, `notebook_path` e dos
  campos que o `toolDetail` lê. Numa sessão longa isso ocupa alguns MB na memória do runner até o fim da etapa.
- Comando com caminho absoluto do worktree (`cd /Users/<pessoa>/.agent-board-runner/worktrees/<id> && ...`) não
  gera regra, porque o `redactHome` mudaria a regra. É o comportamento certo: a regra não serviria na execução
  seguinte, que roda em outro worktree.
- A regra sai crua no clipboard (`Bash(git commit -m "x")`). Para colar dentro do array JSON do
  `.claude/settings.json`, a pessoa precisa escapar as aspas. O texto de `intro` manda colar em
  `permissions.allow` sem avisar isso.
- `Read(~/)` ou `Read(//etc)` saem quando o agente tenta um Grep sobre a home ou sobre uma pasta do sistema. A
  regra corresponde ao alcance da chamada, mas libera a pasta inteira. Não há aviso de regra larga na tela.

### ✅ OK

- Contrato: evento `denial` no `discriminatedUnion` com `refine` (Zod 4 aceita), limites
  `RUN_SESSION_DENIAL_RULE_MAX`/`RUN_SESSION_DENIAL_RULES_MAX` espelhados no runner e cobertos pelo
  `runnerConstants.test.ts`. `permissionDenials` com `.optional().catch(undefined)` no heartbeat e no `finish`:
  valor inválido é ignorado sem recusar o corpo.
- Máscara: o trecho passa por `redactHome` e `maskSecrets` antes do `clip` (`session-log.ts:155-160`), na mesma ordem
  do evento `tool`. A regra só é sugerida se a máscara não mudar nada nela. A API mascara de novo `detail` e
  `rules` em `maskEvent` antes de gravar.
- Tamanho: o lote continua sob `BATCH_MAX_BYTES` (64 KiB) pelo `withinBatchBytes`, e o documento sob
  `RUN_SESSION_MAX_BYTES` pelo `appendSessionEvents`, que já conta bytes do evento novo. Pior caso por evento:
  cerca de 2,7 KB (200 de trecho + 5 regras de 500).
- Dedupe por `tool_use_id`: o `Set` `denied` impede contar o mesmo id no evento de sistema e no `result`. Id do
  `result` sem `tool_use` visto é ignorado, o que barra a sessão anterior num `--resume`.
- Bloqueio do runner e do repositório: `blockedBy` testa primeiro `deniedTools(job, ctx.home)`, com as mesmas regras
  passadas em `--disallowedTools`, e depois o `permissions.deny`. Com bloqueio, `rules` sai vazio, e o contrato
  recusa evento bloqueado com regra.
- Sintaxe da regra: `Bash(<parte exata>)`, sem `*`. Caminho em `./`, `~/` ou `//`, que é a convenção do
  `sandbox.ts`. `WebFetch(domain:<host>)`. Parênteses entre aspas passam, e o parser de regra do próprio runner
  (`RULE_FORM`, guloso até o último `)`) lê certo. Como o Claude Code lê a mesma regra está na lista do `/test`.
- Compatibilidade: runner antigo com API nova não manda o campo, e o mapper lê `0`. App com API antiga lê
  `undefined > 0` como falso. Runner novo com API antiga perde o lote com negações, como o handoff e a seção 12 do
  plano já registram (ordem de publicação).
- API: as rotas de heartbeat e `finish` continuam atrás do `requireRunnerApi` e da checagem `run.runnerId`. Nenhuma
  rota nova. A contagem entra na mesma transação dos turnos.
- i18n: todo texto visível do app vem de `cardDetail.runs` em `boards.ts`, inclusive o `aria-label` do botão
  (`copyAria: "Copiar a regra {rule}"`) e o rótulo "Permissão negada" da linha do tempo. Os textos do runner
  (`report.ts`) e da nota de `finish` (`runner-finish.ts`) ficam no código, como o resto desses arquivos.
- UI por leitura: trecho e regra renderizados como texto (React escapa), `min-w-0` e `[overflow-wrap:anywhere]` no
  trecho longo, copiar pelo `RunnerCommandLine` existente (`aria-live`, foco visível no `code` rolável). A contagem em
  `text-warning` vem com texto, não só cor. O diff não tem animação nova, então a `review-animations` não se aplica.
- Segurança (skill `security-audit`, modo guidance): nenhum achado confirmado. Fronteiras olhadas: sessão do agente
  (pode ser induzida pelo conteúdo do card) para runner, runner para API, API para quem vê o card e copia a regra.
  A regra sugerida nunca é mais larga que a chamada negada: `*` e `\` não geram regra, e segredo detectado zera a
  sugestão. Resíduo: um segredo que nenhum padrão de `maskSecrets` reconhece (`curl -u admin:<senha>`) chega ao
  card no trecho, que agora mostra o comando do Bash e não a `description`. É a escolha da spec ("o trecho do
  comando"), e quem vê o card já tem acesso ao repositório.

### 👁 Verificar no `/test`

1. **Formato real do `system/permission_denied` e ausência de duplicata com o `result`** (a afirmação de maior risco:
   o corte inteiro depende dela). Repro: F5 do plano, `claude -p "rode ls /" --output-format stream-json --verbose
   --allowedTools Read`, passando o stream por `createSessionLog`. Registrar os campos que o evento trouxe e conferir
   `denialCount() === 1`.
2. **Negação por `deny` gera o evento?** Repro: o mesmo com `--disallowedTools "Read(~/.ssh/**)"` e um pedido de ler
   `~/.ssh/config`. Esperado: item com "Bloqueio do runner".
3. **Recusa de hook PreToolUse aparece em `permission_denials`?** Repro: sessão com o hook de branch protegida do
   runner e um pedido de `git push origin main`. Se aparecer, o card sugere `Bash(git push origin main)`, que o hook
   continua recusando: confirma o terceiro achado 🟡.
4. **A regra copiada libera o comando.** Repro: F5 com a regra sugerida em `--allowedTools`. Incluir uma regra com
   parênteses entre aspas (`echo "(x)"`) e um caminho com parênteses (`Read(./apps/api/app/(routes)/x.ts)`), para
   confirmar que o Claude Code lê a regra sem escapar `(`/`)`.
5. **Contagem viva e "saíram do registro" falso.** Repro: `STUB_DENIALS=1 STUB_HANG=1` (F2). Conferir que a linha
   mostra a contagem antes do fim e se a frase "N negações mais antigas saíram do registro" aparece enquanto o lote
   ainda não chegou.
6. **Visual.** Bloco "Permissões negadas" e contagem na linha, em claro, escuro e 390 px, com papel `viewer`. Repro:
   pilha local com `STUB_DENIALS=1` (F1). Conferir o contraste de `text-warning` no tema claro, a rolagem horizontal
   da regra pelo teclado e o `h4` do bloco dentro do item do acordeão.
7. **Nota de `finish` na linha do tempo e `failureSummary`.** Repro: F3 com `STUB_OUTCOME=none`. Até aqui a nota só
   foi medida por teste de rota.

## Correções aplicadas

- `apps/runner/src/permission-denial.ts:157`: `suggestAllowRules` passa as regras por um `Set` antes de conferir
  máscara e tamanho.
- `apps/runner/src/permission-denial.ts:21-23` e `:124`: constante `INEXACT_RULE_PART = /[*\\]/` no lugar do
  `part.includes("*")`. Parte com barra invertida não gera regra.
- `apps/app/.../RunPermissionDenials.tsx:33-35`: o título do bloco passou de `h3` para `h4`. O `AccordionTrigger` do
  design system já fica dentro de um `h3` (`AccordionPrimitive.Header`), e o bloco é conteúdo desse item.

## Raio de impacto

- `@repo/kanban-contract`: `RunSessionEvent` ganhou o membro `denial`. Os consumidores que fazem `switch` em `kind`
  são `maskEvent` (API), `readEvents` do `run-session.mapper.ts` (valida com o schema, então aceita o tipo novo) e
  `SessionEvent` em `RunSessionLog.tsx`. Os três tratam o caso. O runner tem uma cópia das constantes.
- `@repo/sdk`: `CardRunDTO.permissionDenials` é obrigatório. É lido por `CardRuns.tsx` e `RunSessionLog.tsx`, e
  `toCardRunDTO` sempre preenche o campo. `RunSessionEventDTO` é um alias do tipo do contrato.
- `apps/runner`: `failureSummary` mudou de assinatura (quarto argumento virou objeto). Os dois chamadores em
  `run-job.ts` foram ajustados no `/develop`.

## Lacunas de teste

- Do handoff: gravação de `permissionDenials` nas transações de `recordTurns` e `finishRun` contra o Firestore real.
  **Continua aberta.** Só o teste de rota com repositório mockado cobre.
- Nova, fechável pelo `/test`: `suggestAllowRules` com subcomando repetido (`pnpm a && pnpm a` → uma regra só) e com
  barra invertida (`echo \"a && b\"` → `[]`). As correções desta etapa não têm teste.
- Nova: `RunPermissionDenials` com `total` maior que os eventos durante uma execução viva (o quarto achado 🟡).
- Nova: `splitShell` com `2>&1` (hoje devolve `null`). Vale um teste que fixe o comportamento conservador.

## Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | Manter a branch que o board deu, sem renomear nem criar outra. | policy (`board-mode.md` §3) |
| 2 | Tirar regras repetidas da sugestão no runner, em vez de trocar a `key` no app. Uma regra repetida não diz nada a mais para quem copia. | least_impact |
| 3 | Recusar regra para parte de Bash com `\`, sem mexer no `splitShell`. Assim a classificação de bloqueio fica como estava. | spec ("sem sugestão quando ela seria errada") |
| 4 | Não suprimir sugestão em modo `skip` nem quando a chamada já casa com um `allow`, até medir se recusa de hook aparece em `permission_denials`. | least_impact |
| 5 | Não esconder a frase de negações fora do registro durante a execução viva. Pode ser só atraso de lote, e o `/test` mede. | least_impact |
| 6 | Título do bloco em `h4`, abaixo do `h3` do item do acordeão. | repo_pattern |

## Typecheck, lint e cobertura do `apiErrors`

- `pnpm --filter runner typecheck`, `pnpm --filter app typecheck`, `pnpm --filter api typecheck`,
  `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm check`: 1704 arquivos, nenhum achado.
- `apiErrors`: o diff não tem `error.code` novo e não mexe em `apiErrors`. Vale o número do handoff (2 passam), sem
  rodar de novo.
- Testes dos arquivos tocados pelas correções, só para conferir que nada quebrou: runner `permissionDenial`,
  `sessionLog` e `runJob` (68 passam); app `cardRuns` (18 passam).

## Plano de commits

Commits novos sobre os cinco do `/develop`:

1. `fix(runner): suggest no allow rule that would not match the call`
   - `apps/runner/src/permission-denial.ts`
2. `fix(app): nest the permission denials heading under the run item`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunPermissionDenials.tsx`
3. `docs(features): run-permission-denials`
   - `docs/features/run-permission-denials/review/review.md`
   - `docs/features/run-permission-denials/STATE.md`

## Commits realizados

- `033abcb5` fix(runner): suggest no allow rule that would not match the call
- `8afa1ce4` fix(app): nest the permission denials heading under the run item
- `docs(features): run-permission-denials`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/run-permission-denials` no fim da etapa, pelo disparo do board.
