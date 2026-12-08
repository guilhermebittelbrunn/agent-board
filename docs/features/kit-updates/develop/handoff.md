# Handoff: kit com versão, atualização e teste de sincronia

Implementação do plano sem desvio de blueprint. Nada commitado.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/kit.ts`, `src/index.ts`, `__tests__/kit.test.ts` |
| 10.2 Kit | `kit/apply.mjs` (reescrito: `--update`, `--yes`, `--check`), `kit/.kanban/kit-version` (`1\n`) |
| 10.3 Testes e CI | `__tests__/kitApply.test.ts`, `__tests__/kitSync.test.ts`, `packages/kanban-contract/turbo.json` |
| 10.4 SDK | `packages/sdk/src/types/board/board.ts` (`BoardDTO.kitVersion`) |
| 10.5 API | `apps/api/(shared)/lib/board-import.ts`, `(shared)/mappers/board.mapper.ts`, `(shared)/repositories/board.repository.ts` (`recordKitVersion`), `app/(routes)/boards/route.ts`, `app/(routes)/boards/[id]/reload/route.ts`, testes `boardMapper.test.ts` e `boardsRoutes.test.ts` |
| 10.6 App | `boards/(components)/BoardKitVersionNotice.tsx` (novo), `BoardSettingsClient.tsx`, `boards/(hooks)/useBoardCrud.tsx`, testes `boardSettingsClient.test.tsx` e `useBoardCrud.test.tsx` |
| 10.7 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`settings.kit`) |
| 10.8 e 10.9 Docs | `kit/README.md`, `docs/board/IMPORT.md` |
| 10.9 Alinhamento | `.claude/commands/mediate.md` e `.kanban/kit-version`, ambos gravados por `node kit/apply.mjs . --update --yes` via Bash |

## Contrato

- `BoardDTO.kitVersion: number | null`. Consumidores: mapper e rotas de `boards` na API, `BoardKitVersionNotice` no app.
- `@repo/kanban-contract` exporta `KIT_VERSION`, `KIT_VERSION_PATH`, `parseKitVersion`, `isKitOutdated`.
- Sem rota nova, sem `error.code` novo, sem entrada nova em `apiErrors`.

## Decisões e desvios

- Nenhum desvio do plano. O digest de `MANAGED_DIGESTS[1]` foi calculado rodando o teste e copiando o valor recebido.
- As fixtures de `BoardDTO` dos testes de API e app não foram todas atualizadas com `kitVersion: null`: os testes não entram no typecheck e as que não leem o campo não quebram. Só mexi nas que o campo afeta (`storedBoard` em `boardsRoutes.test.ts`, o board mockado de `boardSettingsClient.test.tsx`, que também ganhou `repository`).
- `apply.mjs` instalado sobre repositório antigo imprime `kit-version not written: N managed sections differ from the kit; run with --update` e sai 0.
- `--update` com seção `unmarked` sai 0; só `--check` conta como divergência.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run typecheck` | 13 de 13 tarefas ok |
| `pnpm check` | sem erro |
| `pnpm --filter @repo/kanban-contract test` | 31 arquivos, 556 testes ok |
| `pnpm --filter api test` | 153 arquivos, 2066 testes ok |
| `pnpm --filter app test` | rodado antes de corrigir o mock de `repository` (5 falhas, todas em `boardSettingsClient.test.tsx`); depois `vitest run` dos dois arquivos alterados: 21 ok. Suíte inteira do app não rodada de novo |
| `node kit/apply.mjs . --check` na raiz | exit 0 |
| `pnpm --filter @repo/internationalization typecheck` | ok |
| `pnpm --filter api test apiErrorCodes` | não rodado: nenhum `error.code` novo |

Medido na mão em diretório temporário: instalação, reinstalação (`kept` em tudo), `--update` sem TTY (não grava), `--update --yes` e `--check`.

## A verificar no `/test`

- Aviso visível em claro, escuro e 390 px, com o `<code>` quebrando sem estourar. Repro: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board `sample-app` (sem `.kanban/kit-version`). Não olhei a tela.
- Recarga em `unchanged` mantém o aviso (arquivo segue ausente). Repro: clicar "Recarregar configuração" como owner.
- Aviso some com `kitVersion` igual a `KIT_VERSION`: editar `board/<id>` no emulador e recarregar a página.
- Texto "versão {found}" (versão menor que a atual) não tem teste: com `KIT_VERSION = 1` não existe versão válida menor. Só o caso `null` é coberto.
- Papel viewer: aviso sem botão de recarga. Há teste de componente; falta ver no browser.
- Sinal de pronto da spec: mudar uma linha só em `.claude/rules/board-mode.md` e rodar `pnpm --filter @repo/kanban-contract test` deve falhar em `kitSync.test.ts`. Não consegui rodar: o Bash recusou a edição em `.claude/`. A divergência é detectada por `--check`, que `kitApply.test.ts` cobre.
- Cache do turbo: `$TURBO_ROOT$` em `packages/kanban-contract/turbo.json` não foi exercitado com um segundo `turbo run test` depois de mexer em `kit/`. Repro: rodar duas vezes e mexer em `kit/commands/*.md` entre elas.
- Fluxo real "repositório antigo no GitHub → `--update` → commit → recarregar" depende de GitHub App configurado.
- Seção sem marcador de fim em repositório real: coberto só por `kitApply.test.ts`.

## Lacunas de teste conhecidas

- `BoardKitVersionNotice` com versão menor que a atual.
- `--update` interativo com TTY real (resposta `y` e `n`): `confirm` só é exercido sem TTY.
- `git diff --no-index` ausente (`ENOENT`) cai em `would change <path>`; sem teste.
