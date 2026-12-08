# Relatório de teste: sessões do runner respeitam as regras deny do repositório

Branch `feat/runner-repo-deny-rules`. Medições feitas com `claude` 2.1.337 em pastas novas de `/tmp`, com um `.env`
de mentira. O `~/.claude/settings.json` da máquina não tem `deny` que case com `.env`.

## Medições herdadas (M1 a M5)

| Item | Veredito | Evidência |
|------|----------|-----------|
| M1 (`acceptEdits`) | Confirmado | `cat .env` recusado: `Permission to use Bash with command cat .env has been denied.` A CLI ignorou o `allow` do arquivo (workspace sem confiança), mas o `deny` valeu. Sem `deny`, o conteúdo do `.env` apareceu. |
| M2 (`--dangerously-skip-permissions`) | Confirmado | Mesma recusa. Sem `deny`, o `.env` apareceu. |
| M3 (runner, `acceptEdits`) | Confirmado no `argv`; percurso completo não verificado | Com o `argv` de `buildAgentArgs` no `claude` real, o `Bash(cat .env)` sai do `--allowedTools` e a leitura é recusada. |
| M4 (runner, `skip`) | Confirmado no `argv`; percurso completo não verificado | O `argv` termina em `--disallowedTools … --dangerously-skip-permissions`. Recusa igual à de M3. |
| M5 (repositório sem `deny`) | Confirmado; a expectativa do plano estava errada | Sem `deny` ainda vai `--disallowedTools`, com as cinco leituras `Read` da home do runner. O log diz "nenhuma regra". O `cat .env` roda normalmente. |
| `Read(./.env)` pela flag | Confirmado | A ferramenta Read recusa: `File is in a directory that is denied by your permission settings.` Sem a flag, lê o arquivo. |

Conclusão: a CLI já aplicava o `deny` do arquivo antes desta mudança, nos dois modos. A cópia feita pelo runner é uma
segunda camada.

**Não verificado (M3/M4 pelo runner completo):** não subi emulador, board e etapa de análise. A linha de log no card, o
`jsonl` do stream e o `post_update` não foram observados. O que foi coberto: o `argv` real contra o `claude` real e os
três testes novos de `runJob`. O passo 7 do roteiro manual em `criterios-aceite.md` fecha o resto.

## Testes

- `pnpm --filter runner test`: 357 antes, 362 depois (26 arquivos, todos passando).
- `pnpm --filter runner typecheck`: sem erro.
- `pnpm check`: 1359 arquivos, limpo.
- `pnpm stack:run pnpm test` (JDK 21): 14 de 14 tarefas ok, `test:emulator` com 189 testes. Usei `stack:run` porque o
  emulador pede portas livres. Sem `--force`; o cache do turbo valeu.
- `apiErrorCodes`: não se aplica, o diff não adiciona `error.code`.

Testes novos: 2 em `apps/runner/__tests__/session.test.ts` e 3 em `apps/runner/__tests__/runJob.test.ts` (bloco
"runJob with a repository that denies tools"). Todos no nível de unidade, com `claude` e repositório simulados.

## Critérios de aceite

| Critério | Status |
|----------|--------|
| `readDenyList` | ✅ |
| Filtro de regra com `-` | ✅ |
| `deny` no `--disallowedTools` em `acceptEdits` | ✅ |
| `deny` com `--dangerously-skip-permissions` | ✅ |
| Descoberta junta as duas negações sem repetir | ✅ |
| Regra em `allow` e `deny` fica negada | ✅ |
| Sem `deny`, só as negações do runner | ✅ |
| Log com a contagem de regras | ✅ |
| Medição com `claude` real | 🔒 parcial (M3/M4 só no `argv`) |
| Documentação | ✅ |

## Lacunas herdadas do review

- **Fechadas:** T4 completo (lista inteira em `skip`); T7 (`--settings` antes dos variádicos com `deny`, nos dois modos
  e tipos de job); ligação `resolvePermissions` → `buildAgentArgs` via `runJob`.
- **Abertas (follow-up):** o log não distingue JSON inválido de arquivo ausente; regra descartada pelo filtro some sem
  log; nit do `finally` nos testes do desenvolvimento; `install-bin` depois do merge; M3/M4 pelo runner completo.
- **Fora de escopo:** remover do `--allowedTools` por string exata. O `deny` vence o `allow` na CLI.

## Validação visual

Não executada, de propósito: o diff toca só o runner (CLI) e documentação, sem superfície de UI. Nenhum serviço foi
subido fora do `stack:run`, que derruba a própria pilha. Estado de dev inalterado; as pastas de `/tmp` foram apagadas.

## Cross-check

Papéis no board, mobile × desktop e claro × escuro não são afetados.

## Notas

O `Write` do subagente recusou gravar este arquivo; o orquestrador gravou o conteúdo devolvido por ele.
