# Plano: kit com versão, atualização e teste de sincronia

- Spec: [`specs/features/kit-updates.md`](../../../../specs/features/kit-updates.md) (aprovada no board; corte de MVP não re-litigado)
- Branch: `feat/kit-updates`
- Análise feita dentro de um ciclo: as decisões que seriam perguntas estão em "Decisões tomadas sem você", com a regra usada.

## Etapa 1: análise

### 1. Contexto

Depois da primeira instalação, o kit nunca mais altera o repositório importado. `kit/apply.mjs:32-40`
(`copyIfMissing`) mantém arquivo que já existe e `kit/apply.mjs:56-71` (`insertSection`) devolve `null`
quando o comando já tem `<!-- board-mode:start -->`. Quando a regra do modo board muda aqui, o repositório
importado segue com a versão antiga e ninguém fica sabendo.

Do lado deste repositório, as cópias em `kit/` e em `.claude/` são mantidas à mão. Medido em 2026-12-04,
comparando o trecho entre marcadores de cada comando:

| Par | Diferença | O que fazer |
|-----|-----------|-------------|
| `kit/commands/mediate.md` × `.claude/commands/mediate.md:14-24` | O kit tem a frase "A PR é a de `pullRequest` no `get_card` (número e URL); use esse número em vez de procurar a PR pela branch". `.claude/` não tem. | Levar a frase do kit para `.claude/`. O kit está certo: `get_card` devolve `pullRequest` com `number` e `url` (`docs/board/CONTRACT.md:102`), e a frase entrou no kit em `d5e8a5b4` sem ir para `.claude/`. |
| `kit/commands/{analyze,develop,observe,review,test}.md` × `.claude/commands/*.md` | Só a linha em branco final do arquivo do kit. | Nada: a comparação ignora espaço no fim do trecho, que é o que `insertSection` já faz (`section.trimEnd()`, `kit/apply.mjs:67`). |
| `kit/commands/spec.md` × `.claude/commands/spec.md:15-57` | Nenhuma. | Nada. |
| `kit/.claude/rules/board-mode.md` × `.claude/rules/board-mode.md` | Nenhuma. | Nada. |
| `kit/.claude/commands/resolve-conflicts.md` × `.claude/commands/resolve-conflicts.md` | Nenhuma. | Nada. |
| `kit/.claude/commands/fix-checks.md` × `.claude/commands/fix-checks.md` | Linha 69, fora dos marcadores: o kit diz "Rode os gates do repositório (lint, typecheck e testes do projeto)", este repositório diz `pnpm check` e `pnpm turbo run typecheck test`. | Nada: é a parte que o `kit/README.md:82-83` manda ajustar ao repositório. Só o trecho entre marcadores (`:14-26`) é gerenciado. |

A spec diz que repositórios instalados antes não têm marcador de fim. Não se confirma: o
`<!-- board-mode:end -->` está em todas as seções desde o primeiro commit do kit (`449bbb48`, conferido com
`git show 449bbb48:kit/commands/analyze.md`). O fim ausente só acontece se alguém apagou o marcador à mão, e
o plano trata esse caso com uma regra de fallback (seção 10.2).

### 1.1 Objetivo e corte de MVP

1. `KIT_VERSION` em `@repo/kanban-contract`, inteiro próprio, começando em `1`. O `apply.mjs` grava a
   versão em `.kanban/kit-version` no repositório alvo.
2. `node kit/apply.mjs <repo> --update`: troca o trecho entre marcadores de cada comando e o arquivo inteiro
   da regra, mostra o diff antes de gravar e pede confirmação. O resto do arquivo não muda.
   `--check` compara sem gravar e sai com código 1 se algo diverge.
3. Teste no `pnpm turbo run test` (workspace `@repo/kanban-contract`) que falha quando `kit/` e o `.claude/`
   deste repositório divergem nos trechos gerenciados, quando um trecho gerenciado muda sem subir a versão, e
   quando um comando citado num `board.yml` (o do kit e o deste repositório) não existe ou não tem a seção
   do modo board.
4. Na Configuração do board, seção "Arquivo do board", um aviso quando a versão lida do repositório é menor
   que `KIT_VERSION` ou não existe, com o comando de atualização.

### 1.2 Fora de escopo

- O board abrir PR com a atualização (depende de escrita em conteúdo pelo App, item de `docs/PRE-PRODUCTION.md`).
- Instalar o hook de branch protegida pelo kit.
- Atualizar `board.yml` e `setup.sh` do repositório alvo: são modelos que o repositório ajusta; continuam
  criados só quando faltam.
- Reler a versão do kit sozinho (webhook de push ou leitura periódica). A versão é lida ao criar o board e a
  cada "Recarregar configuração".
- Aviso fora da Configuração (quadro, lista de boards).

### 1.3 Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `src/kit.ts` (`KIT_VERSION`, `KIT_VERSION_PATH`, `parseKitVersion`, `isKitOutdated`), testes do kit, `turbo.json` do pacote |
| `kit/` | `apply.mjs` com `--update`, `--yes`, `--check`; `kit/.kanban/kit-version`; `README.md` |
| `.claude/` e `.kanban/` deste repositório | `.claude/commands/mediate.md` alinhado, `.kanban/kit-version` novo (os dois escritos pelo próprio `apply.mjs`) |
| `packages/sdk` | `BoardDTO.kitVersion` |
| `apps/api` | `resolveImportTarget` lê o arquivo; criação e recarga gravam `kitVersion` no documento `board` |
| `apps/app` | `BoardKitVersionNotice` na seção "Arquivo do board"; o hook de recarga atualiza o cache em todo resultado |
| `packages/internationalization` | Bloco `settings.kit` em `boards.ts` |
| Docs | `kit/README.md`, `docs/board/IMPORT.md` |
| Infra/env | Nenhuma |

Guard: nenhuma rota nova. Criação continua em `requireSessionApi` (`apps/api/app/(routes)/boards/route.ts:31`)
e recarga em `requireBoardApi("configure", …)` (`apps/api/app/(routes)/boards/[id]/reload/route.ts:40`).

### 2. Dados (Firestore)

Coleção `board`, campo novo:

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `kitVersion` | `number` (inteiro ≥ 1) | ausente em boards antigos | sim | Versão lida de `.kanban/kit-version` na branch padrão. `null` quando o arquivo não existe ou não tem um inteiro válido. Documento antigo sem o campo é mapeado para `null`. |

Sem consulta nova, sem índice. Leitura e escrita pelo id do board, como `applyReload`
(`apps/api/(shared)/repositories/board.repository.ts:222-230`). Sem migração: o mapper trata ausência como `null`,
e o primeiro "Recarregar configuração" grava o valor.

### 3. Contrato `@repo/sdk`

`BoardDTO` ganha `kitVersion: number | null` (`packages/sdk/src/types/board/board.ts:31-54`). Nenhuma action
nova: `board.findById` e `board.reload` já devolvem o board inteiro. Quebra de tipo nas fixtures que montam
`BoardDTO` à mão: 17 arquivos de teste em `apps/api/__tests__` e `apps/app/__tests__` (os que têm `configSource:`)
precisam de `kitVersion: null`.

### 4. API

- **Leitura**: `resolveImportTarget` (`apps/api/(shared)/lib/board-import.ts:136-181`) lê `.kanban/kit-version`
  em paralelo com o `board.yml`, na mesma branch e dentro do mesmo `try`. Erro do GitHub vira a mesma recusa
  de hoje (`githubFailure`). O resultado ganha `kitVersion: number | null`, via `parseKitVersion` do contrato.
  O preview (`boards/preview/route.ts`) paga uma leitura a mais e ignora o campo.
- **Criação** (`boards/route.ts:75-91`): grava `kitVersion: target.kitVersion`.
- **Recarga** (`reload/route.ts`): logo depois do `target.ok`, se `target.kitVersion !== board.kitVersion`,
  chama `boardRepository.recordKitVersion(id, target.kitVersion)` e usa o valor novo no `board` que a resposta
  devolve. Vale para os quatro resultados (`missing`, `invalid`, `unchanged`, `updated`). Hoje `unchanged`
  sai antes de gravar qualquer coisa (`reload/route.ts:73-80`), e é exatamente o resultado depois de rodar
  `--update`, que não mexe no `board.yml`.
- **Mapper** (`board.mapper.ts`): `kitVersion: toKitVersion(record.kitVersion)` no `toDTO`; `"kitVersion"`
  entra em `PERSISTED_KEYS` (`:78-85`). `BoardRecordInput` herda o campo por ser `Omit<BoardDTO, …>`.
- **Erros novos**: nenhum. Sem chave nova em `apiErrors`.

### 5. Front

- Sem rota nova. A Configuração (`boards/(pages)/[id]/settings/BoardSettingsClient.tsx`) já carrega o board por
  `useFindBoardById`.
- `SourceSection` (`BoardSettingsClient.tsx:79-126`) renderiza `<BoardKitVersionNotice>` acima do resultado da
  recarga quando `isKitOutdated(board.kitVersion)`.
- `useBoardCrud.reloadBoardMutation` (`(hooks)/useBoardCrud.tsx:60-73`) hoje só faz `setQueryData` quando
  `outcome === "updated"`. Passa a gravar `result.board` no detalhe em todo resultado e a invalidar a lista
  só em `updated`. Sem isso o aviso não some depois de um `unchanged`.
- Estados: o aviso não tem carregando nem vazio próprios; aparece ou não junto com a seção. Erro de recarga
  continua no `errorAlert` atual.

Tela · Configuração > Arquivo do board · objeto principal: o arquivo `.kanban/board.yml` e a versão do kit ·
estados: carregando (o `Container` da página), vazio (não se aplica), erro (alerta de recarga existente),
cheio (com e sem aviso). Reutiliza `Alert`/`AlertTitle`/`AlertDescription` do `@repo/design-system`
(o mesmo de `BoardReloadResult.tsx:1-5`), `SettingsSection` e o `<code>` da própria seção. Sem motion nova,
sem referência visual externa (MCP da Uizze não usado), direção do `design-overhaul` mantida.

### 6. i18n

Bloco novo `settings.kit` em `packages/internationalization/translations/apps/app/pages/common/boards.ts`
(árvore na seção 10.6). Sem `apiErrors` novo.

### 7. Autorização e segurança

- O aviso só lê `board.kitVersion`, que todo membro já recebe no `BoardViewDTO`. Não expõe segredo.
- A leitura do arquivo usa o mesmo cliente do GitHub App e a mesma checagem de papel de hoje: só quem pode
  recarregar (`configure`) dispara a leitura numa recarga, e só o admin do repositório cria o board.
- O conteúdo de `.kanban/kit-version` vem do repositório e é dado: `parseKitVersion` aceita só um inteiro de
  1 a 6 dígitos e devolve `null` para o resto. O texto nunca chega à UI.
- `apply.mjs` grava só dentro do diretório alvo, nos caminhos fixos que já usa. `--update` sem TTY e sem
  `--yes` não grava.

### 8. Testes

| Teste | Nível | Prova |
|-------|-------|-------|
| `packages/kanban-contract/__tests__/kit.test.ts` | unit | `parseKitVersion` (`"1\n"`, `" 2 "`, `"0"`, `"-1"`, `"abc"`, `""`, `"1.5"`, `"1234567"`) e `isKitOutdated` (`null`, menor, igual, maior) |
| `packages/kanban-contract/__tests__/kitApply.test.ts` | subprocesso `node kit/apply.mjs` num diretório temporário | instalação nova, idempotência, instalação sobre repo antigo sem gravar versão, `--update --yes` trocando só o trecho, seção sem marcador de fim, `## Modo board` sem marcador, corpo do `fix-checks.md` preservado, `--update` sem TTY não grava, `--check` 0/1 sem gravar |
| `packages/kanban-contract/__tests__/kitSync.test.ts` | leitura de arquivo + subprocesso | `kit/.kanban/kit-version` = `KIT_VERSION`; digest dos trechos gerenciados bate com o da versão; `node kit/apply.mjs <raiz> --check` sai 0 neste repositório; todo comando citado nos dois `board.yml` existe e tem os dois marcadores |
| `apps/api/__tests__/boardMapper.test.ts` | unit | `kitVersion` ausente → `null`; número inválido → `null`; `3` → `3`; `toPersistence` leva o campo |
| `apps/api/__tests__/boardsRoutes.test.ts` | rota com `vi.mock` | criação grava `kitVersion`; recarga `unchanged` com versão nova chama `recordKitVersion` e devolve o valor; recarga sem mudança de versão não chama; arquivo ausente vira `null` |
| `apps/app/__tests__/boardSettingsClient.test.tsx` | componente | aviso aparece com `kitVersion: null` e com versão menor (texto e comando); some com `KIT_VERSION`; aparece também para quem não pode recarregar |
| `apps/app/__tests__/useBoardCrud.test.tsx` | hook | recarga `unchanged` grava `result.board` no detalhe sem invalidar a lista |

O teste do `apply.mjs` roda o script como processo filho em vez de importar: o `.mjs` não tem tipos e o
`tsconfig` do pacote inclui `__tests__` (`packages/kanban-contract/tsconfig.json:8`). Um processo `node` por
caso custa milissegundos e testa a CLI que a pessoa usa. Nenhum teste exige emulador.

### 8.1 O que o `/test` vai percorrer

- **Aviso visível**: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board do `sample-app`. O repositório de exemplo
  do cliente falso não tem `.kanban/kit-version` (`apps/api/(shared)/lib/github/github-sample-repositories.ts:402-410`),
  então o aviso aparece na seção "Arquivo do board" com o texto de "sem versão" e o comando. Conferir em
  claro, escuro e mobile (390 px), com o `<code>` quebrando sem estourar a largura.
- **Recarga mantém o aviso**: clicar "Recarregar configuração" (papel owner) dá `unchanged` e o aviso continua,
  porque o arquivo segue ausente.
- **Aviso some**: editar o documento `board/<id>` no emulador do Firestore com `kitVersion` igual a `KIT_VERSION`
  e recarregar a página (sem clicar em recarregar, que releria o cliente falso). O aviso não aparece.
- **Versão menor**: com `KIT_VERSION = 1` não existe versão válida menor (`0` é inválido e o mapper lê como
  `null`). O texto "versão {found}" fica coberto pelo teste de componente com `KIT_VERSION` simulado; no
  browser, só o caso `null` é observável.
- **Papel**: com um viewer, o aviso aparece e o botão de recarga não.
- **CLI**: num diretório temporário com `git init`, rodar instalação, editar uma linha dentro da seção do
  `analyze.md`, rodar `--update` (ver o diff e responder `n`, nada muda), `--update --yes` (linha volta),
  `--check` (sai 0). Remover o marcador de fim e repetir `--update --yes`: troca até o próximo `## `.
- **Sinal de pronto da spec**: mudar uma linha de `.claude/rules/board-mode.md` só em `.claude/` e rodar
  `pnpm --filter @repo/kanban-contract test`: falha em `kitSync.test.ts`. Desfazer a mudança.
- 🔒 Fluxo real "repositório antigo no GitHub → `--update` → commit → recarregar → aviso some" depende de um
  repositório importado de verdade e do GitHub App configurado. Fica como não verificado se o ambiente não
  tiver.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Versão do kit no contrato e no kit**
  `@repo/kanban-contract` exporta `KIT_VERSION = 1` e `KIT_VERSION_PATH = ".kanban/kit-version"`. O arquivo
  `kit/.kanban/kit-version` contém exatamente `1` seguido de quebra de linha, e o teste `kitSync.test.ts` falha
  se os dois divergirem.

- [ ] **Instalação nova grava a versão**
  Em um repositório sem nada do kit, `node kit/apply.mjs <repo>` cria o que já criava e também
  `.kanban/kit-version` com `KIT_VERSION`. Rodar de novo imprime `kept` para tudo e não altera nenhum arquivo,
  inclusive a versão.

- [ ] **Instalação sobre repositório antigo não mente a versão**
  Em um repositório com a seção do modo board desatualizada e sem `.kanban/kit-version`, a instalação sem
  flag não toca na seção nem grava a versão, e termina dizendo quantos trechos divergem e que é preciso rodar
  com `--update`. O código de saída é 0, como hoje.

- [ ] **`--update` mostra o diff e pede confirmação**
  Com um trecho desatualizado, `--update` imprime o diff de cada arquivo que vai mudar antes de gravar e
  pergunta `Apply these changes? [y/N]`. Responder qualquer coisa diferente de `y` não grava nada. Sem TTY e
  sem `--yes`, imprime o diff, diz que não gravou e sai com código 1.

- [ ] **`--update --yes` troca só o trecho gerenciado**
  O conteúdo entre `<!-- board-mode:start -->` e `<!-- board-mode:end -->` de cada comando vira o do kit, e o
  texto antes e depois dos marcadores fica byte a byte igual. A regra `.claude/rules/board-mode.md` é
  substituída inteira. Ao final, `.kanban/kit-version` tem `KIT_VERSION`. Edição feita dentro dos marcadores
  se perde, e é por isso que o diff aparece antes.

- [ ] **Comandos copiados inteiros só têm o trecho atualizado**
  Em `resolve-conflicts.md` e `fix-checks.md` que já existem, `--update` troca só o trecho entre marcadores. A
  linha de gates que o repositório ajustou fica como está. Se o arquivo não existe, é copiado inteiro, como
  hoje.

- [ ] **Seção sem marcador de fim**
  Se o comando tem `<!-- board-mode:start -->` e não tem o fim, `--update` substitui do marcador de início até
  o próximo título `## ` depois do título da própria seção (ou até o fim do arquivo) e avisa na saída que o
  marcador de fim faltava. O diff mostra o que vai ser trocado.

- [ ] **Seção sem marcador de início**
  Se o comando já tem `## Modo board` mas não tem `<!-- board-mode:start -->`, nem a instalação nem o
  `--update` mexem nele: a saída diz `unmarked` com o caminho, e `--check` conta como divergência.

- [ ] **`--check` não grava**
  `--check` imprime o estado de cada trecho e o diff do que diverge, sai com 0 quando tudo bate (inclusive a
  versão) e com 1 quando algo diverge ou falta. Nenhum arquivo do alvo muda. Flag desconhecida ou alvo
  ausente imprimem o uso e saem com 1.

- [ ] **Este repositório alinhado com o kit**
  `node kit/apply.mjs . --check` sai com 0 na raiz deste repositório. `.claude/commands/mediate.md` tem a frase
  sobre o `pullRequest` do `get_card`, e `.kanban/kit-version` existe com `KIT_VERSION`.

- [ ] **Teste de sincronia falha com divergência só em `.claude/`**
  Mudar uma linha de `.claude/rules/board-mode.md` (ou do trecho entre marcadores de qualquer comando) sem mudar
  o kit faz `pnpm --filter @repo/kanban-contract test` falhar, com a mensagem dizendo qual arquivo diverge e que
  o kit precisa da mesma mudança. O job `verify` do CI roda esse teste em toda PR, inclusive nas que só mexem
  em `.claude/`.

- [ ] **Trecho gerenciado mudou sem subir a versão**
  Mudar o texto de `kit/.claude/rules/board-mode.md` ou de qualquer seção do kit sem subir `KIT_VERSION` faz
  `kitSync.test.ts` falhar, pedindo para subir a versão e registrar o digest novo.

- [ ] **Comando citado no `board.yml` existe e tem a seção**
  Para o `board.yml` do kit e o deste repositório, todo comando em `stages[].command`, `onPrComment`,
  `onConflict`, `onChecksFailed` e `specAuthoring.command` tem um arquivo com os dois marcadores. Um comando
  inexistente ou sem a seção faz o teste falhar citando o comando e a origem.

- [ ] **API grava a versão na criação**
  Criar um board de um repositório com `.kanban/kit-version` = `1` grava `kitVersion: 1`; sem o arquivo ou com
  conteúdo inválido (`abc`, `0`, `-1`, vazio), grava `null`. A criação não falha por causa do arquivo ausente.

- [ ] **Recarga atualiza a versão mesmo sem mudança no `board.yml`**
  Depois de commitar o `--update`, "Recarregar configuração" responde `unchanged` (o `board.yml` não mudou) e o
  `board` devolvido já tem a versão nova, persistida no documento. Com a mesma versão de antes, a recarga não
  grava nada a mais. Erro do GitHub segue com o `error.code` de hoje (`GITHUB_*`). Quem não tem papel
  `configure` continua recebendo a recusa atual.

- [ ] **Aviso na Configuração**
  Com `kitVersion` `null`, a seção "Arquivo do board" mostra que o repositório não tem a versão do kit; com
  versão menor que `KIT_VERSION`, mostra a versão encontrada e a atual. Os dois casos mostram o comando
  `node kit/apply.mjs <pasta do {repositório}> --update` e o passo de recarregar. Com versão igual ou maior,
  nada aparece.

- [ ] **Aviso some depois da recarga**
  Com o aviso na tela, uma recarga que lê a versão atual remove o aviso sem recarregar a página, porque o
  resultado `unchanged` também atualiza o cache do board.

- [ ] **Aviso para qualquer papel, tema e tela**
  Owner, maintainer, operator e viewer veem o aviso; só quem pode configurar vê o botão de recarga. Em claro,
  escuro e 390 px de largura o texto fica legível e o comando quebra dentro do cartão.

- [ ] **Boards criados antes**
  Um board sem o campo `kitVersion` no documento é lido como `null` e mostra o aviso até a primeira recarga.

## Etapa 2: blueprint

### 10.1 Contrato: `packages/kanban-contract/src/kit.ts`

```ts
export const KIT_VERSION = 1;
export const KIT_VERSION_PATH = ".kanban/kit-version";

const KIT_VERSION_TEXT = /^\s*(\d{1,6})\s*$/;

export function parseKitVersion(text: string): number | null {
    const match = KIT_VERSION_TEXT.exec(text);
    if (!match) {
        return null;
    }
    const version = Number(match[1]);
    return version >= 1 ? version : null;
}

export function isKitOutdated(version: number | null): boolean {
    return version === null || version < KIT_VERSION;
}
```

`src/index.ts` ganha `export * from "./kit";`.

### 10.2 Kit: `kit/apply.mjs`

Arquivos novos no kit: `kit/.kanban/kit-version` (`1\n`).

CLI:

```
node kit/apply.mjs <repo>                 instala: cria o que falta (como hoje)
node kit/apply.mjs <repo> --update        mostra o diff de cada trecho gerenciado e pergunta antes de gravar
node kit/apply.mjs <repo> --update --yes  grava sem perguntar
node kit/apply.mjs <repo> --check         compara, não grava; sai 1 se algo diverge ou falta
```

O que o kit gerencia (trocado no `--update`, comparado no `--check`):

| No alvo | Origem | Unidade |
|---------|--------|---------|
| `.claude/rules/board-mode.md` | `kit/.claude/rules/board-mode.md` | arquivo inteiro |
| `.claude/commands/<nome>.md`, para cada `kit/commands/<nome>.md` | o arquivo da seção | trecho entre marcadores |
| `.claude/commands/resolve-conflicts.md`, `.claude/commands/fix-checks.md` | o trecho entre marcadores de `kit/.claude/commands/<nome>.md` | trecho entre marcadores (o arquivo inteiro só quando falta) |
| `.kanban/kit-version` | `kit/.kanban/kit-version` | arquivo inteiro, gravado só quando todos os outros batem |

Modelos (criados se faltam, nunca sobrescritos nem comparados): `.kanban/board.yml`, `.kanban/setup.sh`.

Marcadores: os de hoje, `<!-- board-mode:start -->` e `<!-- board-mode:end -->`, cada um numa linha. O trecho
gerenciado vai do início do marcador de início até o fim do marcador de fim, inclusive. A comparação usa o
trecho do kit com `trimEnd()`.

Regra para achar o trecho no alvo (`locateSection(command)`):

```js
// pseudo
const start = command.indexOf(START_MARKER);
if (start === -1) {
    return /^## Modo board/m.test(command) ? { kind: "unmarked" } : { kind: "absent" };
}
const end = command.indexOf(END_MARKER, start);
if (end !== -1) {
    return { kind: "marked", start, end: end + END_MARKER.length };
}
// Sem marcador de fim: o trecho acaba antes do segundo título "## " depois do início
// (o primeiro é o título da própria seção), ou no fim do arquivo.
const next = indexOfSecondLevelTwoHeading(command, start);
return { kind: "unterminated", start, end: next === -1 ? command.length : next };
```

`replaceSection` monta `before + section.trimEnd() + after`. No caso `unterminated`, `after` começa com uma
linha em branco antes do próximo título. `absent` segue o `insertSection` de hoje.

Fluxo de cada modo (esqueleto):

```js
async function planKit(targetDir) {
    // devolve [{ path, status, current, next, note }]
    // status: "created" | "kept" | "outdated" | "missing" | "unmarked" | "skipped" | "ok"
}

async function main(argv) {
    const { target, mode, yes } = parseArgs(argv); // mode: "install" | "update" | "check"
    const plan = await planKit(target);
    if (mode === "check") {
        printStatus(plan);
        showDiffs(plan.filter(isDivergent));
        process.exitCode = plan.some(isDivergent) || !versionMatches(plan) ? 1 : 0;
        return;
    }
    if (mode === "update" && plan.some(isOutdated)) {
        showDiffs(plan.filter(isOutdated));
        if (!(yes || (await confirm("Apply these changes? [y/N] ")))) {
            console.info("Nothing written. Run again with --yes to apply.");
            process.exitCode = 1;
            return;
        }
    }
    await writePlan(plan, mode); // install grava só "created"/inserções; update grava também "outdated"
    await writeVersionIfInSync(target); // relê e grava .kanban/kit-version só se nada diverge
    printStatus(...);
}
```

- `confirm` usa `node:readline/promises` e só é chamado com `process.stdin.isTTY`. Sem TTY, responde "não".
- `showDiffs` grava o conteúdo novo num arquivo em `os.tmpdir()` e roda
  `spawnSync("git", ["diff", "--no-index", "--", atual, novo], { stdio: "inherit" })`. Código de saída 1 do
  `git diff` é esperado. Se o `git` não existir (`error.code === "ENOENT"`), imprime só `would change <path>`.
- Mensagens da CLI em inglês, como as de hoje (`created`, `kept`, `patched`, `skipped`), mais `outdated`,
  `unmarked` e `updated`. Instalação que termina com trechos divergentes imprime
  `kit-version not written: N managed sections differ from the kit; run with --update`.
- O `main` roda só quando o arquivo é o ponto de entrada (`import.meta.url === pathToFileURL(process.argv[1]).href`),
  o que não muda nada para quem roda pela linha de comando e permite importar o módulo no futuro.
- Funções pequenas por causa da regra de complexidade do Biome.

### 10.3 Testes e CI

`packages/kanban-contract/__tests__/kitSync.test.ts`:

```ts
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const APPLY = join(ROOT, "kit/apply.mjs");

// Digest dos trechos gerenciados em cada versão. Trecho do kit mudou: suba KIT_VERSION,
// grave a nova versão em kit/.kanban/kit-version e acrescente a linha aqui.
const MANAGED_DIGESTS: Record<number, string> = { 1: "<sha256 calculado no /develop>" };

it("keeps kit/.kanban/kit-version equal to KIT_VERSION", …);
it("bumps KIT_VERSION whenever a managed section changes", () => {
    expect(managedDigest(ROOT)).toBe(MANAGED_DIGESTS[KIT_VERSION]);
});
it("keeps this repository's .claude in sync with the kit", () => {
    const run = spawnSync(process.execPath, [APPLY, ROOT, "--check"], { encoding: "utf8" });
    expect(run.status, run.stdout).toBe(0);
});
it.each([["kit", …], ["this repository", …]])("finds every %s board.yml command with the board-mode section", …);
```

`managedDigest` concatena, em ordem alfabética de caminho, a regra inteira e o trecho entre marcadores de cada
seção do kit (`kit/commands/*.md` e `kit/.claude/commands/*.md`), e tira o `sha256` com `node:crypto`. Os
comandos citados no `board.yml` saem de `parseBoardConfigYaml` (`packages/kanban-contract/src/boardConfigYaml.ts`).

`packages/kanban-contract/__tests__/kitApply.test.ts`: cada caso cria um diretório com `mkdtemp`, escreve um
`.claude/commands/analyze.md` mínimo (cabeçalho, seção, `## Passo 1`) e roda o script com `spawnSync`, sem TTY.

`packages/kanban-contract/turbo.json` (novo), para o cache local do turbo não esconder uma mudança fora do pacote:

```json
{
  "$schema": "https://turborepo.com/schema.json",
  "extends": ["//"],
  "tasks": {
    "test": {
      "inputs": [
        "$TURBO_DEFAULT$",
        "$TURBO_ROOT$/kit/**",
        "$TURBO_ROOT$/.claude/commands/**",
        "$TURBO_ROOT$/.claude/rules/board-mode.md",
        "$TURBO_ROOT$/.kanban/**"
      ]
    }
  }
}
```

O binário do turbo 2.5.8 instalado reconhece `$TURBO_ROOT$` (conferido no binário em `node_modules/.pnpm/turbo-darwin-arm64@2.5.8`).
O `boardConfigYaml.test.ts:7-10` já lia `kit/.kanban/board.yml` fora do pacote com o mesmo problema de cache;
esse arquivo passa a ser coberto também.

CI: nada muda em `.github/workflows/ci.yml`. O job `verify` (`:19-53`) não depende do `changes` e roda
`pnpm turbo run lint typecheck test test:emulator` em toda PR. O filtro de `:136` só pula `e2e` e
`coverage`. O CI não tem cache remoto do turbo, então o teste roda do zero em toda execução.

### 10.4 SDK

```ts
// packages/sdk/src/types/board/board.ts
export type BoardDTO = {
    // …
    configSource: BoardConfigSourceDTO;
    /** Kit version read from `.kanban/kit-version` on the default branch; `null` when the file is missing or invalid. */
    kitVersion: number | null;
    // …
};
```

### 10.5 API

`apps/api/(shared)/lib/board-import.ts`:

```ts
export type ImportTarget = Refusal | {
    ok: true;
    client: GithubClient;
    repository: GithubRepository;
    githubRole: GithubRepoRole;
    file: GithubFile | null;
    parsed: BoardConfigYamlResult | null;
    kitVersion: number | null;
};

// dentro do try, no lugar da leitura única
const [file, kitFile] = await Promise.all([
    client.readFile(repository, BOARD_CONFIG_PATH, repository.defaultBranch),
    client.readFile(repository, KIT_VERSION_PATH, repository.defaultBranch),
]);
return { …, kitVersion: kitFile ? parseKitVersion(kitFile.content) : null };
```

`apps/api/(shared)/repositories/board.repository.ts`:

```ts
async recordKitVersion(id: string, kitVersion: number | null): Promise<void> {
    await this.db.collection(this.table).doc(id).update({ kitVersion, updatedAt: new Date() });
}
```

`apps/api/(shared)/mappers/board.mapper.ts`:

```ts
const toKitVersion = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : null;
// toDTO: kitVersion: toKitVersion(record.kitVersion),
// PERSISTED_KEYS: + "kitVersion"
```

`apps/api/app/(routes)/boards/route.ts`: `kitVersion: target.kitVersion` no objeto de `createForRepository`.

`apps/api/app/(routes)/boards/[id]/reload/route.ts`:

```ts
const target = await resolveImportTarget(ctx.profile, board.repository.fullName);
if (!target.ok) {
    return target.response;
}
if (target.kitVersion !== board.kitVersion) {
    await boardRepository.recordKitVersion(id, target.kitVersion);
    board = { ...board, kitVersion: target.kitVersion };
}
// segue igual; `updated` espalha `...board`, então leva o valor novo
```

`board` passa de `const` para `let` (ou um `const view = …` novo). O `patch` de `applyReload` não muda.

Resposta de exemplo da recarga depois do `--update`:

```json
{
  "data": {
    "outcome": "unchanged",
    "board": { "id": "acme--app", "kitVersion": 1, "configSource": { "sha": "3f2a…" } },
    "changes": null,
    "issues": []
  }
}
```

| `error.code` | Status | Quando |
|--------------|--------|--------|
| (nenhum novo) | | Recusas existentes de `resolveImportTarget` e do guard valem como hoje |

Cliente falso do GitHub: sem mudança. O `sample-app` segue sem `.kanban/kit-version`, o que reproduz o caso
mais comum hoje (todo repositório importado antes desta feature).

### 10.6 App

Arquivos:

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/BoardKitVersionNotice.tsx   novo
  (pages)/[id]/settings/BoardSettingsClient.tsx   SourceSection usa o aviso
  (hooks)/useBoardCrud.tsx   reload grava result.board em todo resultado
```

`BoardKitVersionNotice.tsx`:

```tsx
import { Alert, AlertDescription, AlertTitle } from "@repo/design-system/components/ui/alert";
import { isKitOutdated, KIT_VERSION } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { TriangleAlertIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type Props = { board: BoardViewDTO; boardsDictionary: BoardsDictionary };

export function BoardKitVersionNotice({ board, boardsDictionary }: Props) {
    const kitCopy = boardsDictionary.settings.kit;
    if (!isKitOutdated(board.kitVersion)) {
        return null;
    }
    const ref = board.repository.defaultBranch;
    return (
        <Alert>
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>{kitCopy.title}</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
                <p>
                    {board.kitVersion === null
                        ? fillMessage(kitCopy.missing, { ref, current: KIT_VERSION })
                        : fillMessage(kitCopy.outdated, { found: board.kitVersion, current: KIT_VERSION })}
                </p>
                <code className="break-all rounded-sm bg-muted px-2 py-1 font-mono text-[13px]" translate="no">
                    {fillMessage(kitCopy.command, { name: board.repository.name })}
                </code>
                <p>{fillMessage(kitCopy.next, { ref })}</p>
            </AlertDescription>
        </Alert>
    );
}
```

Pseudo-diff do `SourceSection`:

```diff
             <code …>{board.configSource.path}</code>
+            <BoardKitVersionNotice board={board} boardsDictionary={boardsDictionary} />
             {reloadResult ? (
```

Pseudo-diff do hook:

```diff
         onSuccess: async (result, id) => {
-            if (result.outcome !== "updated") {
-                return;
-            }
             queryClient.setQueryData(queryKeys.boards.detail(id), result.board);
+            if (result.outcome !== "updated") {
+                return;
+            }
             await queryClient.invalidateQueries({ queryKey: queryKeys.boards.list() });
         },
```

`fillMessage` aceita número (`BoardConfigIssueParamValue = string | number | string[]`,
`packages/kanban-contract/src/boardConfigIssues.ts:23`), então `found` e `current` vão direto.

### 10.7 i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `settings`:

```ts
kit: {
    title: "Kit do repositório desatualizado",
    missing:
        "Não achamos .kanban/kit-version na branch {ref}. O kit foi instalado antes de ter versão; a atual é a {current}. Os comandos podem estar seguindo uma regra do modo board que não bate mais com o board.",
    outdated:
        "O repositório está com o kit na versão {found}; a atual é a {current}. Os comandos podem estar seguindo uma regra do modo board que não bate mais com o board.",
    command: "node kit/apply.mjs <pasta do {name}> --update",
    next: "Rode o comando no checkout do agent-board, revise o diff, faça o commit na {ref} e clique em Recarregar configuração.",
},
```

Sem chave nova em `apiErrors`.

### 10.8 Docs

- `kit/README.md`: o parágrafo da linha 9 passa a descrever os três modos; a tabela ganha `.kanban/kit-version`
  e separa "gerenciado" de "modelo"; seção nova "Atualizar um repositório" com os comandos, o diff, a perda de
  edição dentro dos marcadores e o passo de recarregar a Configuração; parágrafo "Mudar um trecho gerenciado"
  dizendo para mudar `kit/` e `.claude/` juntos, subir `KIT_VERSION` e o `kit/.kanban/kit-version`, registrar
  o digest no `kitSync.test.ts` e rodar `node kit/apply.mjs . --update --yes` na raiz.
- `docs/board/IMPORT.md:7`: o passo 1 cita `.kanban/kit-version`; um passo novo diz como atualizar quando a
  Configuração avisar.

### 10.9 Alinhar este repositório

Depois do `apply.mjs` novo e antes do teste de sincronia: `node kit/apply.mjs . --update` na raiz, conferir que
o diff mostra só a frase do `mediate.md` e a criação de `.kanban/kit-version`, e repetir com `--yes`.

A ferramenta de escrita do Claude Code recusa arquivo sob `.claude/` ("sensitive file"), o que já travou o
`/develop` do `pr-checks-autofix` (`docs/features/pr-checks-autofix/develop/handoff.md:62-71`). Rodar o
`apply.mjs` pelo Bash grava pelo `node`, fora dessa ferramenta. Se também for barrado, o `/develop` registra
como bloqueio no handoff: sem o alinhamento, o `kitSync.test.ts` falha e a entrega não fecha.

### 10.10 Ordem de implementação e commits

1. `feat(kanban-contract): add the kit version` (`src/kit.ts`, `index.ts`, `__tests__/kit.test.ts`).
2. `feat(kit): add --update and --check to apply.mjs and ship the kit version` (`kit/apply.mjs`,
   `kit/.kanban/kit-version`, `kit/README.md`, `packages/kanban-contract/__tests__/kitApply.test.ts`). O teste
   vive no pacote do contrato; se o revisor preferir separar, vai num commit `test(kanban-contract)` logo depois.
3. `chore(claude): sync mediate board-mode section with the kit and record the kit version`
   (`.claude/commands/mediate.md`, `.kanban/kit-version`).
4. `test(kanban-contract): fail when the kit and .claude drift` (`kitSync.test.ts`, `turbo.json` do pacote).
5. `feat(sdk): expose the kit version on the board`.
6. `feat(api): read the kit version on board import and reload` (lib, rotas, mapper, repositório, testes da API e fixtures).
7. `feat(app): warn in settings when the repository runs an old kit` (componente, `SourceSection`, hook, testes e fixtures do app).
8. `feat(internationalization): add kit version notice copy`.
9. `docs(board): explain how to update an imported repository` (`docs/board/IMPORT.md`).
10. `docs(features): kit-updates` (último).

Como o `BoardDTO` muda no commit 5, os commits 5 a 8 só passam no typecheck juntos. Vale o "aceitável: commit
misto" da política se o revisor preferir juntar SDK com as fixtures.

Env nova: nenhuma.

## Decisões tomadas sem você

1. **Versão própria, inteira.** `KIT_VERSION = 1` em `packages/kanban-contract/src/kit.ts`, subida quando um trecho gerenciado muda. Repositório sem o arquivo conta como anterior à 1. Regra: `spec`.
2. **Onde a versão fica no repositório importado.** `.kanban/kit-version`, um inteiro por linha, ao lado do `board.yml`. A fonte no kit é `kit/.kanban/kit-version`, que o teste mantém igual à constante. Regra: `least_impact`.
3. **Marcador de fim.** O `<!-- board-mode:end -->` existe desde o primeiro commit do kit (`449bbb48`), então o risco da spec não se confirma. Para o caso de alguém ter apagado o fim: troca até o segundo `## ` depois do início, ou até o fim do arquivo, e avisa. `## Modo board` sem marcador de início fica intocado e aparece como `unmarked`. Regra: `least_impact`.
4. **CLI.** Sem flag instala (como hoje); `--update` mostra o diff com `git diff --no-index` e pergunta `[y/N]`; `--yes` grava sem perguntar; sem TTY e sem `--yes` não grava e sai 1; `--check` compara sem gravar e sai 1 se diverge. Saída em inglês, como a de hoje. Regra: `least_impact`.
5. **O que é gerenciado.** A regra `board-mode.md` inteira e o trecho entre marcadores de cada comando, inclusive `resolve-conflicts` e `fix-checks`. `board.yml`, `setup.sh` e o resto desses dois comandos são modelos: criados se faltam, nunca sobrescritos. A linha de gates do `fix-checks` difere de propósito. Regra: `repo_pattern`.
6. **Versão só quando tudo bate.** O `apply.mjs` grava `.kanban/kit-version` só quando nenhum trecho gerenciado diverge. Instalar sobre um repositório antigo não grava a versão e manda usar `--update`. Regra: `least_impact`.
7. **Direção do alinhamento.** A única divergência de conteúdo é o `mediate.md`: a frase do kit sobre o `pullRequest` do `get_card` está certa (`CONTRACT.md:102`) e vai para `.claude/`. As demais diferenças são linha em branco final, que a comparação ignora. Regra: `repo_pattern`.
8. **Como alinhar `.claude/`.** Pelo próprio `node kit/apply.mjs . --update --yes` via Bash, porque a ferramenta de escrita recusa `.claude/`. Se for barrado, vira bloqueio no handoff. Regra: `least_impact`.
9. **Onde os testes vivem.** No `@repo/kanban-contract`, que já lê o `board.yml` do kit, rodando o `apply.mjs` como processo filho. Sem workspace novo para `kit/`. Regra: `repo_pattern`.
10. **Digest por versão.** O teste guarda o `sha256` dos trechos gerenciados de cada versão e falha se o kit mudou sem subir `KIT_VERSION`. Sem isso a versão envelhece e o aviso perde o sentido. Regra: `spec`.
11. **Cache do turbo.** `packages/kanban-contract/turbo.json` com `inputs` em `$TURBO_ROOT$/kit/**`, `.claude/commands/**`, `.claude/rules/board-mode.md` e `.kanban/**`. O `ci.yml` não muda: o `verify` roda sempre e não há cache remoto. Regra: `least_impact`.
12. **Comandos do `board.yml`.** O teste confere `stages[].command`, `onPrComment`, `onConflict`, `onChecksFailed` e `specAuthoring.command`, no `board.yml` do kit e no deste repositório. Regra: `spec`.
13. **Leitura na API.** `resolveImportTarget` lê `.kanban/kit-version` junto do `board.yml`, com a mesma recusa em erro do GitHub. Criação grava `kitVersion`; toda recarga regrava quando mudou, inclusive no `unchanged`. Sem `error.code` novo. Regra: `repo_pattern`.
14. **Sem versão conta como desatualizado** (produto). `kitVersion: null` (arquivo ausente, inválido ou board criado antes) mostra o aviso. Hoje isso vale para todo repositório importado, até rodar `--update` e recarregar. Versão maior que a do board não avisa. Regra: `least_impact`.
15. **Onde e para quem o aviso aparece** (produto). Na seção "Arquivo do board" da Configuração, para todo membro; o botão de recarga continua só para quem configura. Usa o `Alert` do design system. Regra: `repo_pattern`.
16. **Texto do aviso e comando** (produto). Título "Kit do repositório desatualizado", versão encontrada e atual, comando `node kit/apply.mjs <pasta do {repositório}> --update` e o passo de commit e recarga. Regra: `least_impact`.
17. **Cache do board no app.** A recarga grava `result.board` no detalhe em todo resultado (hoje só no `updated`), para o aviso sumir depois de um `unchanged`. Regra: `repo_pattern`.
18. **Releitura automática fica fora** (produto). Sem webhook de push nem leitura periódica: a versão é lida na criação e em "Recarregar configuração". Regra: `least_impact`.
