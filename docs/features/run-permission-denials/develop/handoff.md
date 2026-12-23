# Handoff do develop: permissões negadas da execução

Implementado como no plano, sem mudar o corte. Nada foi commitado. Nenhum smoke local nem browser foi usado.

## Blueprint → arquivos

- **Contrato** (`packages/kanban-contract`): evento `kind: "denial"` com `blockedBy`/`rules`, constantes e `permissionDenials` opcional no heartbeat e no finish (`src/sessionLog.ts`, `src/runner.ts`). Testes em `__tests__/sessionLog.test.ts` e `__tests__/runner.test.ts`.
- **SDK**: `CardRunDTO.permissionDenials` em `packages/sdk/src/types/board/run.ts`.
- **API**: `run.mapper.ts` (campo, `0` por padrão, `toCardRunDTO`), `runner.repository.ts` (heartbeat e finish gravam o número só quando ele vem), rotas de heartbeat e finish repassam, `runner-finish.ts` acrescenta a linha à nota, `run-session.repository.ts` mascara `detail` e `rules` (`maskEvent` agora é exportado para o teste). Testes: `runnerRoutes`, `runMapper`, `runSessionMapper`, `runSessionMask` (novo); fixtures `runnerFixtures.ts` e `orchestratorDecide.test.ts` ganharam o campo.
- **Runner**: `src/permission-denial.ts` (novo: `splitShell`, `suggestAllowRules`, `blockedBy`), `session-log.ts` (evento `denial`, dedupe por `tool_use_id`, `setDenyRules`, `denialCount`), `run-job.ts`, `api.ts`, `report.ts`, `secret-mask.ts`, `scripts/stub-agent.mjs` (`STUB_DENIALS=1`). Testes: `permissionDenial`, `sessionLog`, `failureSummary`, `runJob`, `api`, `runnerConstants`.
- **App**: `RunPermissionDenials.tsx` (novo), `RunSessionLog.tsx`, `CardRuns.tsx`, `cardRunLabels.ts`; teste em `__tests__/cardRuns.test.tsx`.
- **i18n**: chaves em `cardDetail.runs` (`permissionDenials`, `permissionDenialsOne`, `session.deniedEvent`, `session.denials.*`) em `boards.ts`.
- **Docs**: `docs/board/CONTRACT.md` e `docs/board/ARCHITECTURE.md`.

## Contrato e raio de impacto

`CardRunDTO.permissionDenials` (obrigatório) é lido por `CardRuns.tsx` e `RunSessionLog.tsx`. `RunSessionEvent` ganhou um terceiro membro: o `maskEvent` da API e o `SessionEvent` do app foram os dois ramos que precisaram tratá-lo.

## Códigos de erro novos

Nenhum. `apiErrors` não mudou.

## Desvios do plano

- `failureSummary` recebe `{ detail, denials }` como quarto argumento, em vez de um quinto posicional: o lint do repo limita a quatro parâmetros. Os dois chamadores em `run-job.ts` foram ajustados.
- `SessionLog.useDenyRules` virou `setDenyRules`: o Biome tratou o prefixo `use` como hook de React.
- A frase das Pendências ficou na mesma linha de `**Pendências:**`, e não em uma linha própria.
- `splitShell` também recusa `&` isolado e parênteses fora de aspas, e `suggestAllowRules` recusa parte de comando com `*` (viraria curinga). O plano pedia "sem curinga que o comando não tinha"; isso é a forma mais curta de cumprir.
- Cabeçalho `biome-ignore-all noMagicNumbers` nos arquivos de teste que ganharam números de fixture, como o `sessionLog.test.ts` já fazia.

## Decisões tomadas sem você

Nenhuma nova além das 14 do plano. Pelo `cycle-policy` e pelo plano não havia ponto aberto.

## Pendências

- A API precisa ir ao ar antes do runner atualizado (seção 12 do plano). Um runner novo contra API antiga perde o lote com negações.

## Validação (comandos rodados)

- `pnpm turbo run typecheck`: 13 de 13 tarefas ok.
- `pnpm check`: sem achados.
- `pnpm --filter @repo/kanban-contract test`: 928 passam.
- `pnpm --filter api test`: 2754 passam; `pnpm --filter api test apiErrorCodes`: 2 passam.
- `pnpm --filter runner test`: 463 passam, incluindo o `runJob` com o stub emitindo cinco negações (contagem 5 no finish, subagente, bloqueio do runner, máscara e duas regras para o comando composto).
- `pnpm --filter app test`: 2117 passam.
- `pnpm --filter @repo/internationalization test`: 33 passam.

## A verificar no `/test`

- Premissa do formato do evento `system/permission_denied` e ausência de duplicata com o `result` num `claude -p` real (F5); incluir `--disallowedTools "Read(~/.ssh/**)"` para ver se negação por `deny` gera o evento. O código só depende do `tool_use_id` e do `tool_use` já visto, mas isso nunca rodou contra o CLI real.
- Que a regra copiada, colada em `permissions.allow`, de fato libera o comando na execução seguinte (F5 com `--allowedTools`).
- Visual do bloco "Permissões negadas" e da contagem na linha, em claro, escuro e 390 px, com `viewer` (nenhum browser foi aberto). Repro: pilha local com `STUB_DENIALS=1`.
- Contagem viva pelo heartbeat com `STUB_HANG=1` (F2) e nota de `finish` na linha do tempo (F3): só medi a nota por teste de rota com `finishMarkdown`.
- Parte da tela com negações que saíram do registro numa sessão real acima de 600 eventos.

## Lacunas de teste conhecidas

Nenhum teste de emulador novo: a gravação de `permissionDenials` nas transações de `recordTurns` e `finishRun` é coberta só pelo teste de rota com repositório mockado, não pelo Firestore real.
