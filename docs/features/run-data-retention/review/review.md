# Revisão: expiração dos prints (`run-data-retention`)

Revisão por leitura do diff `origin/main...feat/run-data-retention` (commits `eae02496` a `fb0513ca`), feita dentro
de um ciclo, sem perguntas. Nenhum arquivo de código foi alterado nesta etapa.

**Veredito:** aprovado, sem correção. Nenhum achado bloqueante.

## Branch

- Nome: `feat/run-data-retention`, criada pelo board (modo board: quem nomeia é o board). Reutilizada, sem
  renomear. Já tem remoto (`origin/feat/run-data-retention`).
- Base: `origin/main`, já mergeada. `git log HEAD..origin/main` vazio em 2026-12-16.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/run-data-retention`). Forma sem
  `project`, aceita porque o diff toca vários apps e pacotes.

## Revisão: contrato, SDK, API, app, i18n e docs

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/ArtifactImageGallery.tsx:65` e `:69`: a miniatura de um print expirado é um
  `button` desabilitado que continua com `aria-label` "Ampliar {label}". O `aria-label` substitui o conteúdo, então
  o leitor de tela anuncia "Ampliar Lista, indisponível" e nunca lê "Print expirado". O padrão já existia para o
  link vencido, mas lá o estado é passageiro; o expirado é permanente. Sugestão para outra rodada: sem URL, tirar o
  `aria-label` (o nome passa a vir do conteúdo) ou compor nome e estado. Não corrigido aqui porque muda a
  consulta `getByRole("button", { name: "Ampliar Lista" })` de `apps/app/__tests__/cardArtifactsImages.test.tsx`
  e o padrão anterior.
- `apps/api/(shared)/repositories/card.repository.ts:273` (`listLeftFlowBefore`): a consulta não tem `limit` e
  relê todo dia os cards já varridos (capa `null`), porque o filtro de capa roda em memória. O custo cresce com o
  histórico de cards concluídos e descartados. É a decisão D7 do plano, registrada com o gatilho de evolução
  (guardar o corte da última rodada). Para o volume de uso próprio fica longe da cota diária.
- `apps/api/(shared)/lib/artifact-retention.ts:73` e `:44`: entre listar o card e apagar os objetos, uma pessoa
  pode reabrir o card. A janela é de segundos num card que saiu do fluxo há mais de 90 dias, e a spec já aceita
  que card reaberto depois de expirado perde os prints antigos. Fechar isso exigiria reler a raia antes de apagar
  o bucket; não compensa agora.
- `apps/api/(shared)/lib/artifact-retention.ts:58`: se `clearCover` falhar depois de os eventos serem marcados, a
  capa aponta para um objeto apagado até a rodada seguinte. A Lista já trata a falha de carregamento
  (`CardCoverThumbnail.tsx`, `onError`), então o efeito é uma miniatura vazia por até um dia.

### ✅ OK

- **Autenticação do cron** (`app/(routes)/cron/artifact-retention/route.ts`): mesmo desenho do `cycle-schedules`.
  Sem `CRON_SECRET` responde `503 CRON_NOT_CONFIGURED` antes de qualquer leitura (falha fechada); o header é
  comparado por `isBearer`, com `timingSafeEqual` (`lib/cron-secret.ts`); a env exige 32 caracteres
  (`env.ts:41`). O `503 STORAGE_NOT_CONFIGURED` só aparece depois da autenticação, então quem não tem o segredo
  não descobre se há bucket. A resposta traz só contagens.
- **Segurança (skill `security-audit`, modo guidance):** sem achado. Os caminhos apagados vêm de ids do Firestore
  (`boardId`, `cardId`, `eventId`) e do `contentType` que o mapper já restringe à lista de tipos; nada que o
  agente ou a pessoa manda entra no caminho. A varredura é por board (`where boardId ==`) e o caminho usa o
  `boardId` do próprio card, então um board não alcança o bucket de outro. O prazo vem do `board.yml` do próprio
  repositório, ou seja, quem o encurta só afeta os prints do próprio board. O log de falha leva `cardId` e o nome
  do erro, sem segredo.
- **Idempotência:** ordem bucket, eventos, capa (`artifact-retention.ts:44`, `:54`, `:58`). `deleteObjects`
  propaga a falha (`storage.ts`, `ignoreNotFound: true` só para objeto já ausente), então nada é marcado se o
  bucket recusar. Os pendentes são filtrados por `expiredAt === null`, e a capa só sai por último, dentro de uma
  transação que confere o `eventId` (`card.repository.ts:291`). Os quatro pontos de parada da tabela da seção
  4.2 do plano batem com o código.
- **Card no fluxo nunca perde print:** a consulta filtra `lane` em `done` ou `discarded`
  (`artifact-retention.ts:17`). Todos os caminhos que levam card a essas raias gravam `movedAt`
  (`run.repository.ts:918`, `card.repository.ts:442/493/545/584`, `card-sync.ts`). Durante a etapa de registro de
  descarte o card está em `stage` (`orchestrator.ts:334`), então upload e varredura não se cruzam.
- **`imageDays: 0` desliga:** `imageRetentionCutoff` devolve `null` e o board é pulado antes de ler card
  (`artifact-retention.ts:119`). Board sem o bloco cai no padrão 90 por `imageRetentionDays` e pelo `prefault` do
  schema; o mapper do board reparseia a config gravada (`board.mapper.ts:130`).
- **Capa:** `clearCover` só grava `coverImage: null` quando a capa ainda aponta para o `eventId` lido, e chama
  `bumpBoardInTransaction` para o board aberto receber o card sem capa.
- **Assinatura de URL:** `withArtifactPreviews` não assina print com `expiredAt` (`card-artifact-image.ts:77`).
  `presentCard` não precisa mudar: a capa some do documento.
- **Índice:** `listLeftFlowBefore` usa `boardId ==`, `lane ==`, `movedAt <=` e `orderBy movedAt desc`, que é o
  índice composto `card (boardId ASC, lane ASC, movedAt DESC)` já presente em `firestore.indexes.json`. Nenhum
  índice novo. `listByCard` usa `cardId` e `deletedAt` por igualdade, que o Firestore atende sem composto.
- **Limite da rodada:** 50 cards (`ARTIFACT_RETENTION_CARDS_PER_RUN`), contando falhas, e `markImagesExpired`
  escreve em lotes de 400.
- **Contrato e SDK:** `retention.imageDays` inteiro de 0 a 3650 com `prefault`, como `secretScan`.
  `CardImageArtifactDTO.expiredAt: string | null`; os únicos consumidores são o mapper, `withArtifactPreviews`,
  `latestArtifacts.ts`, a galeria e o item da linha do tempo. O runner não lê o DTO de print e o typecheck dele
  passa. Evento antigo sem o campo lê como `null` (`card-event.mapper.ts:287`).
- **i18n:** a única string nova é `cardDetail.artifacts.images.expired` ("Print expirado"), usada na galeria e no
  chip. Nenhum texto solto em JSX. Nenhum `error.code` novo.
- **UI (`web-design-guidelines`, por leitura):** o chip expirado vira `span`, sem link; a miniatura fica
  desabilitada e sem `Image`. Ressalva de acessibilidade na seção 🟢. **`review-animations`:** o diff não
  adiciona motion (só reaproveita `transition-colors`/`transition-opacity` que já existiam).
- **Comentários:** nenhum cita artefato do fluxo; os que existem explicam o porquê (idempotência, falha que não
  pode ser silenciosa).
- **Corte da spec:** os quatro itens do corte de MVP de `specs/features/run-data-retention.md` estão no código.
  Os itens fora do corte (log de sessão, eventos da linha do tempo, anexos do pedido) não foram tocados.
- **Docs:** `CONTRACT.md`, `IMPORT.md`, `kit/.kanban/board.yml` e `PRE-PRODUCTION.md` descrevem o que o código
  faz (rota, códigos 503/401, padrão 90, `0` desliga, teto de 50 por rodada).

### 👁 Verificar no `/test`

1. **Teste de emulador nunca rodou.** `apps/api/__tests__/artifactRetention.emulator.test.ts` foi escrito e não
   executado: a máquina do develop e a desta revisão têm JDK 17 (`openjdk 17.0.13`), e o emulador exige 21.
   Repro: `pnpm stack:run pnpm --filter api test:emulator`. Ele é a única prova da consulta real (`movedAt <=` com
   `orderBy desc`), do caminho pontuado `artifact.expiredAt` voltando como ISO pelo mapper, da transação de
   `clearCover` com `eventId` trocado e da exclusão no bucket emulado. É a afirmação de maior risco.
2. **Roteiro da seção 9 do plano com `curl`** na pilha própria: um card em Concluído com `movedAt` antigo e dois
   prints responde `{"cards":1,"images":2}`; a segunda chamada responde `cards: 0`; um card em `stage` com print
   antigo continua com capa e `previewUrl`; um board com `retention.imageDays: 0` não entra em `boards`; um card
   em Descartados também é varrido.
3. **Autenticação na rota servida:** sem header, `401 CRON_UNAUTHORIZED`; com `Bearer` errado de mesmo tamanho,
   `401`; sem `CRON_SECRET` no env, `503 CRON_NOT_CONFIGURED`. Os unitários cobrem isso com o handler mockado;
   falta medir com o app de pé.
4. **"Print expirado" na tela:** miniatura e chip, em tema claro, escuro e 390 px. O handoff diz que nenhuma
   medição visual foi feita. Conferir também que a Lista mostra o card sem capa depois da varredura (o
   `bumpBoardInTransaction` do `clearCover` deve fazer o board aberto atualizar no próximo polling).
5. **Leitor de tela na miniatura expirada:** registrar o nome acessível anunciado (achado 🟢 acima).
6. **Cron da Vercel e bucket real:** sem infra para observar aqui; fica como não verificado se o `/test` também não
   tiver.

## Correções aplicadas

Nenhuma. Os achados são sugestões, e cada uma muda comportamento ou teste existente.

## Raio de impacto

- `@repo/kanban-contract` (`boardConfig.ts`, `artifactImage.ts`): campo novo com default. API, app e runner
  tipam a config pelo schema; typecheck dos três passa.
- `@repo/sdk` (`CardImageArtifactDTO.expiredAt`, obrigatório): consumidores listados acima, todos atualizados,
  incluindo as fixtures do app.
- `apps/api/vercel.json`: um cron novo, diário às 04:00 UTC.

## Lacunas de teste

| Lacuna | Origem | Veredito |
|---|---|---|
| `listLeftFlowBefore`, `clearCover` e `markImagesExpired` sem teste fora do emulador | handoff | continua aberta; coberta só pelo teste de emulador, que ainda não rodou (item 1 acima). Teste unitário com mock do Firestore não provaria a consulta, então a cobertura certa é mesmo a do emulador |
| Teto de 50 por rodada coberto só numa raia | handoff | continua aberta; sugerido um caso com o teto batendo em `done` e a raia `discarded` sem nenhum card processado |
| Lotes de 400 em `markImagesExpired` sem caso com mais de 400 ids | revisão | aberta, baixa prioridade: o teto por etapa é 12 prints, então um card raramente passa de 400 |

## Decisões tomadas sem você

| Decisão | Regra | Produto? |
|---|---|---|
| Não alterar o `aria-label` da miniatura expirada nesta etapa; fica como sugestão | least_impact (muda padrão anterior e teste) | não |
| Aceitar a consulta sem `limit` que relê cards já varridos | spec/plano (D7) | não |
| Aceitar a janela de corrida entre reabrir o card e apagar os prints | spec (risco aceito na seção "Riscos") + least_impact | não |
| Manter `feat/run-data-retention` sem renomear | policy (modo board: o board nomeia a branch) | não |

## Gates estáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | 1553 arquivos, nenhum ajuste |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passam |

As suítes Vitest não foram rodadas aqui (são do `/test`); os números do handoff continuam valendo, porque esta
etapa não mudou código.

## Pendências de infra

Já registradas em `docs/PRE-PRODUCTION.md`, seção "Expiração dos prints": `CRON_SECRET` no projeto da API na
Vercel, o deploy ler o cron novo do `vercel.json` e o Cloud Storage configurado. Índice novo: nenhum.

## Plano de commits

1. `docs(features): run-data-retention review`
   - `docs/features/run-data-retention/review/review.md`
   - `docs/features/run-data-retention/STATE.md`

Commits realizados: um só, `docs(features): run-data-retention review`, com este arquivo e o `STATE.md`.
A revisão não mudou código. O commit foi enviado para `origin/feat/run-data-retention` no fim da etapa,
como o modo board determina.
