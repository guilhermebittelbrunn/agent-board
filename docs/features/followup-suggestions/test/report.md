# Relatório de teste: sugestões de acompanhamento

Etapa feita em modo board, dentro de um ciclo, sem perguntas. Branch `feat/followup-suggestions` (criada pelo
board; não criei nem renomeei branch e não commitei). Resultado: testes automatizados todos verdes, validação
no navegador feita nos dois temas e em 390 px. Dois achados de severidade média, nenhum bloqueante.

## Cobertura

JDK 21 estava instalado como keg-only (`/opt/homebrew/opt/openjdk@21`); exportei `JAVA_HOME` e `PATH` antes
de rodar o emulador, então o teste de emulador rodou.

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 232 arquivos, 2.071 testes passando (inclui o teste novo) |
| `pnpm --filter api test` | 203 arquivos, 2.738 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 43 arquivos, 918 testes passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando (os dois `CARD_SUGGESTION_*` têm copy) |
| `pnpm --filter app typecheck`, `api`, `@repo/sdk`, `@repo/kanban-contract` | sem erro |
| `pnpm check` | 1.692 arquivos, sem achados |
| `pnpm stack:run pnpm --filter api test:emulator` | 23 arquivos, 218 testes passando |
| `pnpm stack:run pnpm test` (root, sem `--force`) | 14 de 14 tarefas, 0 em cache. app 2.071, api 2.738, emulador 218, runner 437 |

O `pnpm --filter api test:emulator` direto falhou na primeira tentativa: havia um emulador de outro processo
nas portas fixas, com só um dos dois serviços respondendo ("must be either both running or both stopped"). Não
mexi nele; repeti pela pilha própria (`stack:run`), que usa portas livres.

Testes criados nesta etapa: `apps/app/__tests__/requestPanel.test.tsx` (2 testes).

## Decisões de custo de teste

- **Criado, faixa barata:** `requestPanel.test.tsx`. O link de origem mudou de posição na revisão (passou para
  baixo do título) e nenhum teste cobria isso. Verifica que o link vem depois do título e antes do texto, e que
  não aparece sem `followup`.
- **Faixa cara, nenhum teste novo.** `cardSuggestions.emulator.test.ts` já existe e prova o que o mock não
  prova: duas reservas concorrentes com um vencedor, o `Timestamp` voltando como ISO e o mapa de estados
  mantendo as outras chaves. Rodou e passou.
- **Rotas `suggestions/draft` e `suggestions/dismiss`:** `cardSuggestionsRoutes.test.ts` já cobre caminho feliz,
  409 duplo, dispensada, devolução da reserva, `run: null`, 404 de card, de evento de outro card e de índice,
  sem executor, 400 e 403 do viewer. Não acrescentei cenário.
- **Contrato, mapper, lib, hook e componente:** `agentContract.test.ts` (seis sugestões, `create_card`
  ausente), `cardEvent.test.ts`, `flowMetrics.test.ts`, `kitSync.test.ts`, `cardEventMapper.test.ts`,
  `cardMapper.test.ts`, `suggestionDraft.test.ts`, `useCardEventCrud.test.tsx`, `cardEventItem*.test.tsx`,
  `specDraftDetail.test.tsx` já cobriam o resto.

## Verificar no `/test`

| Item do review/handoff | Veredito | Medição |
|---|---|---|
| Transação real no Firestore (duas reservas, `Timestamp` ISO) | **Confirmado** | `cardSuggestions.emulator.test.ts` passou nas 3 cenas contra o emulador (JDK 21) |
| Duplo clique real em "Criar rascunho" | **Confirmado** | `dblclick` gerou 1 `POST .../suggestions/draft` e 1 card; o segundo clique não chega ao servidor (botão em `loading`) |
| Duas chamadas simultâneas ao servidor | **Confirmado** | `Promise.all` de dois `POST` com o mesmo alvo: um `201`, um `409 CARD_SUGGESTION_ALREADY_DECIDED`; um card novo só |
| Roteiro ponta a ponta: relatório, criar, dispensar | **Confirmado, com ressalva** | Relatório gravado direto no Firestore (ver "Estado de dev alterado"); criar, dispensar, estados e linha do tempo conferidos na tela |
| Viewer sem botões e `403` nas rotas | **Confirmado** | Leitor convidado pela tela de membros: sugestões pendentes sem botão; `draft` e `dismiss` com o token dele responderam `403 BOARD_ROLE_INSUFFICIENT` (guard real, não o mock) |
| `create_card` responde 404 | **Confirmado em teste, não no runtime** | `agentContract.test.ts`, `agentMcp.test.ts` e `agentToolsRoutes.test.ts` passam; não havia token de execução para chamar a rota |
| Âncora `#card-event-<eventId>` rola até o relatório | **Derrubado** | O elemento existe e a URL está certa, mas `ActivityPanel.tsx:38` leva a rolagem ao fim a cada montagem; o relatório ficou 714 px acima da área visível (`getBoundingClientRect().top = -714`, rolagem do painel = 1001 px, o máximo) |
| Foco depois da ação | **Derrubado** | Enter em "Dispensar": `document.activeElement` passou a `BODY` |
| Visual claro, escuro, 390 px | **Confirmado** | Ver "Evidências". Sem rolagem horizontal; título de 123 caracteres e corpo de 1.000 quebram linha |
| `get_card` de uma run real devolvendo `request.followup` | **🔒 Não verificável aqui** | O executor do emulador é falso e não passa pelo `get_card`. Continua só em teste de lib com fixture |

## Evidências do navegador (texto é a prova; imagens em `test/e2e/`, descartadas pelo `.gitignore`)

Pilha própria: `STACK_APP_URL` `http://localhost:62218`, API `62219`, emuladores Auth `62220`, Firestore
`62221`, Storage `62223`. Contas só do emulador. Prints enviados ao board com `agent-board-upload` (7 envios, um
por tela e tema).

- **Relatório com três sugestões, escuro, 1280 px** (`01`): bloco "Tarefas sugeridas" abaixo do texto do
  relatório; cada sugestão com título, corpo e os botões "Criar rascunho" e "Dispensar".
- **Criar rascunho** (`02`): toast "Rascunho criado em Rascunhos."; a linha do tempo ganhou, no grupo "Tarefas",
  "{login} criou um rascunho a partir de uma sugestão" com o título e "Abrir rascunho".
- **Estados** (`03`): "Rascunho criado por {login} em 19 de dez. de 2026, 13:17" com "Abrir rascunho"; a
  dispensada mostra "Dispensada por …". Título com `<b>` e `` ` `` e corpo com `<script>` e link `javascript:`
  saem como texto puro.
- **Rascunho com origem** (`04`, `05`): cabeçalho "Sugerida no card Busca por texto nos cards" com `href`
  `/boards/agent-board-demo--sample-app/cards/search-cards#card-event-qa_followup_report_1`; a aba do pedido traz
  o mesmo link logo abaixo de "Seu pedido". A etapa de spec do executor falso rodou ("/spec cobrir-o-filtro-…
  iniciado na branch feat/cobrir-o-filtro-de-etapa", depois "concluída"): a escrita da spec foi enfileirada.
- **Âncora** (`06`): ver o item derrubado acima. A página abre no fim do painel (últimas ações), não no relatório.
- **Claro, 1280 px** (`07`) e **390 px** (`08`, `09`, `12`); **escuro, 390 px** (`10`, `11`): par de botões
  na mesma linha, texto quebrando; `scrollWidth` 390 igual a `clientWidth` 390.
- **Contraste medido** (cor calculada sobre o fundo do ancestral, via canvas): link de origem 5,62:1 (claro) e
  7,59:1 (escuro); corpo da sugestão 6,0:1 (claro) e 7,08:1 (escuro); "Dispensar" 17,93:1 e 16,02:1.
- **Leitor** (`13`): mesmas sugestões, nenhum botão; `403 BOARD_ROLE_INSUFFICIENT` nas duas rotas.
- **Chamadas diretas à API pela sessão da dona** (token do Firebase lido do IndexedDB do navegador, sem gravar
  em arquivo): concorrentes `201` + `409`; `dismiss` depois de rascunho `409`; `draft` de dispensada `409`;
  índice 4 `404 CARD_SUGGESTION_NOT_FOUND`; índice 5 `400 VALIDATION_FAILED`; evento inexistente `404`;
  `dismiss` repetido `200` e uma única ação `suggestion_dismissed` no Firestore; corpo `{}` `400`.

## Qualidade visual (Impeccable)

Rodei na mesma passada, no modo Operate, sem o `impeccable detect` nem o `sloplint` (não eram necessários para o
que o diff mudou). Leitura contra as heurísticas de `critique` e `audit`:

| Dimensão | Nota (0–4) | Observação |
|---|---|---|
| Acessibilidade | 3 | Contraste acima de 4,5:1 nos dois temas; `aria-describedby` no título; foco visível nos links. Descontei o foco perdido depois da ação |
| Tema claro/escuro | 4 | Tokens do design system, sem cor fixa |
| Responsivo | 4 | 390 px sem estouro; botões e texto quebram |
| Estados | 3 | Pendente, enviando, criada, dispensada e leitor existem; o erro é só toast com recarga (não medi um erro real do servidor na tela) |
| Anti-padrões | 4 | Nenhum |

Achados médios e baixos (não bloqueiam):

- **Médio, âncora que não rola.** Card de origem, escuro e claro. O link aponta para o relatório e a página
  abre no fim da linha do tempo. `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ActivityPanel.tsx:33-39`
  (o `useEffect` sobrescreve a posição do hash).
- **Médio, foco perdido.** Depois de criar ou dispensar, o foco cai em `BODY`.
  `SuggestionList.tsx:73` e `:83` (os botões deixam de existir). Já estava na lista do review.
- **Baixo, origem duplicada.** O rascunho mostra "Sugerida no card …" no cabeçalho e de novo na aba "Pedido".
  É o que o plano pedia (§8.1); só registro a repetição.

## Ambiente do e2e

- `pnpm stack:up` subiu nas portas acima. `pnpm stack:down` terminou com código 0 e imprimiu "pilha derrubada;
  portas 62218 a 62225 liberadas"; conferi com `lsof` que 62218, 62219, 62220, 62221 e 62223 estavam livres.
- `pnpm stack:run pnpm test` e `pnpm stack:run pnpm --filter api test:emulator` reservaram portas próprias e as
  liberaram no fim.
- Nenhum `pkill` e nenhum processo de outro worktree tocado. O emulador que ocupava as portas fixas ficou como
  estava.

## Lacunas

Herdadas do `develop/handoff.md` e do `review/review.md`:

| Lacuna | Veredito |
|---|---|
| `cardSuggestions.emulator.test.ts` não rodou (JDK 17) | **Fechada**: rodou com JDK 21 e passou |
| `FollowupOrigin`/`RequestPanel` sem teste do link de origem | **Fechada**: `requestPanel.test.tsx` cobre posição e ausência; `specDraftDetail.test.tsx` já cobria o cabeçalho |
| `kit/apply.mjs` num repositório com kit 8 | **Fora de escopo**: o aviso de kit desatualizado não foi tocado |
| Falha do `giveBack` dentro do `catch` de `draftFromSuggestion` (erro original escondido, sugestão presa em `drafted`) | **Continua aberta**: sem teste e sem correção; exige regra de expiração da reserva |
| Foco do teclado depois da ação | **Medida, defeito confirmado** (médio); segue aberta como correção |
| Âncora do link de origem | **Medida, defeito confirmado** (médio); segue aberta como correção |
| `get_card` de run real devolvendo `request.followup` | **Continua aberta** (🔒 sem agente real) |
| Chamada real de `complete_stage` com sugestões e de `create_card` com token de execução | **Continua aberta** (🔒 sem token de execução; coberta por teste de rota) |

## Estado de dev alterado

Tudo no emulador, que morreu com `stack:down`; nada em projeto Firebase real, então nada entra em
`docs/PRE-PRODUCTION.md`.

- Contas do emulador: `user@example.com` (seed), `qa-followup-owner@example.com` e
  `qa-followup-viewer@example.com` (GitHub fake). Sem senha nova; o seed usa a senha pública de `docs/SETUP.md`.
- Dois eventos `report` (`qa_followup_report_1` e `_2`) gravados direto no Firestore com `firebase-admin`, porque
  não havia token de execução para chamar `complete_stage`. Isso prova a leitura, a tela e as rotas de decisão,
  mas não o caminho de gravação pelo `complete_stage` (esse está em `agentToolsRoutes.test.ts`).
- Cinco rascunhos criados no board de teste; um arquivo novo no working tree: `apps/app/__tests__/requestPanel.test.tsx`.
