# Critérios de Aceite (Checklist)

Legenda do status: ✅ verificado nesta etapa, ❌ falhou, 🔒 não verificável no ambiente (motivo no texto). O meio de
verificação vem entre parênteses.

- [x] **✅ A seção "Mudanças" aparece no detalhe de card que tem branch e está fora de Tarefas** (e2e, componente)
  O detalhe mostra a seção recolhida, com o título "Mudanças" dentro de um `h2`, logo depois do painel da pull
  request (quando existe). Card em Tarefas e card sem branch não renderizam a seção. Um card em Testando com a
  branch `feat/search-cards` mostrou a seção recolhida; o teste do componente cobre os dois casos de ausência.

- [x] **✅ A página do card e o poll não leem o GitHub nem a rota `branch-changes`** (e2e)
  Abrir o card com a seção recolhida não gera nenhuma requisição a `/branch-changes`: o log da API ficou parado
  em 9 chamadas durante 12 s e durante 15 s de espera em outro card. O conteúdo recolhido é desmontado, então o
  poll do card não toca na seção. Limite da medição: no emulador o card em `idle` e em `running` sem execução
  ativa não disparou poll nesse intervalo (a contagem de `GET /cards/{slug}` não andou), então "dois ciclos de
  poll" não foi observado; o que ficou provado é a ausência de chamada ao carregar.

- [x] **✅ Abrir a seção faz uma leitura, e fechar e reabrir não faz outra** (e2e)
  Um clique em "Mudanças" gera uma requisição `GET .../branch-changes`. Fechar e abrir de novo na mesma
  página, dentro do `staleTime` de 60 s, não gera outra: a contagem ficou em 2 antes e depois da reabertura. Se a
  chamada ao GitHub falhar, "Tentar de novo" refaz a chamada (contagem 5 → 6, de novo 502).

- [x] **✅ Com PR aberta, a segunda leitura não chama o GitHub** (rota/unit, e2e)
  O cache guarda a `headSha` da própria PR, não a do último commit do compare. O teste novo de `readCardBranchChanges`
  faz o compare devolver outra sha e confere que a segunda abertura não chama o compare. No emulador, o documento
  `cardBranchChanges/{cardId}` ficou com `headSha` igual à da PR (`aaaa…`, 40 caracteres) e, depois de recarregar a
  página e abrir de novo, o `updatedAt` continuou `2026-12-11T15:35:43.851Z`. A rota respondeu, mas a leitura veio
  do documento guardado.

- [x] **✅ Sem PR, a segunda leitura faz uma requisição condicional com o ETag** (unit; 304 real 🔒)
  Com a branch sem PR e o mesmo nome e base, o ETag guardado vai em `If-None-Match` e uma resposta 304 devolve o
  registro guardado sem regravar. Branch ou base diferentes descartam o ETag. Os testes de `branchChangesRead` e do
  cliente REST cobrem isso. O 304 do GitHub de verdade não é observável no emulador (ver critério do GitHub real).

- [x] **✅ Totais, contagem de arquivos e lista com status e +/- por arquivo** (e2e, unit)
  Com a branch de 4 arquivos: `+44 −27`, `4 arquivos`, e as linhas Novo (`+30 −0`), Alterado (`+12 −6`), Removido
  (`+0 −20`) e Renomeado (`docs/draft-notes.md → docs/notes.md`, `+2 −1`). Os números batem com a soma das
  linhas. O resumo mostra a sha curta da cabeça ("em 6a1ffd7"). Nome de arquivo aparece como texto; um nome com
  `<b>` ou `<img>` não vira HTML (teste do componente e da rota).

- [x] **✅ Cada arquivo abre no GitHub: aba de arquivos da PR com PR, comparação sem PR** (e2e, unit)
  Com PR, o link do arquivo é `https://github.com/<owner>/<repo>/pull/7/files#diff-<64 hex>` e "Ver no GitHub" aponta
  para `/pull/7/files`. Sem PR, é `/compare/main...feat/qa-changes-many#diff-<64 hex>`, com a barra do nome da
  branch preservada. Os links têm `target="_blank"`, `rel="noreferrer noopener"` e `translate="no"`. O alvo da âncora
  em um repositório real fica como 🔒 (ver abaixo).

- [x] **✅ Acima de 300 arquivos o card avisa que a lista está cortada** (e2e, unit)
  Na branch `feat/qa-changes-many` (sem PR) a tela mostrou `+300 −0`, "300 arquivos" e o aviso "A branch mudou mais de
  300 arquivos. A lista e os totais contam só os 300 primeiros; veja tudo no GitHub.", com as 300 linhas
  renderizadas. Com PR, os totais exatos vêm de `getPullRequestDiffStats` (teste `branchChangesRead`: 412 arquivos,
  900 adições, `totalsExact: true`).

- [x] **✅ Estado vazio: branch sem commits além da base** (e2e)
  A branch `feat/qa-changes-empty` mostra "Nenhuma mudança em relação a main." e nenhuma lista. Não há erro nem
  carregamento preso.

- [x] **✅ Estado "branch ainda não está no GitHub"** (e2e, unit)
  A branch `feat/qa-changes-missing` mostra "A branch ainda não está no GitHub. Ela aparece aqui depois do primeiro
  push." O compare 404 vira `status: "missing"` com HTTP 200, sem `error.code`. Esse estado não é guardado, então
  cada abertura chama o GitHub uma vez.

- [x] **✅ Erro do GitHub mostra a mensagem traduzida e permite tentar de novo** (e2e, rota)
  A branch `feat/qa-changes-error` devolveu 502 e a tela mostrou "Não foi possível falar com o GitHub agora. Tente de
  novo em instantes." mais o identificador do erro, e o botão "Tentar de novo". A rota traduz `rate_limited` em 503
  `GITHUB_RATE_LIMITED`, `unavailable` em 502 `GITHUB_UNAVAILABLE`, falta de cliente em 503
  `GITHUB_APP_NOT_CONFIGURED`, e relança erro que não é do GitHub. Nenhum `error.code` novo: o teste
  `apiErrorCodes` passou (2 testes).

- [x] **✅ PR mergeada lê a própria PR, não o compare** (unit)
  Com `state: "merged"` a leitura usa `listPullRequestFiles` e `getPullRequestDiffStats` e não chama o compare, para
  continuar funcionando depois que a branch for apagada. Coberto em `branchChangesRead`; não há PR mergeada no
  cliente falso para a tela.

- [x] **✅ Autorização: `viewer` vê a seção, quem não é do board recebe 404, sem sessão recebe 401** (e2e por API)
  Com token do emulador: o dono recebeu 200; `qa-reader` (membro `viewer`, permissão `read` no repositório) recebeu
  200; `user2@example.com` sem vínculo ao board recebeu 404 `BOARD_NOT_FOUND` e a página do card mostrou "Erro 404 /
  Card não encontrado"; sem token a resposta foi 401. Um slug de outro board dá `CARD_NOT_FOUND` 404 (teste da
  rota, `findBySlug` com o `boardId` do guard). Observação: logo depois de gravar o perfil, o guard ainda devolveu
  404 por cerca de 20 s (cache do perfil), e passou a 200 sem mudança de código.

- [x] **✅ O documento guardado tem só os campos esperados** (e2e, unit)
  `cardBranchChanges/{cardId}` ficou com as chaves `additions, base, boardId, cardId, changedFiles, createdAt,
  deletedAt, deletions, etag, files, head, headSha, source, totalsExact, truncated, updatedAt`: `deletedAt` é `null`,
  não existe `id` no corpo, e `etag` é `null` com PR (o mapper preserva `null`). O teste do mapper confere que
  `toPersistence` descarta `id`, `patch` e chaves desconhecidas. O repositório não grava lista acima de 800 000
  bytes (teste novo, 5000 arquivos: devolve `false` e não cria documento).

- [x] **✅ Segredos e `patch` não saem da API** (unit, e2e)
  O DTO é montado campo a campo; a resposta não traz ETag, token nem `patch` (teste do cliente REST com `patch` na
  resposta do GitHub). O corpo real da rota, lido por `curl`, trouxe só `status`, `base`, `headSha`, totais, `url` e
  `files`.

- [x] **✅ Tema claro e escuro, contraste e foco** (e2e)
  Dark: `text-success` com contraste aproximado de 8,9:1 e `text-destructive` de 6,8:1 sobre o fundo (cálculo a
  partir das cores computadas). Light: 5,7:1 e 6,0:1. O gatilho recebe foco por teclado com outline de 2 px azul
  (`:focus-visible` verdadeiro). O gatilho mede 823 × 24 px.

- [x] **✅ Responsivo: caminho longo quebra linha sem rolagem horizontal** (e2e)
  Em 390 px de largura (viewport efetivo 375 px) a página não ganhou rolagem horizontal
  (`scrollWidth` = `clientWidth` = 375) e a seção também não. O nome do arquivo renomeado quebra no meio da palavra
  ("d / ocs/notes.md"), legível mas feio (ver relatório).

- [x] **✅ Textos pela tradução, sem string solta** (unit, e2e)
  Todos os textos vistos (título, vazio, ausente, erro, aviso de corte, rótulos de status, "Ver no GitHub") vêm de
  `cardDetail.changes`. Só os sinais `+` e `−` ficam no componente, dentro de um `span` com `aria-label` traduzido.

- [ ] **🔒 Compare com o GitHub real: 304 com ETag entre instalações, branch com barra, âncora `#diff-`, corte em 300**
  O cliente falso do emulador não reproduz o ETag que muda com o token da instalação (que renova a cada hora), o
  compare por nome de branch com `/` na API do GitHub, o alvo da âncora `#diff-<sha256 do caminho novo>` abrindo o
  arquivo certo nem o corte real em 300 arquivos. Precisa de um GitHub App instalado num repositório de teste.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre com GitHub no popup do emulador (screen name
`qa-maintainer` ou outro). Importe `agent-board-demo/sample-app`, sincronize o backlog e, para cada cenário, deixe um
card em Testando com a branch indicada (pelo Firestore do emulador, já que o card só ganha branch ao rodar uma
etapa).

1. Abra o detalhe de um card em Testando. Esperado: seção "Mudanças" recolhida; aba de rede sem `branch-changes`.
2. Clique em "Mudanças". Esperado: uma requisição `GET .../branch-changes`; totais `+A −D`, "N arquivos · em
   <sha curta>" e a lista.
3. Feche e abra de novo em menos de 1 min. Esperado: nenhuma requisição nova.
4. Branch `feat/qa-changes-empty`. Esperado: "Nenhuma mudança em relação a main."
5. Branch `feat/qa-changes-missing`. Esperado: "A branch ainda não está no GitHub…".
6. Branch `feat/qa-changes-many`. Esperado: `+300 −0`, 300 linhas e o aviso de lista cortada.
7. Branch `feat/qa-changes-error`. Esperado: mensagem de `GITHUB_UNAVAILABLE` e "Tentar de novo"; clique refaz a
   chamada.
8. Dê ao card uma PR aberta (campo `pullRequest` com `headSha`) e abra a seção, depois recarregue e abra de novo.
   Esperado: links `/pull/<n>/files#diff-…`; o `updatedAt` do documento `cardBranchChanges/<cardId>` não muda.
9. Entre com outra conta que não é membro e abra o card. Esperado: "Card não encontrado" (404).
10. Repita 2 e 6 em tema escuro e em 390 px de largura. Esperado: sem rolagem horizontal, contraste legível, foco
    visível no gatilho com Tab.
