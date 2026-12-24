# Plano: fechar uma spec sem gerar conflito no BACKLOG.md

Spec de origem: [`specs/features/conflict-free-spec-closing.md`](../../../../specs/features/conflict-free-spec-closing.md).
Branch: `feat/conflict-free-spec-closing`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões
estão na seção 11, com a regra usada.

Convenção deste documento: `card-sync.ts` é `apps/api/(shared)/lib/card-sync.ts`; "spec aberta" é a que casa com
`specAuthoring.path`; "spec entregue" é a que está em `<featuresDir>/<slug>/spec.md`.

## 1. Contexto

**Resumo.** A sincronização do backlog passa a descobrir as specs pela árvore da branch base (pasta de specs abertas e
pasta de features), com o índice só dando a ordem. Com isso, o fechamento de uma spec deixa de editar `BACKLOG.md` e
`AUDIT.md`, que são os arquivos em que as branches conflitam.

**Objetivos (corte de MVP da spec, sem alteração):**

1. A sincronização descobre specs pelas pastas; o índice vale para a ordem, e spec fora dele entra depois.
2. Spec que saiu do índice e existe numa das pastas não vira card órfão.
3. Link do índice para spec já arquivada não aparece como arquivo não encontrado.
4. `/spec --sync <slug>` mexe só na spec: status, mudança de pasta e links. A evidência da entrega fica na pasta da
   feature.
5. `BACKLOG.md` e `AUDIT.md` são escritos só pela auditoria completa. O cabeçalho do `BACKLOG.md` diz a data da última
   auditoria e avisa que o board mostra o estado atual.
6. Dependência entregue é reconhecida pelo status do arquivo, sem a tabela de entregues.
7. O kit leva a regra numa versão nova; repositório com kit antigo continua funcionando com o índice.

**Fora do escopo** (da spec): gerar o `BACKLOG.md` a cada merge; merge `union` do git; conflitos fora de `specs/`;
sincronizar sozinho depois do merge; mover o histórico do `AUDIT.md`.

**Apps impactados:** `packages/kanban-contract`, `apps/api`, `kit/`, `.claude/`, documentação. Em `packages/sdk` mudam
só dois comentários de tipo.

**UI:** nenhuma. Não há tela nova nem alterada, então a etapa de design não se aplica e o `/test` não precisa de
passada visual.

**Papel no board:** sem mudança. A rota segue com `requireBoardApi("prioritize", …)`
(`apps/api/app/(routes)/boards/[id]/cards/sync/route.ts:16`).

**Dependências externas:** API do GitHub, pelo `GithubClient` que já existe. O endpoint da árvore já é usado
(`apps/api/(shared)/lib/repo-setup/repo-detection.ts:79`). Sem variável de ambiente, índice do Firestore, código de
erro ou permissão nova.

## 2. Como funciona hoje

| Fato | Onde |
|------|------|
| `readBacklog` lê o índice, extrai os links `.md` e lê até 200 arquivos | `card-sync.ts:125-180`, limite em `:29` |
| Arquivo sem frontmatter é ignorado em silêncio; frontmatter inválido vira spec com `status: ""` e `frontmatterError` | `card-sync.ts:85-104` |
| Slug do card = `id` do frontmatter; sem frontmatter legível, vem do caminho | `card-sync.ts:90`, `packages/kanban-contract/src/backlogApproval.ts:119` |
| Para dois arquivos com o mesmo `id`, vale o primeiro da lista; o outro vai para `skipped` como `slug_duplicated` | `card-sync.ts:245-263` |
| Card cujo slug não está entre as specs lidas vira órfão, salvo se nasceu no board | `card-sync.ts:318-351` |
| Dependência fora do backlog lido dá `dependency_missing`; lida com outro status, `dependency_pending` | `backlogApproval.ts:55-65` |
| A ordem do backlog só vale para card novo ou devolvido a Tarefas pela sincronização | `card-sync.ts:431`, `:562` |
| Card em Rascunhos nunca é tocado pela sincronização | `card-sync.ts:628-631` |
| `getTree` devolve caminho, tipo e modo, com `truncated`, e `null` em 404 ou 409 | `github-rest-client.ts:480-509`, schema em `:59-68` |
| O cliente falso calcula o sha como o git faz | `github-fake-client.ts:24-30` |

O chamador é um só: a rota `cards/sync`. Ela lê os cards depois do GitHub (`route.ts:27`) e de novo depois de gravar
(`route.ts:37`). Nenhum outro código da API, do app ou do runner lê o índice. A auditoria e o `/spec` leem o arquivo
pelo agente, no repositório.

`backlogSync.indexPath` e `indexSha` são só gravados e devolvidos. Ninguém compara o sha para decidir se sincroniza,
então o contrato deles não muda.

## 3. Dados

Coleção `card`. Um campo novo, interno da API:

| Campo | Tipo | Ausente vale | Para quê |
|-------|------|--------------|----------|
| `specReadVersion` | `number` | `null` | Diz com qual versão do leitor de frontmatter a sincronização preencheu o card. Sem ele não dá para reaproveitar o card pelo sha |

Por que o campo é necessário: o mapper troca `contendsOn` ausente por `[]` (`card.mapper.ts:726`). Um card gravado
antes de esse campo existir teria o sha igual ao do arquivo e nunca mais seria relido, então ficaria para sempre sem
`contendsOn`. O teste `cardSync.test.ts:223` protege esse caso no plano, e o reaproveitamento o quebraria por fora. O
mesmo vale para o próximo campo que o parser ganhar: quem mudar o que `readSpecFile` extrai sobe a constante.

O campo fica no `CardRecord` como opcional, igual a `coverImage` (`card.mapper.ts:96`), é lido no `toDTO` e sai do
objeto em `toCardDTO` (`card.mapper.ts:810-821`). Não entra no SDK.

Sem backfill. Na primeira sincronização depois do deploy todos os cards são relidos e regravados, e o resultado mostra
esses cards como atualizados. Da segunda em diante só os arquivos que mudaram são lidos.

## 4. Contrato (`@repo/kanban-contract`)

### 4.1 Regra de pastas

Função nova em `packages/kanban-contract/src/specBacklog.ts`, já exportado pelo `index.ts:45`:

```ts
export type SpecLocation = { slug: string; delivered: boolean };

/** Where a repository path sits in the spec folders of `board.yml`; `null` when it is in neither. */
export function specLocator(
    config: Pick<BoardConfig, "featuresDir" | "specAuthoring">
): (path: string) => SpecLocation | null;
```

Regras:

- Normalize `featuresDir` e `specAuthoring.path` com `resolveRepoPath("", …)` (`specBacklog.ts:7`), que tira `./`,
  barra repetida e barra final. Se der `null`, aquela pasta não casa com nada.
- Entregue: `<featuresDir>/<slug>/spec.md`, com um nível só de pasta. É conferida antes da aberta.
- Aberta: o template com cada `{slug}` trocado pelo mesmo valor. Monte uma regex ancorada, com o resto do template
  escapado, a primeira ocorrência como `([a-z0-9-]+)` e as demais como `\1`. Cobre `specs/features/{slug}.md`,
  `specs/{slug}/spec.md`, `specs/{slug}/{slug}.md` e `specs/{slug}-spec.md`.
- O slug capturado precisa passar em `isValidSlug` (`boardConfig.ts:379`). É isso que deixa `README.md`, `TEMPLATE.md`
  e `BACKLOG.md` de fora quando moram na pasta de specs. Um `readme.md` minúsculo casa, é lido e ignorado por não ter
  frontmatter.
- Se `specAuthoring.path` apontar para a própria pasta de features, tudo casa como entregue. Não muda o resultado: quem
  decide se a spec foi entregue é o status do arquivo, e `delivered` só ordena.

`specSlugFromPath` continua como está, para caminhos fora das duas pastas. Em `readSpecFile`, use
`locate(path)?.slug ?? specSlugFromPath(path, featuresDir)`. Sem isso, dois arquivos quebrados em
`specs/<slug>/spec.md` ganhariam o mesmo slug, `spec`.

### 4.2 Comentários que ficaram falsos

- `backlogApproval.ts:25-28`: `statusOf` devolve `undefined` quando o repositório não tem a spec, não quando o índice
  não a lista.
- `packages/sdk/src/types/board/card.ts:114` (`orphan`) e `:216-218` (`specCount`, `skipped`): mesmo ajuste. Só texto.

### 4.3 Versão do kit

`KIT_VERSION` de 9 para 10 (`packages/kanban-contract/src/kit.ts:1`), com digest novo em `MANAGED_DIGESTS`
(`__tests__/kitSync.test.ts:18`). Detalhes na seção 6.3.

## 5. API

### 5.1 Cliente do GitHub

`GithubTreeEntry` (`github-client.ts:120-124`) ganha `sha: string`, obrigatório.

- `github-rest-client.ts:59-68`: `sha: z.string()` no schema; `:496-506`: copie para a entrada.
- `github-fake-client.ts:493-520`: `sha: blobSha(conteúdo)` nos dois ramos. O sha tem de ser o mesmo que `readFile`
  devolve.
- `__tests__/repoDetection.test.ts:24-30`: a fixture monta entradas à mão e precisa do campo.

O sha que `readFile` devolve é o do blob, o mesmo da árvore. Confira no `/test` (seção 9, V5).

### 5.2 `readBacklog`

Assinatura nova: `readBacklog(client, board, existing: CardRecord[])`. A rota passa a chamar `listByBoard` antes da
leitura do GitHub e usa a mesma lista no plano. O número de leituras do Firestore não muda.

`BacklogSpec` ganha `readVersion: number | null`. Constante nova em `card-sync.ts`: `SPEC_READ_VERSION = 1`.
`readSpecFile` preenche com ela; `syncedFields` grava `specReadVersion: spec.readVersion`; `sameScalarFields` compara os
dois. Uma spec montada a partir do card leva a versão do card, para uma leitura velha não ganhar o selo de nova.

Passos, com a árvore completa:

1. `backlog.source === "manual"` recusa, como hoje.
2. Leia índice e árvore com `Promise.all`. Índice ausente continua respondendo `BOARD_BACKLOG_INDEX_NOT_FOUND` (422).
3. `links = extractBacklogLinks(...)`.
4. `folderFiles`: entradas da árvore com `type: "blob"` e modo `100644` ou `100755`, diferentes do índice, que casam
   com `specLocator`. Ordem: entregues primeiro, depois abertas, cada grupo pelo caminho.
5. `queue = [...new Set([...links, ...folderFiles.map((file) => file.path)])]`.
6. Para cada caminho da fila:
   - está em `folderFiles` e o sha é reaproveitável (5.3): use a spec do card, com o caminho da fila;
   - casa com `specLocator` e não está na árvore: marque como sumido e não leia;
   - resto, inclusive link para fora das duas pastas: entra na lista de leitura.
7. Leia os 200 primeiros da lista (`BACKLOG_SYNC_MAX_FILES`). O que passar disso vai para `skipped` com `limit`, e, se
   houver card, entra com o que o board já sabia (5.4).
8. Monte `specs` percorrendo a fila na ordem, para o plano ver o índice primeiro.
9. Caminho sumido só vira `not_found` se o slug dele não for o `id` de nenhuma spec montada nem o slug de nenhum
   `folderFiles`. É assim que o link velho de uma spec arquivada deixa de aparecer, inclusive quando a pasta da feature
   tem nome diferente do `id`. O link quebrado de verdade continua no aviso.

Esqueleto:

```ts
const [index, tree] = await Promise.all([
    client.readFile(board.repository, backlog.index, baseBranch),
    client.getTree(board.repository, baseBranch),
]);
if (!index) {
    return refuse("BOARD_BACKLOG_INDEX_NOT_FOUND", HTTP_STATUS.UNPROCESSABLE_ENTITY);
}
const links = extractBacklogLinks(index.content, backlog.index);
const { specs, skipped } =
    tree === null || tree.truncated
        ? await readFromIndex({ client, board, existing, links })
        : await readFromFolders({ client, board, existing, links, tree });
```

`readFromIndex`, `readFromFolders`, `reusableSpecs` e `specFromCard` são funções do mesmo arquivo. Se `card-sync.ts`
(659 linhas) ficar difícil de ler, mova a leitura inteira para `apps/api/(shared)/lib/backlog-read.ts`, sem criar camada
além disso.

### 5.3 Quando é seguro pular a leitura

O card guarda título, `spec.path`, `spec.sha`, `spec.status`, `spec.dependsOn` e `spec.contendsOn`, e o slug é o `id`.
É tudo o que `readSpecFile` devolve para um frontmatter válido (`card-sync.ts:105-119`). Como o sha identifica o
conteúdo, o índice de reaproveitamento é por sha, não por caminho: um arquivo movido sem edição também aproveita.

Um card serve para reaproveitar quando todas valem:

| Condição | Motivo |
|----------|--------|
| `lane !== "drafts"` | A sincronização não escreve em rascunho |
| `spec.ref === null` | Com `ref` na branch, o status pode não ser o do arquivo: a aprovação do rascunho grava `readyStatus` no card com o arquivo ainda `proposed` (`spec-draft.ts:349-356`) |
| `spec.sha !== ""` e `spec.status !== ""` | Status vazio é frontmatter que não abriu |
| `specReadVersion === SPEC_READ_VERSION` | Seção 3 |

| Caso | O que acontece |
|------|----------------|
| Arquivo sem frontmatter | Não tem card. É relido a cada sincronização e conta no limite, como hoje |
| Card com frontmatter inválido | Sempre relido, para a sincronização reavaliar o erro. Conta no limite |
| Card órfão | Reaproveita. Marcar órfão não mexe em `spec` (`card-sync.ts:339-349`), então a spec que volta traz o card de volta sem leitura |
| Rascunho | Relido se o arquivo estiver na base; o plano não o altera |
| Card criado no board, já mergeado (`ref` preenchido) | Relido uma vez; a gravação põe `ref: null` e daí em diante aproveita |
| Card descartado (faixa Descartados) | Continua em `listByBoard`, reaproveita e fica na faixa |
| Card com `deletedAt` | Fora de `listByBoard` (`card.repository.ts:172-181`). O arquivo é lido e o card, recriado, como hoje |
| Spec com slug inválido ou duplicado | Não tem card próprio. Relida a cada vez |

A aprovação pelo painel não atrapalha: grava só `specApproval` (`apps/api/(shared)/lib/backlog-approval.ts:51`), e o
status do card segue o do arquivo. O título também só é escrito pela sincronização e pelo fluxo de rascunho.

O limite de 200 passa a contar só os arquivos lidos em cada sincronização, sem o índice e sem os reaproveitados. Um
repositório com 300 specs entra em duas: a primeira lê 200, a segunda lê as 100 que faltam.

### 5.4 O que o board já sabia (`specFromCard`)

`specFromCard(card, path)` monta uma `BacklogSpec` a partir do card, ou `null` para rascunho e para card com `ref`
preenchido. Card com `frontmatter_invalid` devolve o erro guardado no bloqueio. A spec leva o sha e a versão do card,
então a próxima sincronização lê o arquivo.

Uso: arquivo que passou do limite, e specs conhecidas só pela pasta quando a árvore vem cortada (5.5). O card é achado
pelo caminho e, se não houver, pelo slug do `specLocator`, que cobre o arquivo que mudou de pasta. Assim o card não vira
órfão e quem depende dele não recebe `dependency_missing` por falta de leitura. Hoje os dois erros acontecem com
qualquer spec além da posição 200.

### 5.5 Árvore cortada ou ausente

Com `truncated: true` ou `null`, nada é decidido pela árvore:

1. Leia os links do índice, até 200, sem reaproveitar. É a leitura de hoje.
2. Link que deu `not_found` e casa com a pasta de specs abertas: tente `<featuresDir>/<slug>/spec.md` dentro da mesma
   vaga de concorrência. Achou, a spec entra e o link não aparece no aviso. Cobre o índice atrasado.
3. Card que o índice não alcançou, não é órfão, tem o caminho numa das duas pastas e não teve esse caminho conferido no
   passo 1 ou 2: entra pelo `specFromCard`. Fica como está, com o último status conhecido, e segue satisfazendo
   dependências.
4. Todo o resto vira órfão pela regra de hoje, inclusive o card cujo arquivo foi procurado e não existe.

Efeito colateral aceito: num repositório com árvore cortada, apagar a spec e o link juntos deixa o card como está, em
vez de órfão. Uma spec nova fora do índice só aparece quando o índice a listar. O GitHub só corta árvores muito grandes;
a documentação do limite não pôde ser lida nesta etapa, e o código depende só do campo `truncated`.

Erro do GitHub na árvore (limite de taxa, permissão) segue o `catch` atual e responde com o código que
`githubErrorResponse` já dá.

### 5.6 Duplicadas, ordem e órfãos

- Mesmo `id` em dois arquivos: vence o primeiro da fila, e o outro aparece em `skipped` com `slug_duplicated` e o
  caminho dele. Se o índice lista os dois ou só um, vale a ordem do índice, como hoje. Se nenhum está no índice, a
  entregue vence a aberta, e entre duas pastas de feature vence a primeira em ordem alfabética.
- As specs fora do índice entram depois das listadas: entregues, depois abertas, em ordem alfabética do caminho. Só
  afeta card novo e card que a sincronização devolve a Tarefas. A ordem dos demais é do board.
- `acceptSpecs`, `writeOrphans`, `brokenCardFixedBy` e `withCardSlugOfPath` não mudam. A regra de órfão muda porque a
  lista de specs agora inclui as pastas.
- Atualize os comentários de `planBacklogSync` (`card-sync.ts:600-609`) e de `BacklogSyncPlan.specCount` (`:202`): onde
  dizem "index", passa a ser "backlog", o que está nas pastas ou no índice.

### 5.7 Rota

`route.ts`: mova `cardRepository.listByBoard` para antes de `readBacklog` e passe `existing`. O corpo da resposta e os
status não mudam. A leitura adiantada aumenta o intervalo entre ler e gravar o card em alguns segundos na primeira
sincronização. A mudança de faixa já é protegida por transação (`card.repository.ts:408-421`) e a atualização comum não
grava faixa nem estado. Sobra um caso: uma aprovação feita pelo painel nesse intervalo pode ter o `ready` regravado como
`false`. A janela já existe hoje, só fica maior, e a sincronização seguinte corrige.

Tabela de erros, sem código novo:

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `BOARD_BACKLOG_SOURCE_MANUAL` | 409 | backlog manual |
| `BOARD_BACKLOG_INDEX_NOT_FOUND` | 422 | índice ausente, mesmo com specs nas pastas |
| códigos de `githubErrorResponse` | os atuais | falha ao ler índice, árvore ou arquivo |

### 5.8 Repositório de exemplo do emulador

Em `github-sample-repositories.ts`:

- linha 12 do índice com link velho: `features/fork-cleanup.md`, mantendo o link atual da seção Delivered;
- arquivo novo `specs/features/release-notes.md`, `proposed`, sem linha no índice.

O aviso continua só com `legacy-export`. `SAMPLE_SPEC_COUNT` vai de 11 para 12 (`boardCardsRoutes.test.ts:132`), e a
lista de não prontos ganha `["release-notes", "proposed", []]` depois de `offline-mode`. Atualize o comentário do objeto
(`:275-281`), o teste `githubFakeClient.test.ts:72` e a tabela de `docs/SETUP.md:513-522`. O `boardFlow.spec.ts` do e2e
não conta cards, então não muda.

## 6. Fechamento, comandos e kit

### 6.1 O que `/spec --sync <slug>` passa a escrever

| Arquivo | O que muda |
|---------|------------|
| `docs/features/<slug>/spec.md` | Vem de `specs/features/<id>.md` por `git mv`; frontmatter `done`, `feature`, `updated`; bloco Resumo; links de saída; seção `## Entrega` no fim |
| `docs/features/<slug>/STATE.md` | `spec: <id>`, só se faltar |
| Outros documentos com link para `specs/features/<id>.md` | Só o caminho do link |

Nada em `specs/BACKLOG.md` nem em `specs/reference/AUDIT.md`, nem para corrigir link. O `grep` de links do §4.1 da skill
ganha a exclusão dos dois arquivos no modo fechamento.

A evidência mora em `## Entrega`, no próprio `spec.md`. 27 specs arquivadas já têm essa seção (por exemplo,
`docs/features/board-card-filters/spec.md:78`). Conteúdo, tirado do que hoje vai para o `AUDIT.md`: data e branch; cada
item do corte com `arquivo:linha`; placar do `/test`; 🔒; deriva; o que ficou aberto. O que a entrega libera deixa de
ser escrito nas outras specs: o board calcula pelo status, e a auditoria reordena a fila.

Commit: `docs(specs): archive <id>`, com a spec movida e os links.

Um ensaio em clone descartável, com `git mv`, `status: done` e `## Entrega` em duas specs reais deste repositório em
branches separadas, mergeou as duas em sequência sem conflito.

### 6.2 Todo lugar que manda escrever no índice

Saiu de `grep -rnE "BACKLOG|AUDIT\.md"` fora de `docs/features/` e `specs/`. Se sobrar um, o conflito continua.

| Arquivo | Mudança |
|---------|---------|
| `.claude/skills/spec-audit/SKILL.md:3` | Descrição: fechamento não regrava `BACKLOG.md` nem `AUDIT.md` |
| `…/SKILL.md:14-26` (§0) | O merge leva código e spec arquivada; a fila do arquivo espera a auditoria completa |
| `…/SKILL.md:116-119` (§4.1, passo 0) | Garantir a linha em "Entregues" só na auditoria completa |
| `…/SKILL.md:137-139` (passo 6) | Fechamento: escreva `## Entrega` no `spec.md`. Auditoria completa: o mesmo, mais a linha em "Entregues" |
| `…/SKILL.md:141-153` (passo 8) | Excluir `specs/BACKLOG.md` e `specs/reference/AUDIT.md` do `grep` no fechamento |
| `…/SKILL.md:223-243` (§7) | Só a auditoria completa escreve os dois. Item 5: tirar a frase que diz que o board usa a tabela para dependência. Cabeçalho novo do `BACKLOG.md` (6.4). `AUDIT.md`: a rodada, não a evidência item a item de entrega nova |
| `…/SKILL.md:274-315` (§9) | Tirar os passos 5 e 6; passo novo para `## Entrega`; pré-condição e relatório sem o `BACKLOG.md`; lista de arquivos do commit |
| `…/SKILL.md:317-322` (Limites) | Separar o que cada modo escreve |
| `.claude/commands/test.md:34-38` e `kit/commands/test.md:16-20` | Seção gerenciada (6.3) |
| `.claude/commands/test.md:184-189` (Passo 6) | "Arquiva a spec"; sem "atualiza o `BACKLOG.md`" |
| `.claude/commands/spec.md:27`, `:34` e `kit/commands/spec.md:13`, `:20` | Seção gerenciada (6.3) |
| `.claude/commands/spec.md:87`, `:97`, `:101`, `:122-123`, `:126-128`, `:145-151`, `:166-169` | Descoberta, spec dirigida e triagem gravam só as specs. `BACKLOG.md` só em `--sync` sem slug. `--status` e `--next` listam `specs/features/` pelo frontmatter e usam o índice para a ordem |
| `.claude/commands/analyze.md:47-49` | Argumento vazio: ofereça as specs de `specs/features/` pelo status do arquivo, na ordem do `BACKLOG.md`; as de fora dele, depois. Ignore linha da fila sem arquivo |
| `.claude/commands/cycle.md:220-233` (Passo 5.1) e `:282-285` (Passo 8) | Fechamento sem `BACKLOG.md`. A auditoria do Passo 1 segue escrevendo os dois; diga para propor o commit dela em branch própria quando houver outra PR aberta |
| `.claude/commands/commands.md:22-33` | Diagrama e linha do `/spec` |
| `.claude/agents/estrategista-produto.md:26`, `:74`, `:88`, `:93-96`, `:141-144` | Descoberta e spec dirigida não editam o índice; fechamento também não |
| `CLAUDE.md:132-139` | "arquiva a spec"; a fila do arquivo é da auditoria |
| `specs/README.md:3-8`, `:70-81` | Idem, e a árvore: `BACKLOG.md` é ordem, regravado pela auditoria |
| `docs/AI-WORKFLOW.md:36`, `:57-62`, `:236-259` | Idem. Trocar o item das "linhas diferentes" pela regra nova |
| `docs/TASK-PIPELINE.md:22-29`, `:250-275` | Idem, no texto e no exemplo |
| `docs/GLOSSARY.md:87-93` | "Backlog" e "Arquivar uma spec" |
| `docs/board/IMPORT.md:12`, `:36`, `:41`, `:61` | Passo 6 e as linhas de `backlog.index`, `featuresDir` e `specAuthoring.path`: as pastas também dizem quais specs existem |
| `docs/board/ARCHITECTURE.md:132` | `specReadVersion` na linha de `card` |

Conferidos e sem mudança: `/develop`, `/review`, `/observe`, `/mediate`, `/fix-checks` e os agents deles não mandam
editar o índice. `/analyze` grava só `in-progress` no arquivo da própria spec (`analyze.md:80-81`).
`board-mode.md:80` e `spec.md:66` citam o `BACKLOG.md` como conflito trivial; continuam certos para branches abertas
antes desta mudança. `.claude/cycle-policy.md` e `.claude/cycle-schedule.jsonc` falam só da auditoria.

### 6.3 Kit, versão 10

O kit não distribui a skill `spec-audit`. Um repositório importado pode receber o trecho novo do `/test` e continuar com
a skill antiga, que manda editar o índice. Por isso o trecho precisa bastar sozinho:

```markdown
- Com `success` e `spec: <id>` no `STATE.md`, feche a spec na mesma branch antes do push, se o repositório
  tiver a skill `spec-audit`: siga o §9 dela para conferir o corte e arquivar em `docs/features/<slug>/spec.md`,
  com a evidência numa seção `## Entrega` do próprio arquivo, e faça um commit próprio,
  `docs(specs): archive <id>`. Não edite `specs/BACKLOG.md` nem `specs/reference/AUDIT.md`, mesmo que a skill
  mande: quem escreve os dois é a auditoria completa, e o board lê a entrega pelo arquivo da spec. Entrega
  parcial planejada não arquiva. Sem esse passo, as specs que dependem dela continuam bloqueadas.
```

No trecho do `/spec`:

- "Leia o código, `specs/features/` e o `specs/BACKLOG.md` antes de perguntar": o índice pode estar atrasado;
- "Não mexa no `specs/BACKLOG.md`: o board acha a spec pela pasta, e a auditoria completa a põe na fila."

A subseção da auditoria completa não muda, nem o marcador `<!-- board-mode:backlog-audit -->`, que a API confere
(`backlogAudit.ts:20`).

Passos: edite `kit/commands/test.md` e `kit/commands/spec.md`; grave `10` em `kit/.kanban/kit-version`; suba
`KIT_VERSION`; rode `pnpm --filter @repo/kanban-contract test kitSync` e copie o digest da falha para
`MANAGED_DIGESTS[10]`; rode `node kit/apply.mjs . --update --yes`, que atualiza `.claude/` e `.kanban/kit-version`. Em
`kit/README.md`, acrescente à subseção "Auditoria do backlog" (`:96-103`) uma frase com a regra e a versão. Se outra
branch tiver tomado o 10 antes, use o número seguinte e recalcule o digest.

Compatibilidade:

| Repositório | Comportamento |
|-------------|---------------|
| Kit antigo, índice em dia | Mesmos cards e mesma ordem. Specs que estavam nas pastas sem link passam a aparecer |
| Kit antigo, specs fora de `specs/features/` e sem `specAuthoring.path` no `board.yml` | A pasta não casa com nada; o índice decide tudo, como hoje |
| Kit 10 | O fechamento não toca no índice |
| Kit 10 com API antiga no ar | O card fechado viraria órfão até a API nova subir. Ver seção 12 |

### 6.4 Cabeçalho do `BACKLOG.md`

É a única edição do arquivo nesta branch, e a última fora da auditoria:

```markdown
> Última auditoria completa: 2026-12-09. Só ela edita este arquivo. Uma spec entregue depois dessa data ainda pode
> aparecer na fila, com link quebrado; o estado de agora está no board, depois de "Sincronizar backlog".
```

Troque também o parágrafo de "Entregues" (`specs/BACKLOG.md:106-108`), que diz que o board lê a tabela. Não mexa em
contadores, fila nem linhas da tabela: a próxima auditoria corrige. O `AUDIT.md` não é editado.

## 7. Efeito na primeira sincronização deste repositório

Conferência local em 2026-12-24, lendo o frontmatter de `specs/features/*.md` e `docs/features/*/spec.md` com o pacote
`yaml` e comparando com os links do `BACKLOG.md`:

| Medida | Resultado |
|--------|-----------|
| Specs em disco | 87: 7 abertas e 80 entregues |
| Links `.md` no índice | 86: 83 specs, mais `specs/README.md`, `docs/board/SCREENS.md` e `specs/reference/AUDIT.md`, os três sem card |
| Entregues com status diferente de `done` | nenhuma |
| `id` diferente do nome do arquivo ou da pasta | nenhum |
| `id` repetido | nenhum |
| Sem frontmatter nas duas pastas | nenhuma |
| Fora do índice | `cycle-contention-aware`, `melhorar-experiencia-no-mobile-gostaria`, `pr-check-links` (`in-progress`) e esta spec |
| Pastas de feature sem `spec.md` | `board-flow-reliability`, `runner-reliability` e as três `in-progress` acima |

As três `in-progress` são as únicas novidades em `main`. Se o board já tem os cards delas, a sincronização os liga ao
arquivo da base. Se não tem, cria em Tarefas, em "Não prontas", com `status_blocked`. As três têm `test = done` no
`STATE.md` e o código na base; se o card estiver em Concluído com a PR mergeada, elas passam a aparecer no aviso de
specs entregues e não arquivadas (`backlogAudit.ts:52-101`), que oferece a auditoria. Hoje esse aviso não as vê. O
estado dos cards em produção não foi consultado.

Leituras: 90 arquivos na primeira sincronização depois do deploy. Nas seguintes, sem mudança no repositório, 3 (os
links sem frontmatter), mais o índice e a árvore.

## 8. Testes

Tudo em Vitest, sem emulador nem app de pé. A regra é lógica pura e a rota já é testada com o repositório em memória
(`fakeCardRepository.ts`) e o cliente falso.

| Arquivo | Casos |
|---------|-------|
| `packages/kanban-contract/__tests__/specBacklog.test.ts` | `specLocator`: padrão; `specs/{slug}/spec.md`; `{slug}` repetido com valores iguais e diferentes; `specs/{slug}-spec.md`; caractere de regex no template; `./` e barra final; `README.md`, `TEMPLATE.md` e slug com maiúscula fora; `docs/features/a/b/spec.md` fora; template igual à pasta de features |
| `packages/kanban-contract/__tests__/kitSync.test.ts` | Digest 10 |
| `apps/api/__tests__/readBacklog.test.ts` (novo) | Cliente de teste que conta `readFile` por caminho: ver a lista abaixo |
| `apps/api/__tests__/cardSync.test.ts` | Fixtures com `readVersion` e `specReadVersion`; card sem versão é regravado com a versão; spec vinda do card não sobe a versão |
| `apps/api/__tests__/boardCardsRoutes.test.ts` | Contagem 12; `release-notes` depois das listadas; link velho de `fork-cleanup` fora do aviso; segunda sincronização devolve tudo `unchanged` |
| `apps/api/__tests__/cardMapper.test.ts` | `specReadVersion` ausente lê `null`; não sai no DTO |
| `apps/api/__tests__/githubRestClient.test.ts` | `getTree` com sha, `truncated` e 404. Hoje não há teste de `getTree` |
| `apps/api/__tests__/githubFakeClient.test.ts`, `repoDetection.test.ts` | Sha da árvore igual ao de `readFile`; fixture com sha |

Casos de `readBacklog.test.ts`:

1. Spec fora do índice entra depois das listadas; entregues antes das abertas.
2. Índice aponta para a pasta aberta e a spec está arquivada: sem `not_found`; também quando a pasta da feature tem nome
   diferente do `id`.
3. Link para arquivo que não existe em pasta nenhuma: `not_found`.
4. Link para fora das duas pastas: lido.
5. Card com o mesmo sha: nenhuma leitura. Com `ref`, rascunho, status vazio ou versão antiga: lê.
6. Arquivo movido sem edição: nenhuma leitura, caminho novo.
7. Mais de 200 arquivos novos: 200 lidos, o resto em `limit`. Os reaproveitados não contam.
8. Acima do limite com card: a spec entra pelo card, com o sha antigo.
9. Árvore cortada e árvore `null`: lê só o índice; card conhecido só pela pasta não vira órfão; link velho resolve pela
   pasta da feature; card com arquivo procurado e ausente vira órfão. Junte com `planBacklogSync` para ver a escrita.
10. Índice ausente: 422, mesmo com specs nas pastas.
11. Mesmo `id` aberto e entregue, fora do índice: vence a entregue, a aberta em `slug_duplicated`.
12. Dependência entregue e fora do índice: nenhum bloqueio.

## 9. Verificar no `/test`

Sem browser: não há superfície visual. Registre isso no `report.md`.

- V1. Em clone descartável, feche duas specs diferentes em duas branches seguindo o §9 novo e mergeie uma depois da
  outra. Esperado: nenhum conflito em `specs/`. Repita com o `git mv` de duas specs que um mesmo documento cita.
- V2. Rode `readBacklog` e `planBacklogSync` contra este repositório, com um `GithubClient` que lê o disco e calcula o
  sha como o git. Esperado: 87 specs ou o total do dia, `skipped` vazio, nenhum órfão; na segunda passada, 3 leituras.
- V3. Na pilha do emulador (`pnpm stack:up`), sincronize o `sample-app` duas vezes pela API. Esperado: 12 cards,
  `release-notes` em "Não prontas", aviso só com `legacy-export`, segunda sincronização sem escrita. Confira que
  `specReadVersion` está no documento e não na resposta.
- V4. Copie o repositório numa pasta temporária, aplique o kit 9 (extraia com `git archive origin/main kit`), depois
  `node kit/apply.mjs <pasta> --update --yes` com o 10. Esperado: só os trechos do `/spec` e do `/test` mudam e
  `kit-version` vira 10.
- V5. Compare, com um repositório real, o sha de um arquivo em `git/trees` e em `contents`. Sem acesso ao GitHub, 🔒.
- V6. O fechamento desta própria spec, no fim do `/test`, segue a regra nova: o commit `docs(specs): archive
  conflict-free-spec-closing` não contém `BACKLOG.md` nem `AUDIT.md`.
- V7. Repita o `grep` da seção 6.2 e confirme que só a auditoria completa manda escrever nos dois arquivos.
- V8. 🔒 A queda no número de conflitos só se mede duas semanas depois da entrega.

Não dá para produzir com o cliente falso: árvore cortada. Fica coberta pelo teste unitário.

## 10. Critérios de aceite (checklist)

- [ ] **Spec fora do índice vira card**
  Uma spec em `specs/features/` ou em `docs/features/<slug>/spec.md`, sem link no `BACKLOG.md`, entra na sincronização.
  A aberta vai para o fim de Tarefas, depois das que o índice lista; a que tem o status entregue vai para Concluído.

- [ ] **O índice continua dando a ordem**
  Cards novos entram na ordem do índice, e os de fora em ordem alfabética depois deles. A ordem que a pessoa montou no
  board não muda em nenhuma sincronização.

- [ ] **Spec que saiu do índice não vira órfã**
  Se o arquivo existe numa das pastas, o card segue ligado a ele. Um card que já estava órfão por esse motivo volta ao
  normal. Card sem arquivo em lugar nenhum continua virando órfão, e card nascido no board continua protegido.

- [ ] **Link velho de spec arquivada some do aviso**
  O índice aponta para `specs/features/<id>.md` e a spec está na pasta da feature: nada em `skipped`. Um link para uma
  spec que não existe em pasta nenhuma continua aparecendo como `not_found`.

- [ ] **Dependência entregue desbloqueia sem a tabela**
  Uma spec com `depends_on` numa entregue que o índice não cita fica sem bloqueio. Dependência aberta segue como
  `dependency_pending`, e a que não existe segue como `dependency_missing`.

- [ ] **Arquivo que não mudou não é lido**
  Com o mesmo sha e a versão atual do leitor, a sincronização usa o card. Card com `spec.ref`, frontmatter inválido ou
  versão antiga é relido. Um card antigo sem `contendsOn` ganha o campo na primeira sincronização depois do deploy.

- [ ] **O limite conta só leitura**
  Um repositório com 80 entregues sem mudança e 10 novas lê 10. Acima de 200 leituras, o que sobra aparece como
  `limit`, os cards existentes ficam como estavam, e a sincronização seguinte continua de onde parou.

- [ ] **Árvore cortada volta ao índice**
  Com `truncated` ou árvore ausente, nenhum card conhecido pela pasta vira órfão por falta de informação. O índice é
  lido como antes, e o link velho ainda encontra a spec na pasta da feature.

- [ ] **Índice ausente continua sendo erro**
  A resposta é 422 com `BOARD_BACKLOG_INDEX_NOT_FOUND`, mesmo com specs nas pastas. Nada é gravado.

- [ ] **Duplicada tem dono definido**
  Dois arquivos com o mesmo `id` geram um card só. O perdedor aparece em `skipped` com `slug_duplicated` e o caminho.

- [ ] **Documento que não é spec fica de fora**
  README, TEMPLATE, o próprio índice e arquivos sem frontmatter não viram card nem aviso.

- [ ] **Template de pasta é respeitado**
  Com `specAuthoring.path: specs/{slug}/spec.md`, a sincronização acha as specs abertas e dá a cada arquivo quebrado o
  slug da pasta, não `spec`.

- [ ] **Fechamento mexe só na spec**
  O commit do fechamento contém a spec movida e os documentos com link corrigido. `BACKLOG.md` e `AUDIT.md` não
  aparecem nele, e a evidência está em `## Entrega`.

- [ ] **Só a auditoria completa escreve no índice**
  Nenhum comando, agent, skill ou trecho do kit manda editar `BACKLOG.md` ou `AUDIT.md` fora de `/spec --sync` sem slug.
  O cabeçalho do `BACKLOG.md` diz a data da última auditoria e manda olhar o board.

- [ ] **Kit antigo segue funcionando**
  Um repositório com kit 9 e índice em dia mantém os mesmos cards e a mesma ordem. A Configuração avisa que há versão
  nova, e o `--update` troca só os trechos gerenciados.

- [ ] **Permissão e contrato intactos**
  `viewer` continua sem sincronizar, e quem não é membro recebe 404. O corpo da resposta não ganha campo.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | A evidência da entrega fica numa seção `## Entrega` do `spec.md` arquivado, sem arquivo novo. 27 specs arquivadas já fazem assim | `repo_pattern` | não |
| D2 | Descoberta, spec dirigida e triagem do `/spec` também deixam de escrever no `BACKLOG.md`. A spec nova aparece no board pela pasta e entra na fila do arquivo na auditoria seguinte | `spec` | sim |
| D3 | Specs fora do índice entram com as entregues antes das abertas, em ordem alfabética do caminho | `least_impact` | sim |
| D4 | Mesmo `id` em dois arquivos: vale a ordem do índice, como hoje; sem índice, a entregue vence. O outro aparece como duplicado | `least_impact` | sim |
| D5 | Índice ausente continua respondendo `BOARD_BACKLOG_INDEX_NOT_FOUND` | `least_impact` | sim |
| D6 | Reaproveitamento pelo sha do conteúdo, com `specReadVersion` no card para obrigar a releitura quando o leitor de frontmatter mudar | `least_impact` | não |
| D7 | Card com frontmatter inválido é sempre relido | `least_impact` | não |
| D8 | Arquivo acima do limite usa o que o card já sabe, em vez de virar órfão, e aparece como `limit` | `spec` | não |
| D9 | Com a árvore cortada, card conhecido só pela pasta fica como está, mesmo que o arquivo tenha sido apagado | `spec` | não |
| D10 | Só casa com a pasta o arquivo cujo slug é kebab-case válido. Os demais seguem dependendo do índice | `repo_pattern` | não |
| D11 | O trecho do `/test` no kit proíbe editar o índice mesmo que a skill do repositório mande, porque o kit não distribui a `spec-audit` | `least_impact` | não |
| D12 | Os textos do app que falam em "índice" ficam como estão. Ajuste sugerido como tarefa separada | `spec` | sim |
| D13 | Esta branch edita o `BACKLOG.md` uma vez, só no cabeçalho e no parágrafo de "Entregues" | `spec` | não |
| D14 | A auditoria dentro do `/cycle` local continua; o texto recomenda branch própria quando houver outra PR aberta | `least_impact` | não |

## 12. Execução, commits e publicação

Ordem de execução:

1. `specLocator` e testes no contrato.
2. `sha` na árvore, nos dois clientes, com testes.
3. `specReadVersion` no mapper; leitura por pastas; rota; amostra do emulador; testes.
4. Comentários do contrato e do SDK.
5. Trechos do kit, versão, digest e `apply.mjs`.
6. Skill, comandos e agent fora dos marcadores.
7. Documentação e cabeçalho do `BACKLOG.md`.
8. Gates: `pnpm turbo run lint typecheck test`.

Commits sugeridos:

1. `feat(kanban-contract): locate open and delivered specs by path`
2. `docs(sdk): describe the backlog sync without the index`
3. `feat(api): expose the blob sha of tree entries`
4. `feat(api): discover backlog specs by folder and reuse unchanged ones`
5. `feat(kanban-contract): close specs without touching the backlog in kit version 10` (kit, `kit.ts`, digest, trechos
   gerenciados e `.kanban/kit-version`, juntos porque o `kitSync.test.ts` compara os quatro)
6. `docs(claude): leave the backlog index to the full audit`
7. `docs: describe spec discovery by folder`
8. `docs(specs): state who writes the backlog and when`
9. `docs(features): conflict-free-spec-closing`

Pendências fora do código:

- Publicar a `apps/api` antes de usar o fechamento novo num board que rode a API antiga. Sem a leitura por pastas, a
  spec fechada sem linha no índice deixa o card órfão e bloqueia quem depende dela. Resolve na primeira sincronização
  depois do deploy.
- Rodar `node kit/apply.mjs <repo> --update` nos repositórios já importados. Até lá eles seguem conflitando.
- O preset do wizard mora em outro repositório (`BOARD_PRESET_REF`, `docs/SETUP.md:105`). Para repositórios novos
  nascerem com a regra, ele precisa de uma tag nova. O conteúdo dele não foi conferido.

Reversão: reverter o código da API devolve a leitura pelo índice. As specs fechadas no intervalo precisariam de uma
auditoria completa para voltar a ele. O campo `specReadVersion` fica no documento sem efeito.

## 13. Riscos

- Branches abertas antes do merge ainda editam o índice e conflitam uma última vez.
- Um repositório com documentos com frontmatter `id` e `status` em `docs/features/<slug>/spec.md` ganha cards que não
  tinha. É o efeito pretendido, mas pode encher Concluído de uma vez.
- Arquivo com slug válido e frontmatter de modelo, como `template.md`, aparece no aviso ou vira card.
- Índice e árvore são lidos em chamadas separadas. Um merge entre as duas pode mostrar um link como não encontrado até a
  sincronização seguinte.
- Duas specs citadas em linhas vizinhas do mesmo documento ainda podem conflitar quando os dois links mudam. É raro e
  está fora do índice.

## Perguntas em aberto

Nenhuma.

## Referências não lidas

- Documentação do endpoint de árvores do GitHub (https://docs.github.com/en/rest/git/trees): o acesso à web foi negado
  nesta etapa. O plano não depende do número do limite.
