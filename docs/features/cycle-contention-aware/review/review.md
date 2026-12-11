# Revisão: cycle-contention-aware

Modo board, sem `--cycle`. Escopo: `git diff origin/main...HEAD` depois do merge de `origin/main`
(`81a27347`), lido contra `docs/review-checklist.md`.

## Branch

`feat/cycle-contention-aware`, reutilizada. Quem nomeou foi o board, e a revisão não renomeia nem cria
outra. Base: `origin/main`. Rastreia `origin/feat/cycle-contention-aware`.

Validação do nome com o regex de `.claude/commands/review.md`: `branch OK: feat/cycle-contention-aware`.

## Revisão: cycle-contention-aware

### 🔴 Bloqueante

Nenhum. Nada aqui exige reimplementar.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/github/github-sample-repositories.ts:276`: a primeira linha do comentário do
  `SAMPLE_BACKLOG_FILES` tinha 115 colunas (regra: 80 colunas do repo; o Biome não reformata comentário).
  Corrigido: o parágrafo foi reorganizado, sem mudar o texto.
- `packages/kanban-contract/src/specFrontmatter.ts:93`: `contendsOn` limita a quantidade (20), mas não o
  tamanho de cada caminho. O valor vem do repositório, vai para o documento do card e para cada item do
  ciclo (até 10 itens). Só um caminho patológico chega perto do limite de 1 MiB do documento, e o
  `dependsOn` tem a mesma exposição. Sugestão para uma spec futura: teto de tamanho por caminho no parser.
  Não aplicado, porque muda o contrato do parser fora do corte.
- `packages/kanban-contract/src/specFrontmatter.ts:85`: a normalização não remove `/` inicial nem resolve
  `a/./b`, então `/apps/x.ts` e `apps/x.ts` não se cruzam. É o que a decisão D2 do plano escolheu
  (igualdade exata depois de trim, `./`, `/` final e `//`). Fica registrado como limite conhecido.
- `packages/kanban-contract/src/cycle.ts:275`: com concorrência 2 e as duas vagas ocupadas, um item
  pendente que cruza com um dos rodando também mostra "Espera por …", embora ele fosse esperar uma vaga de
  qualquer jeito. A frase continua verdadeira, então não mexi.

### ✅ OK

- **Resolução do conflito do merge** (`apps/api/(shared)/lib/spec-draft.ts:328-351`): a main trocou
  `parseSpecFrontmatter` por `checkSpecDraft` (`spec-draft-check.ts`), que devolve
  `{ ok: true, spec: SpecFrontmatter }`. O tipo `SpecFrontmatter` desta branch já tem `contendsOn`, então
  `checked.spec.dependsOn` e `checked.spec.contendsOn` estão certos. O import de `parseSpecFrontmatter`
  saiu e não sobrou uso dele no arquivo. Typecheck da API passa.
- **Interação com `cycle-schedule`**: o agendamento cria o ciclo por `createCycle`
  (`cycle-schedule.ts:176`), que passa por `checkCycle` e monta os itens com `newItem`
  (`orchestrator/cycle.ts:137-146,165`). O item agendado grava o mesmo snapshot `contendsOn` que o manual.
  `createCycle` é o único lugar que monta `CycleItemRecord` novo (busca por `newItem` e `createOnBoard`),
  e o ciclo que sai da fila por `startNextQueued` usa os itens gravados na criação. Não há caminho de
  criação que pule o snapshot.
- Todo avanço passa por `advanceCycle` → `pickCycleStarts`: criação, fim de item (`onCycleItemSettled`),
  retomada (`resumeCycle`), falha de disparo dentro de `advance` e reconciliação. Ciclo pausado tem 0
  vagas. Com concorrência 1, o primeiro pendente sempre entra, porque não há outro item rodando para
  cruzar.
- `hasIdleSlot` (`orchestrator/cycle.ts:496-502`) devolve `false` quando todo pendente está barrado por
  contenção, e `reconcileCycle` sai antes do `advance` (`:480-485`). O `GET` do ciclo com a vaga em espera
  não chama `applyAdvance`.
- Mappers: `cycle.mapper.ts:140-165` e `card.mapper.ts:573` leem documento antigo sem o campo como `[]`.
  `toCycleDTO` espalha o item, e `contendsOn` chega ao `CycleItemDTO` do SDK.
- `card-sync.ts:220-221`: comparar `contendsOn` em `sameFields` não gera escrita para card sem o campo
  (o mapper lê `[]` e o sync calcula `[]`). Só card cuja spec declara arquivos é regravado no primeiro sync.
- Contrato primeiro: `pickCycleStarts`, `cycleContentions` e `normalizeContendedPath` vivem em
  `@repo/kanban-contract`, e a API e o app importam de lá. Nenhum tipo paralelo.
- i18n: a única string nova (`cycles.detail.progress.contention`) está no dicionário e é usada com
  `fillMessage`. Nenhum `error.code` novo.
- UI (`CycleProgressTable.tsx:163-174`), revisada com `web-design-guidelines` por leitura: texto em
  `text-xs text-muted-foreground` com `text-pretty`, dentro do `th scope="row"`, mesmo padrão do título ao
  lado. A linha mostra títulos de spec, nunca caminhos. Sem animação nova, então `review-animations` não
  se aplica.
- Segurança: o diff não toca guard, papel efetivo, sessão, token, webhook, contrato dos agentes, runner,
  upload nem regras do Firestore. `contendsOn` não vai para a visão do agente (`agent-card-view.ts` monta
  o `spec` a partir do arquivo lido, não do card). Sem superfície de segurança. O teto de tamanho por
  caminho ficou nas sugestões acima.
- O corte de MVP da spec bate com a entrega: o parser lê `contends_on`, a vaga pula o item que cruza, a
  tela mostra o motivo e nada muda com concorrência 1. Os dois itens "fora do corte" seguem fora.
- Comentários novos explicam o porquê (`hasIdleSlot`, `contendsOn` no tipo) e não citam artefato do fluxo.

### 👁 Verificar no `/test`

1. O roteiro da seção 8 do plano no emulador (handoff, item 1): sincronizar o backlog, criar ciclo com
   `search-cards`, `keyboard-shortcuts` e `dark-theme`, concorrência 2. Esperado: `search-cards` e
   `dark-theme` rodando, `keyboard-shortcuts` pendente com "Espera por Busca por texto nos cards: mexem nos
   mesmos arquivos.", e a linha some quando `search-cards` sai. Essa é a afirmação que sustenta o corte e
   prova a normalização do `./` em `keyboard-shortcuts`.
2. A linha de espera em tema claro, tema escuro e 390 px (handoff, item 2). Ninguém olhou a tela ainda.
3. O `GET` da tela do ciclo com a vaga em espera não sobe `revision` do board (handoff, item 3). A leitura
   confirma que `reconcileCycle` não avança; falta conferir no emulador que nenhuma outra escrita acontece
   nesse `GET`. Repro: anotar `board.revision` na UI do emulador, recarregar a tela do ciclo três vezes e
   comparar.
4. `pnpm --filter app test` completo (handoff, item 4): a primeira rodada do develop teve 3 falhas não
   identificadas. Se voltarem, nomear os testes.
5. Ciclo criado por agendamento grava `contendsOn` nos itens. A leitura confirma o caminho (`createCycle`),
   mas não há teste: `cycleScheduleRun.test.ts` mocka `createCycle`. Repro, se barato: agendamento com
   `specCount` 3 sobre a amostra, disparar `cron/cycle-schedules` e ler `items[].contendsOn` no documento do
   ciclo.

## Correções aplicadas

- `apps/api/(shared)/lib/github/github-sample-repositories.ts:276-279`: parágrafo do comentário de
  `SAMPLE_BACKLOG_FILES` reorganizado para caber em 80 colunas. Só mudou a quebra de linha.

## Raio de impacto

- `@repo/kanban-contract`: `SpecFrontmatter.contendsOn` e `CycleItemState.contendsOn` agora são
  obrigatórios. Consumidores: `apps/api` (sync, aprovação de rascunho, mappers, orquestrador) e `apps/app`
  (`cycleProgress`). O `apps/runner` não usa esses tipos, e o typecheck de todos os 13 workspaces passa.
- `advanceCycle` mudou o laço de escolha para `pickCycleStarts`. Sem `contendsOn`, a ordem de partida é a
  mesma de antes, porque `crosses` exige as duas listas não vazias.
- `@repo/sdk`: `CardSpecDTO.contendsOn` e `CycleItemDTO.contendsOn`. Campo novo em DTO de resposta, sem
  action nova.
- `cycleProgress` agora pede `options` além de `items`. O único chamador (`CycleDetailClient.tsx:184`)
  passa o `CycleDTO` inteiro.

## Lacunas de teste

O handoff listava uma lacuna: card antigo sem `contendsOn` só ganha o campo no próximo sync, coberto em
`cardSync.test.ts` e não exercitado contra o Firestore. **Continua aberta**, e não pede teste de emulador:
não há consulta, índice nem regra nova.

Lacunas novas, para o `/test` decidir:

- `card.mapper.ts:573`: nenhum teste lê documento de card sem `spec.contendsOn` (ou com valor malformado)
  e espera `[]`. O equivalente do ciclo existe em `cycleMapper.test.ts:113`.
- Caminho do agendamento até o snapshot (item 5 da lista acima): coberto só por leitura.

## Decisões em aberto

Nenhuma. Não precisei tomar decisão sem o usuário: a única correção é de forma.

## Gates

- `pnpm turbo run typecheck`: 13 de 13 workspaces sem erro (5 do cache).
- `pnpm check`: `Checked 1521 files`, sem correção.
- `pnpm --filter api test apiErrorCodes`: 2 passaram.
- Suítes Vitest: não rodei. A correção é só em comentário, e rodar a suíte é do `/test`.

## Plano de commits

1. `style(api): wrap sample backlog doc comment`
   `apps/api/(shared)/lib/github/github-sample-repositories.ts`
2. `docs(features): cycle-contention-aware review`
   `docs/features/cycle-contention-aware/review/review.md`, `docs/features/cycle-contention-aware/STATE.md`

Título de PR sugerido: `feat: skip cycle items that contend for files with running ones`.

## Commits realizados

- `81a27347` merge de `origin/main` na branch, antes da revisão. Um conflito em `apps/api/(shared)/lib/spec-draft.ts`, resolvido lendo `dependsOn` e `contendsOn` de `checked.spec`.
- `3b39e94a` style(api): wrap sample backlog doc comment
- docs(features): cycle-contention-aware review (este arquivo e o `STATE.md`)

Os commits foram enviados ao remoto (`origin/feat/cycle-contention-aware`) ao fim da etapa, pelo disparo do board.
