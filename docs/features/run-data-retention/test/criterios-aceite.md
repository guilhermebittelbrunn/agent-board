# Critérios de Aceite (Checklist)

Legenda: ✅ verificado · ❌ falhou · 🔒 não verificado (com o motivo). Meio de cada verificação entre colchetes.

- [x] ✅ **Card concluído e antigo perde os prints** [e2e + curl]
  Um card em Concluído com `movedAt` anterior ao prazo do board tem os objetos do bucket apagados, cada
  evento de print marcado com `artifact.expiredAt` e a capa (`coverImage`) removida. A resposta do cron traz só
  contagens (`boards`, `cards`, `images`, `failed`). Medido: um board, dois cards fora do fluxo, quatro prints,
  `{"boards":1,"cards":2,"images":4,"failed":0}`. O bucket ficou só com os dois objetos do card no fluxo.

- [x] ✅ **Card descartado e antigo recebe o mesmo tratamento** [e2e + curl]
  A raia Descartados entra na varredura junto com Concluído. Os dois prints do card descartado foram apagados,
  marcados como expirados e a capa saiu na mesma rodada do card concluído.

- [x] ✅ **Card ainda no fluxo nunca perde print, qualquer que seja a idade** [e2e + curl + unit]
  Um card em `stage` com `movedAt` de junho (mais de 90 dias) manteve os dois objetos no bucket, os dois eventos
  sem `expiredAt` e a capa. A consulta só olha as raias `done` e `discarded`; o teste de emulador confirma que
  card em `stage` não volta da consulta.

- [x] ✅ **A rotina é idempotente** [e2e + curl + unit]
  Uma segunda chamada logo depois devolve `cards: 0, images: 0, failed: 0` e status 200, porque os cards
  varridos já estão sem capa. Se uma rodada parar no meio, a seguinte termina o que faltou: o unitário cobre
  falha ao apagar (nada marcado, capa intacta), falha ao marcar (capa intacta) e segunda rodada só tirando a capa.

- [x] ✅ **Prazo `0` desliga a rotina do board; board sem o bloco usa 90 dias** [unit]
  Com `retention.imageDays: 0` o board não conta em `boards` e nenhum card dele é lido. Sem o bloco `retention`,
  o corte é `agora - 90 dias`. Valores `-1`, `1.5` e `3651` são recusados pelo schema. Coberto por
  `boardConfig.test.ts`, `artifactImage.test.ts` e `artifactRetention.test.ts`. Não medido com `board.yml` real
  no emulador (a pilha de QA só tem o padrão de 90 dias).

- [x] ✅ **Autenticação do cron** [curl na rota servida + unit]
  Sem header responde `401 CRON_UNAUTHORIZED`; `Bearer` errado de mesmo tamanho do segredo responde `401
  CRON_UNAUTHORIZED`; segredo certo responde 200. Sem `CRON_SECRET` no ambiente, `503 CRON_NOT_CONFIGURED`,
  antes de qualquer leitura (medido com a pilha padrão, que sobe com o segredo vazio). Sem bucket, `503
  STORAGE_NOT_CONFIGURED` só depois da autenticação (unit).

- [x] ✅ **Print expirado aparece como "Print expirado" na galeria do detalhe** [e2e]
  Em Artefatos, cada miniatura expirada vira um quadro com o texto "Print expirado", sem `<img>` e com o botão
  desabilitado. Medido em tema escuro e claro, desktop e 390 px, sem rolagem horizontal (`scrollWidth` 390).

- [x] ✅ **Chip da linha do tempo de um print expirado não é link** [e2e]
  Na coluna Atividade, "Lista" e "Detalhe" aparecem como chip com o rótulo e "Print expirado", sem `href`.
  Um print vivo continua sendo link (`Ampliar Lista`).

- [x] ✅ **"Print expirado" é distinto de "link vencido"** [e2e + componente]
  Print apagado mostra "Print expirado" e não volta. Print cujo link não carrega mostra "O link do print
  expirou. Recarregue a página." Os dois estados apareceram lado a lado na pilha de QA (o segundo, no card ainda
  no fluxo, por causa do CSP descrito no relatório).

- [x] ✅ **Contraste do texto "Print expirado"** [e2e, medido]
  Chip (12 px): 6,46:1 no escuro e 5,36:1 no claro. Quadro da galeria (14 px): 7,08:1 no escuro e 6,00:1 no
  claro. Todos acima de 4,5:1.

- [x] ✅ **Leitura de tela da miniatura expirada** [e2e, árvore de acessibilidade]
  O nome acessível do botão desabilitado é "Ampliar Lista", sem o estado. O leitor não anuncia "Print
  expirado". Registrado como achado médio (não bloqueia): `ArtifactImageGallery.tsx:65`.

- [x] ✅ **Dados de outro board nunca são tocados** [unit + emulador]
  A varredura é por `boardId` e o caminho apagado usa o `boardId` do próprio card. O teste de emulador confirma
  que um card concluído de outro board e um objeto de outro card ficam intactos.

- [x] ✅ **Teto de 50 cards por rodada, atravessando raias e boards** [unit]
  Ao bater 50 (somando falhas), nenhum card de raia ou board seguinte é processado. Caso novo
  `processes no card in later lanes and boards once the limit is reached in the first lane`.

- [x] ✅ **Falha de um card não para os outros; erro de cota sobe** [unit]
  Falha ao apagar um card incrementa `failed` e a rodada segue; erro de cota do Firestore interrompe e sai como
  `503 FIRESTORE_QUOTA_EXCEEDED`. Nenhum `error.code` novo: `apiErrorCodes` passa (2 testes).

- [x] ✅ **Consulta real e transações no Firestore/Storage emulados** [emulador]
  `listLeftFlowBefore` (`movedAt <=` com `orderBy desc`), a gravação do caminho pontuado `artifact.expiredAt`
  voltando como ISO pelo mapper, `clearCover` que só limpa se o `eventId` ainda bate e a exclusão no bucket:
  4 testes passam.

- [ ] 🔒 **Miniatura de print vivo e capa na Lista renderizando imagem** [não verificado]
  O CSP do app só libera imagens de `http://127.0.0.1:9199`, e a pilha de QA sobe o Storage numa porta
  aleatória (59662). O navegador bloqueia a imagem, cai no estado "link vencido" e a capa não aparece. Estado
  de dados confirmado (capa e eventos intactos), imagem não vista. Não é regressão desta feature.

- [ ] 🔒 **Cron disparado pela Vercel e exclusão em bucket real** [não verificável aqui]
  Exige o deploy lendo `apps/api/vercel.json`, `CRON_SECRET` no projeto da API e o Cloud Storage configurado
  (pendências em `docs/PRE-PRODUCTION.md`). O `curl` local cobre a lógica.

## Roteiro manual

Pré-requisito: `pnpm stack:up` (devolve as URLs), com a API subida com um `CRON_SECRET` de 32 caracteres ou mais.

1. Entre com GitHub pelo popup do emulador (`qa-run-data-retention@example.com`), importe `agent-board-demo/sample-app`
   em `/pt-br/boards/new` e use "Sincronizar backlog".
2. No emulador, para os cards `search-cards`, `dark-theme` e `keyboard-shortcuts`: crie dois eventos `cardEvent`
   de print em cada um (`artifact: { kind: "image", contentType: "image/png", label }`), suba um PNG por evento em
   `boards/<board>/cards/<cardId>/artifacts/<eventId>.png`, ponha `coverImage` no card e `movedAt` em junho.
   Deixe `search-cards` em `done`, `dark-theme` em `discarded` e `keyboard-shortcuts` em `stage`.
3. Sem header: `curl <API>/cron/artifact-retention` responde 401 `CRON_UNAUTHORIZED`. Com
   `Authorization: Bearer <CRON_SECRET>`, responde 200 com `cards: 2, images: 4`.
4. Repita o `curl` com o segredo: `cards: 0, images: 0`.
5. Abra `/pt-br/boards/<board>/cards/search-cards`, aba Artefatos: dois quadros "Print expirado", botão
   desabilitado. Na Atividade, chips sem link. Repita com `dark-theme`.
6. Abra `keyboard-shortcuts`: eventos e capa continuam no Firestore e os objetos no bucket.
7. Alterne tema claro/escuro (no mobile, pelo menu) e redimensione para 390 px: sem rolagem horizontal.
