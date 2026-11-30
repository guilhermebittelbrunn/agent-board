# Relatório de teste — fluxo-de-criacao-de-pr

## Cobertura

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 847 passam |
| `pnpm --filter api test` | 1429 passam |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter @repo/kanban-contract test` | 319 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| `pnpm --filter app typecheck` e `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1004 arquivos, sem diagnóstico |
| `pnpm test` (raiz, JDK 21, inclui `test:emulator`) | exit 0 |

A primeira rodada do `pnpm test` na raiz falhou com `[vitest-pool]: Timeout starting forks runner` na api,
embora os 1429 testes tivessem passado. A segunda rodada, sem mudança de código, passou inteira. Tratado como
falha de ambiente.

## Decisões de custo de teste

- Nenhum teste da faixa cara: o objeto é lógica do orquestrador, do contrato e da tela, não infra.
- As rotas `pull-request/*`, as ações, o sync e o cliente GitHub já tinham cobertura com `vi.mock` e
  `fakeFirestore`. Foram acrescentados só três casos:
  - `packages/kanban-contract/__tests__/pullRequest.test.ts`: `closed` sobre PR já no mesmo estado mantém quem fechou.
  - `packages/kanban-contract/__tests__/pullRequest.test.ts`: `nodeId: null` no snapshot mantém o id gravado.
  - `apps/api/__tests__/pullRequestActions.test.ts`: merge com o webhook gravando antes não duplica a linha do tempo.

## Verificar no `/test`

1. **Roteiro principal** — confirmado no emulador. Card em Aguardando PR com PR #2147 rascunho. Antes da
   conferência a tela mostra "Calculando se dá para mergear…" e "Ainda não conferido no GitHub". Depois de
   "Sincronizar agora": "Em dia com main", "Checks passando", horário da conferência. "Marcar como pronta"
   responde 200 em `POST …/ready`, o badge de rascunho some e o merge habilita. O merge abre o diálogo "Fazer
   merge da PR #2147?", responde 200 em `POST …/merge`, leva o card a Concluído e grava a linha "mergeada por
   @qa-pr-flow pelo board (merge)" uma vez só.
2. **Recusas por código** — parcial. Por `curl` num card comum: sha errado → `PULL_REQUEST_HEAD_CHANGED`;
   corpo `{}` → `VALIDATION_FAILED`; rascunho → `PULL_REQUEST_NOT_MERGEABLE`; `update-branch` em dia →
   `PULL_REQUEST_NOT_BEHIND`; `resolve-conflicts` sem conflito → `PULL_REQUEST_NOT_IN_CONFLICT`; card em
   Concluído → `CARD_NOT_IN_PULL_REQUEST_STAGE`; slug inexistente → `CARD_NOT_FOUND`. Os estados atrás, conflito,
   check falhando e cabeça movida ficam 🔒 na tela e ✅ em teste unitário.
3. **Webhook `closed` depois do merge** — 🔒 no e2e (a API subiu sem `GITHUB_WEBHOOK_SECRET`). Coberto pelos dois
   testes novos do contrato e pelo da api.
4. **"Resolver conflitos" ponta a ponta** — 🔒. A pré-visualização mostra o comando, mas o disparo `pr_conflict`
   só foi provado em teste unitário.
5. **Papel `viewer` com sessão real** — confirmado. Vê só "Sincronizar agora". `ready`, `update-branch`, `merge`
   e `resolve-conflicts` respondem 403 `BOARD_ROLE_INSUFFICIENT`; `sync` responde 200.
6. **Latência da leitura do board** — medida só com o cliente falso: ~20 ms dentro da trava de 60 s e ~190 ms
   fora. Custo com GitHub real: 🔒.
7. **Duas abas e `unchanged`** — 🔒, não dirigido. A revisão que não move está coberta em `boardRevisionWrites`
   e `cardReadBudget`.
8. **375 px, light e dark** — confirmado. `scrollWidth` 360 contra 375 nos dois temas; desktop dark 1265 contra
   1280. Só dois botões apareceram; o caso de quatro botões não foi renderizado.
9. **GitHub App real** — 🔒, já registrado em `docs/PRE-PRODUCTION.md`.

Observações, sem defeito: o motivo sob "Fazer merge" em PR rascunho é "O GitHub não aceita o merge desta PR
agora.", que não diz "rascunho"; e o diálogo de merge não cita o método quando ele é `merge`.

## Ambiente do e2e

- Portas 3000, 3002, 9099, 8080 e 4001 estavam livres. Foram subidos emulador, seed, api e app.
- O emulador de Storage caiu uma vez (ENOENT em `/tmp/firebase/storage/blobs`) e deixou o Java do Firestore
  órfão na 8080. Esse Java foi derrubado por PID; seed e percurso foram refeitos.
- No fim tudo foi derrubado por PID. Nenhum `pkill`. Portas vazias.
- O login por e-mail e senha do seed não importa board, porque a conta não tem identidade GitHub. Entrada pelo
  popup do GitHub do emulador, com as contas `qa-pr-flow` e `qa-reader`. Nenhuma credencial gravada.
- O primeiro clique logo após o carregamento falhou várias vezes; foi repetido por `eval` no DOM. Causa não
  investigada.

## Lacunas

| Lacuna | Veredito |
|---|---|
| `closed` sobre PR já mergeada | fechada |
| `nodeId: null` | fechada |
| Merge com documento já `merged` | fechada |
| `BoardColumnsPreview` com `onConflict` | fechada na tela, sem teste automatizado, risco baixo |
| `listByStage` e claims no Firestore real | fora de escopo, como no plano |
| `/resolve-conflicts` (prosa, depende de runner real) | aberta |
| Estados `qa-pr-*` na tela (falta uma spec por slug em `SAMPLE_BACKLOG_FILES`) | aberta |
| GitHub App real, latência com GitHub, duas abas | aberta |

## Estado de dev alterado

Só o emulador, já descartado.
