# Revisão: kit com versão, atualização e teste de sincronia

## Branch

`feat/kit-updates`, reutilizada. O board nomeou a branch (modo board), a base é `main` e o merge de
`origin/main` já estava feito (`46ee8a37`). O regex do padrão de branch passou: `branch OK: feat/kit-updates`.

## Escopo

Diff `origin/main...HEAD` sem o que entrou pelo merge da `main`: `kit/apply.mjs`, `kit/.kanban/kit-version`,
`@repo/kanban-contract` (`src/kit.ts`, testes de kit, `turbo.json`), `BoardDTO.kitVersion` no SDK, leitura
e gravação de `kitVersion` na API (importação e recarga), aviso `BoardKitVersionNotice` na Configuração,
cópia em `settings.kit`, `kit/README.md`, `docs/board/IMPORT.md`, `.claude/commands/mediate.md` e
`.kanban/kit-version`.

## Revisão — kit-updates

### 🔴 Bloqueante

- `packages/kanban-contract/__tests__/kitSync.test.ts:19`: o digest de `MANAGED_DIGESTS[1]` foi calculado
  antes do merge da `main`. O merge (`46ee8a37`) trouxe `f5a27d1c`, que muda `kit/.claude/rules/board-mode.md`
  e a seção de `kit/commands/test.md`. Recalculei o digest com o algoritmo do próprio teste: antes do merge
  dá `764ede57…`, no HEAD dá `601f07f8…`. O teste "bumps KIT_VERSION whenever a managed section of the kit
  changes" quebraria no CI. Corrigido: o digest da versão 1 passou a ser o do HEAD. A versão 1 ainda não saiu
  da branch, então registrar o conteúdo atual como versão 1 é o correto; subir para 2 publicaria uma versão
  que nenhum repositório jamais teve. A sincronia do `.claude/` deste repositório com o kit continua batendo:
  comparei por leitura as nove seções gerenciadas e a regra inteira, todas iguais.

### 🟡 Atenção

- `kit/apply.mjs:387`: o script só rodava `main` quando
  `import.meta.url === pathToFileURL(process.argv[1]).href`. O Node resolve o `import.meta.url` do módulo
  principal pelo caminho real, e o `argv[1]` fica com o caminho digitado. Rodando o kit por um caminho com
  symlink, a comparação dá `false` e o script sai com 0 sem fazer nada, inclusive no `--check`, que então
  passa sem ter comparado. Medi com um `.mjs` de duas linhas num diretório com symlink: `false`. Nada
  importa o `apply.mjs` (os testes rodam o script com `spawnSync`), então a guarda não tinha função.
  Corrigido: `main` roda sempre e o import de `pathToFileURL` saiu.

### 🟢 Sugestão / nit

- `kit/apply.mjs:212`: variável `atual` em português, contra a regra de nomes de código em inglês.
  Corrigido para `before`.
- `apps/api/app/(routes)/boards/[id]/reload/route.ts:55-58`: `recordKitVersion` grava `updatedAt` no
  documento, mas o `board` devolvido em `unchanged`, `missing` e `invalid` mantém o `updatedAt` antigo. O app
  não usa esse campo na Configuração. Sem correção.
- `apps/api/app/(routes)/boards/[id]/reload/route.ts:55`: a versão é gravada antes do `409
  BOARD_RELOAD_STAGE_HAS_CARDS`. Está certo assim (o arquivo de versão é um fato independente do
  `board.yml`), só fica registrado que a recarga recusada ainda grava a versão.
- `kit/apply.mjs:341`: em instalação com seção `unmarked`, a mensagem sugere `--update`, que não toca seção
  sem marcador. O README explica o caso. Sem correção.
- `kit/apply.mjs:262`: `writeFile` segue symlink. Um repositório clonado com `.claude/commands/analyze.md`
  apontando para fora faria o kit gravar fora da pasta alvo. Quem roda o kit é a própria pessoa, sobre um
  repositório que ela vai importar no board dela, e o `--update` mostra o diff antes. Sem correção; vira
  item de backlog se o kit passar a rodar em repositório não confiável.
- `BoardKitVersionNotice.tsx:27`: o `Alert` do design system tem `role="alert"`, que leitores de tela
  anunciam ao montar. Para aviso persistente, `role="status"` ou nenhum papel seria mais adequado. É o mesmo
  padrão de `BoardSyncSkipped` e `BoardReloadResult`; mudar só aqui deixaria a tela inconsistente. Sem
  correção.
- `packages/internationalization/.../boards.ts:1320`: o texto `next` pede para clicar em "Recarregar
  configuração", e o viewer vê o aviso sem esse botão. Decisão de texto, fica como está.

### ✅ OK

- Contrato: `KIT_VERSION`, `KIT_VERSION_PATH`, `parseKitVersion` e `isKitOutdated` vivem em
  `@repo/kanban-contract` e API e app importam de lá. `parseKitVersion` aceita só inteiro positivo de até seis
  dígitos; a regex é ancorada e linear.
- API: `kitVersion` em `PERSISTED_KEYS` e normalizado no mapper (`toKitVersion` recusa fração, zero e
  string). Leitura do arquivo pelo `readFile` do GitHub App, com 404 virando `null`. A recarga continua atrás
  de `requireBoardApi("configure")`. Sem rota nova e sem `error.code` novo.
- Segurança (`security-audit`, modo guidance): o conteúdo de `.kanban/kit-version` vindo do repositório só
  vira número ou `null` e chega à tela como texto do React. No kit, `git diff --no-index` roda com
  `spawnSync` e lista de argumentos, sem shell, com `--` antes dos caminhos; o temporário sai de `mkdtemp`.
  Os caminhos gravados são constantes do kit mais `readdir` da pasta do próprio kit, sem entrada do usuário
  além do diretório alvo.
- `apply.mjs`: conteúdo fora dos marcadores é preservado (`replaceSection` troca só `start..end`); sem
  marcador de fim, troca até o segundo `## ` a partir do início e avisa; `## Modo board` sem marcador não é
  tocado; `--update` sem TTY e sem `--yes` não grava e sai com 1; `--check` não grava; `--yes` sem `--update`
  e `--check` com outra flag dão uso inválido.
- App: `useBoardCrud.reload` passou a gravar o `board` no cache em qualquer resultado; o GET de board e a
  recarga montam o mesmo `toBoardView`, então o formato no cache não muda. O aviso usa `fillMessage`, ícone
  com `aria-hidden`, `<code translate="no">` com `break-all`. Sem animação no diff, `review-animations` não
  se aplica.
- i18n: as cinco chaves de `settings.kit` existem e o componente usa todas.
- Cache do turbo: `turbo run test --filter=@repo/kanban-contract --dry=json` lista `kit/**`,
  `.claude/commands/**`, `.claude/rules/board-mode.md` e `.kanban/**` nas entradas da tarefa. Fecha o item do
  handoff sobre `$TURBO_ROOT$`.

### 👁 Verificar no `/test`

- Teste de sincronia com o digest novo. Repro: `pnpm --filter @repo/kanban-contract test`, tudo verde,
  `kitSync.test.ts` incluso.
- Sinal de pronto da spec: mudar uma linha da seção gerenciada em `kit/commands/analyze.md` (ou em
  `.claude/commands/analyze.md`) faz `kitSync.test.ts` falhar. Repro: editar, rodar o teste, reverter.
- `apply.mjs` por caminho com symlink agora executa. Repro: `ln -s "$PWD/kit" /tmp/kitlink && node
  /tmp/kitlink/apply.mjs <tmp-repo> --check` sai com 1 num diretório vazio.
- Aviso visível em claro, escuro e 390 px, com o `<code>` quebrando sem estourar. Repro: `pnpm emulators` +
  `pnpm seed` + `pnpm dev`, Configuração do board `sample-app`, categoria do arquivo do board.
- Recarga `unchanged` atualiza o aviso sem recarregar a página. Repro: mudar `kitVersion` do repositório
  fake (ou do documento `board/<id>` no emulador para um valor diferente do arquivo) e clicar "Recarregar
  configuração" como owner.
- Viewer vê o aviso sem o botão de recarga.
- `--update` interativo com TTY real: responder `y` grava, `n` não grava e sai com 1.

### Lacunas de teste herdadas do handoff

| Lacuna | Veredito |
|--------|----------|
| `BoardKitVersionNotice` com versão menor que a atual | Continua aberta. Com `KIT_VERSION = 1` não existe versão válida menor; o teste só faz sentido com mock da constante |
| `--update` interativo com TTY (`y`/`n`) | Continua aberta, vai para o `/test` como verificação manual |
| `git diff --no-index` ausente (`ENOENT`) cai em `would change` | Continua aberta, baixo valor |
| Cache do `$TURBO_ROOT$` | Fechada aqui pelo `--dry=json` |
| Sinal de pronto com edição em `.claude/` | Continua aberta, vai para o `/test` |

Lacuna nova: nenhum teste cobre `apply.mjs` chamado por caminho com symlink.

## Correções aplicadas

| Arquivo | Mudança |
|---------|---------|
| `packages/kanban-contract/__tests__/kitSync.test.ts` | `MANAGED_DIGESTS[1]` passa de `764ede57…` para `601f07f8dff16e6994773e2dd749916f438dd694fa45bf8de0dc065279312351` |
| `kit/apply.mjs` | Sai a guarda `import.meta.url === pathToFileURL(process.argv[1]).href` e o import de `pathToFileURL`; `main` roda sempre. `atual` vira `before` |

## Raio de impacto

- `BoardDTO.kitVersion` (`packages/sdk`): campo novo obrigatório. Consumidores: `board.mapper.ts`,
  `boards/route.ts`, `boards/[id]/reload/route.ts` e `BoardKitVersionNotice`. Quem monta `BoardDTO` em código
  de produção já passa o campo; o typecheck da `api` e do `app` confirma. Documento antigo no Firestore sem o
  campo vira `null` no mapper.
- `@repo/kanban-contract`: só exports novos, nada removido ou alterado.
- `resolveImportTarget` faz uma leitura a mais no GitHub, em paralelo. Erro diferente de 404 nessa leitura
  falha a importação e a recarga, como já acontecia com o `board.yml`.
- `kit/apply.mjs` roda em repositórios de outras pessoas. A instalação sem flag segue idempotente e agora
  também grava `.kanban/kit-version`.

## Decisões tomadas sem pergunta

| Decisão | Regra |
|---------|-------|
| Registrar o digest atual como versão 1 em vez de subir `KIT_VERSION` para 2 | `least_impact`: a versão 1 nunca saiu da branch |
| Remover a guarda de módulo principal do `apply.mjs` em vez de compará-la por `realpath` | `least_impact`: ninguém importa o script |
| Não trocar `role="alert"` do aviso | `repo_pattern`: os outros avisos da Configuração usam o `Alert` do mesmo jeito |
| Manter o texto `next` para o viewer | `least_impact`; é decisão de texto visível (produto) |

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api typecheck` | ok |
| `pnpm --filter app typecheck` | ok |
| `pnpm --filter @repo/kanban-contract typecheck` | ok |
| `pnpm check` | 1367 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes ok |

A suíte de testes não rodou aqui; fica com o `/test`.

## Plano de commits

1. `test(kanban-contract): register the version 1 kit digest after the base merge` com
   `packages/kanban-contract/__tests__/kitSync.test.ts`
2. `fix(kit): run apply script regardless of how its path is spelled` com `kit/apply.mjs`
3. `docs(features): kit-updates review` com `docs/features/kit-updates/review/review.md` e
   `docs/features/kit-updates/STATE.md`

Commits realizados:

- `af41aaa4` test(kanban-contract): register the version 1 kit digest after the base merge
- `65908823` fix(kit): run apply script regardless of how its path is spelled
- `docs(features): kit-updates review`, com este arquivo e o `STATE.md`

Os commits foram enviados para `origin/feat/kit-updates` no fim da etapa. Antes deles, a branch recebeu
o merge de `origin/main` (`46ee8a37`). Rodei `pnpm --filter @repo/kanban-contract test` depois das
correções para não subir o teste de sincronia quebrado: 31 arquivos e 557 testes passaram.
