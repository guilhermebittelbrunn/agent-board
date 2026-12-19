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

## Rodada 2 (rework)

Reteste dos dois achados médios da primeira rodada, depois dos commits `9f28ddbd`, `907e23c9`, `657431b4` e
`c23c8a8e`. Mesma branch, sem commit nem branch nova. Resultado: o foco depois da ação está corrigido; a
âncora do link de origem só está corrigida na recarga direta da URL. Pelo clique no link, no servidor de
desenvolvimento, o painel ainda termina no fim da lista.

### Veredito dos achados

| Achado | Veredito | Medição |
|---|---|---|
| Foco perdido depois de criar ou dispensar | **Corrigido** | Enter em "Dispensar" e em "Criar rascunho": `document.activeElement` é o status da sugestão (`tabindex="-1"`), dentro do painel e da janela. `:focus-visible` verdadeiro, contorno sólido de 2 px. Claro e escuro, 1280 e 390 px. Com mouse o foco também vai ao status e o anel não aparece (`:focus-visible` falso, `outline: none`). Na criação o foco chegou depois de cerca de 4 s, quando o estado voltou do servidor |
| Âncora `#card-event-<id>` não rola | **Corrigido na recarga, derrubado no clique (desenvolvimento)** | Recarga direta com hash: rolagem do painel 0, relatório a 48 px do topo do painel, visível; igual em claro, escuro, 1280 e 390 px (no celular a janela rolou 1.040 px até o painel). Clique em "Sugerida no card" no rascunho: `pushState` com o hash, `scrollIntoView` chamado e, 3 ms depois, `scrollTop = 5209` no mesmo painel, com os mesmos 18 eventos. Rolagem final 4.779 de 4.779, relatório a 4.492 px acima da área visível |

**Causa do clique que falha.** O `Link` leva a uma página de card cujo painel monta já com os eventos em
cache. No servidor de desenvolvimento o React StrictMode roda o efeito duas vezes seguidas. A primeira usa o
hash e zera `pendingHashRef` (`ActivityPanel.tsx:49`); a segunda vê `""` e cai em `element.scrollTop =
element.scrollHeight` (`ActivityPanel.tsx:54`). Reproduzi isso fora do navegador com um teste descartável:
sem `StrictMode`, `scrollIntoView` 1 vez e `scrollTop` 0; com `StrictMode`, `scrollIntoView` 1 vez e
`scrollTop` 900 (o fim). Na recarga o painel monta em `loading`, o hash fica guardado e só é usado quando a
lista chega, por isso funciona.

Em build de produção o efeito roda uma vez e o caminho deveria funcionar, mas **não medi**: um `next build`
sobrescreveria o `.next` do servidor de desenvolvimento da pilha. Fica 🔒 para produção. Correção sugerida,
pequena: tornar o efeito idempotente, por exemplo guardar a chave (`scrollKey`) em que o hash foi aplicado e
repetir o `scrollIntoView` enquanto a chave for a mesma, voltando ao fim só quando a chave mudar.

### Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 233 arquivos, 2.081 testes passando (eram 2.071) |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm exec biome check` nos dois arquivos de teste | sem achados |
| `pnpm stack:run pnpm test` (root, sem `--force`, JDK 21 via `JAVA_HOME`) | 14 de 14 tarefas, 0 em cache; emulador 23 arquivos, 218 testes |

Testes novos, faixa barata (Vitest + testing-library, sem processo externo):

- `apps/app/__tests__/activityPanel.test.tsx` (+5, o arquivo já existia): rola até o evento do hash em vez do
  fim; ignora hash que aponta para fora do painel; espera o `loading` terminar antes de rolar até o hash; não
  sequestra a atualização seguinte depois de usar o hash; ignora hash definido depois da montagem.
- `apps/app/__tests__/suggestionListFocus.test.tsx` (novo, 5 testes): foco no status de "Rascunho criado" no
  quadro seguinte ao estado chegar; foco no status da sugestão dispensada certa (índice 1); sem foco quando a
  decisão não saiu desta lista; foco uma vez só por decisão; `cancelAnimationFrame` no desmonte.

Os testes novos usam montagem sem `StrictMode`, então não pegam o defeito do clique em desenvolvimento. Um
teste com `StrictMode` falharia hoje; não o deixei no repositório para não quebrar a suíte. Entra junto com a
correção.

Faixa cara: nenhuma. Nada do que mudou depende de Firestore, regra de segurança ou sessão; o que a pessoa vê
(rolagem e foco) é medido no navegador acima.

### Verificar no `/test` da segunda passada do review

| Item | Veredito |
|---|---|
| 1. Deep link pelo rascunho, em 1280 e 390 px, e recarga | **Recarga confirmada; clique derrubado em desenvolvimento** (ver tabela) |
| 2. Foco depois de "Criar rascunho" e "Dispensar" pelo teclado, anel visível, mouse sem anel | **Confirmado** |
| 3. Link "respondida" na mesma página seguido de evento novo | **Coberto só por teste** (`não sequestra a atualização seguinte…`); o card de teste não tinha pergunta respondida |
| 4. Erro de rede numa decisão, botões voltam e foco não pula | **🔒 Não medido**: não derrubei a API durante a rodada |

### Evidências do navegador

Pilha própria: `STACK_APP_URL` `http://localhost:65266`, API `65267`, Auth `65268`, Firestore `65269`, Storage
`65271`. Conta só do emulador (`qa-followup-owner@example.com`, login GitHub falso). Board `sample-app`
importado pela tela e sincronizado; um relatório com três sugestões e 14 relatórios posteriores gravados
direto no Firestore (o relatório ficava 4.178 px acima do fim, o que faz a rolagem ao fim ser inconfundível),
mais três relatórios com sugestões novas para repetir o foco em claro, escuro e 390 px. Prints em `test/e2e/`
(`21` a `33`), descartados pelo `.gitignore`; sete foram enviados ao board com `agent-board-upload`, em claro e
escuro, nas telas de foco e de âncora, incluindo o print do clique que falha.

Observação de ambiente: o popup do GitHub falso não fecha com o clique do `agent-browser` em "Sign in with
Github.com"; disparar `#sign-in.click()` por `eval` na aba do popup funcionou.

### Qualidade visual (Impeccable)

Só o delta: status focável. Anel de foco de 2 px visível nos dois temas e em 390 px, sem estouro horizontal
(`scrollWidth` 390 igual a `clientWidth`). Acessibilidade sobe de 3 para 4 (o foco perdido era o desconto da
primeira rodada). Nenhum achado novo, médio ou baixo.

### Ambiente do e2e

`pnpm stack:down` saiu com 0 e imprimiu "pilha derrubada; portas 65266, 65267, 65268, 65269, 65270, 65271,
65272, 65273 liberadas"; conferi com `lsof` que 65266, 65267, 65268, 65269 e 65271 estavam livres. O
`pnpm stack:run pnpm test` usou portas próprias e as liberou no fim. Sem `pkill`.

### Lacunas herdadas da segunda passada do review

| Lacuna | Veredito |
|---|---|
| Teste do hash em `ActivityPanel` | **Fechada** (+5 testes), com a ressalva do `StrictMode` acima |
| Teste do foco em `SuggestionList` | **Fechada** (5 testes) |
| `decidedKeyRef` preso quando a mutação falha sem mudar o estado | **Continua aberta** (🟢 registrado no review; sem teste, não medi erro de rede) |
| `giveBack` no `catch` de `draftFromSuggestion` | **Continua aberta**; exige regra de expiração da reserva, fora desta rodada |
| `get_card` de run real com `request.followup` | **Continua aberta** (🔒, sem agente real) |
| `complete_stage` real com sugestões e `create_card` com token de execução | **Continua aberta** (🔒, sem token de execução; coberto por teste de rota) |

### Estado de dev alterado

Tudo no emulador, que morreu com o `stack:down`. Nada em projeto Firebase real, então nada vai para
`docs/PRE-PRODUCTION.md`. Arquivos no working tree: `apps/app/__tests__/suggestionListFocus.test.tsx` (novo) e
`apps/app/__tests__/activityPanel.test.tsx` (alterado).

## Rodada 3 (rework da âncora)

Reteste depois dos commits `58d568cd` (o alvo do hash sobrevive à repetição do efeito) e `c01c19ff` (o vínculo com o
alvo some quando a lista de atividade muda). Mesma branch, sem commit nem branch nova. Resultado: a âncora do link
de origem agora leva ao relatório no clique, em desenvolvimento, nos dois temas e nas duas larguras. Testes todos
verdes. Resta uma medição que não coube: o build de produção.

### Verificar no `/test` da terceira passada do review

| Item | Veredito | Medição |
|---|---|---|
| 1. Clique em "Sugerida no card" no rascunho, em desenvolvimento, com o relatório 14 eventos acima do fim; repetir em 390 px | **Confirmado** | 1280 px: `scrollTop` 41 de 4.731, relatório a 7 px do topo do painel, claro e escuro. 390 px: `scrollTop` 128 de 4.906, relatório dentro da janela (`scrollY` 975), claro e escuro; `scrollWidth` 390 igual a `clientWidth` 390. Na rodada 2 o mesmo clique terminava no fim (4.779 de 4.779) |
| 2. O mesmo clique em build de produção | **🔒 Não verificável aqui** | `apps/app` não tem `distDir` próprio; `next build` sobrescreveria o `.next` do servidor de desenvolvimento da pilha e não há segunda pilha que o isole. Em produção o efeito roda uma vez; o teste `scrolls to the event of the hash instead of the end of the list` (sem StrictMode) cobre esse caminho |
| 3. Hash, comentar e apagar o comentário | **Confirmado** | Com o hash na URL: painel em 128 de 4.731; depois de comentar, 4.827 de 4.827; depois de apagar, 4.731 de 4.731. O painel não volta ao relatório. O teste novo `goes back to the end when the event count returns to a value already seen` falha se a linha `appliedHashRef.current = null` for removida (testei trocando-a por comentário) |
| 4. Recarga direta com hash | **Confirmado** | Depois do `reload`, `scrollTop` 41 de 4.731, relatório a 7 px do topo do painel |

### Os outros itens abertos da rodada 2

| Item | Veredito | Medição |
|---|---|---|
| Foco depois de criar e dispensar pelo teclado (regressão) | **Confirmado** | Enter em "Criar rascunho" (escuro, 1280 px) e em "Dispensar" (escuro, 1280 px): `activeElement` é o status "Rascunho criado por …" / "Dispensada por …", dentro do painel, `:focus-visible` verdadeiro. Criar em 390 px claro: foco no status, visível na janela, contorno de 2 px |
| Link "Respondida" seguido de evento novo | **Confirmado, com ressalva** | Respondi as duas perguntas do card `keyboard-shortcuts`; o link "Respondida" (`#card-event-<id>`) apareceu e, ao clicá-lo e comentar, o painel foi a 2.257 de 2.257 (fim). O evento respondido era o último da lista, então a medição não distingue "sem hijack" de "o alvo estava no fim"; quem prova o caso é o teste `does not hijack later updates once the hash was used` |
| Erro de rede numa decisão (botões voltam, foco não pula) | **🔒 Continua não verificado** | Não derrubei a API durante a passada |

### Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 233 arquivos, 2.085 testes passando (eram 2.081) |
| `pnpm --filter api test` | 203 arquivos, 2.738 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 43 arquivos, 918 testes passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1.693 arquivos, sem achados |
| `pnpm stack:run pnpm test` (root, sem `--force`, JDK 21 por `JAVA_HOME`) | 14 de 14 tarefas, 0 em cache; app 2.085, api 2.738, emulador 23 arquivos e 218 testes, kanban-contract 918 |

Testes novos, faixa barata, em `apps/app/__tests__/activityPanel.test.tsx` (+4, de 9 para 13):

- `scrolls to a hash target nested deeper inside the panel`: hash apontando para um elemento dentro de `div > ul > li`,
  não filho direto; rola até ele e deixa o `scrollTop` em 0.
- `goes back to the end when the event count returns to a value already seen`: chave 1 → 2 → 1 com hash; uma só
  chamada de `scrollIntoView` e `scrollTop` no fim.
- `goes to the end on the next change after StrictMode repeated the hash scroll`: com `StrictMode`, duas chamadas de
  `scrollIntoView` na montagem e, na mudança de chave seguinte, o fim da lista.
- O caso do hash definido depois da montagem e os dois de `StrictMode`/mudança de chave já existiam da rodada 2.

Faixa cara: nenhuma. Nada do delta depende de Firestore, regra de segurança ou sessão.

### Evidências do navegador

Pilha própria: `STACK_APP_URL` `http://localhost:51174`, API `51175`, Auth `51176`, Firestore `51177`, Storage
`51179` (a saída do `stack:down` lista 51174 a 51181). Conta só do emulador (`qa-followup-owner@example.com`, login
GitHub falso; sem senha). Board `sample-app` importado pela tela. Dados gravados direto no Firestore com
`firebase-admin`: um relatório com três sugestões (`qa3_report_1`) e 14 relatórios depois dele, no card `search-cards`; no
`keyboard-shortcuts`, a linha do tempo de fixture do repositório (`seed:timeline`). Prints em `test/e2e/` (`41` a `48`,
descartados pelo `.gitignore`); seis foram enviados ao board com `agent-board-upload`: âncora em claro e escuro, 1280
e 390 px (`42` a `45`), foco ao dispensar (`46`), foco ao criar em 390 px (`47`) e o link "Respondida" (`48`).

Observação: em 390 px a janela rola 975 px até o painel e o painel rola 128 px; o relatório fica visível, mas não
centralizado (é mais alto que a área útil do painel em 1280 px, por isso o topo dele fica a 7 px).

### Qualidade visual (Impeccable)

Só o delta (rolagem do painel e foco). Sem achado novo, médio ou baixo. Anel de foco de 2 px nos dois temas e em
390 px, sem estouro horizontal. Notas herdadas da rodada 2 mantidas: acessibilidade 4, tema 4, responsivo 4, estados
3 (erro real de servidor ainda não medido), anti-padrões 4.

### Ambiente do e2e

`pnpm stack:down` saiu com 0 e imprimiu "pilha derrubada; portas 51174, 51175, 51176, 51177, 51178, 51179, 51180,
51181 liberadas"; conferi com `lsof` que 51174, 51175, 51176, 51177 e 51179 estavam livres. `pnpm stack:run pnpm
test` usou portas próprias e as liberou. Sem `pkill`.

### Lacunas herdadas da terceira passada do review

| Lacuna | Veredito |
|---|---|
| Contagem que volta a um valor já visto depois do hash (comentar e apagar) | **Fechada**: teste novo, mutação confirmada, e medido no navegador |
| Teste do StrictMode no `ActivityPanel` | **Fechada** (já fechada no review; reconfirmada: 2 chamadas de `scrollIntoView`, `scrollTop` 0) |
| Hash apontando para elemento mais fundo | **Fechada**: teste novo |
| Foco do `SuggestionList` | **Fechada** (`suggestionListFocus.test.tsx`, 5 testes, e medido pelo teclado) |
| `decidedKeyRef` preso quando a mutação falha | **Continua aberta** (🟢; não medi erro de rede) |
| `giveBack` no `catch` de `draftFromSuggestion` | **Continua aberta**; depende de regra de expiração da reserva |
| `get_card` de run real com `request.followup`; `complete_stage` real com sugestões | **Continuam abertas** (🔒 sem agente nem token de execução) |
| Âncora em build de produção | **Continua aberta** (🔒, ver item 2) |

### Estado de dev alterado

Tudo no emulador, que morreu com o `stack:down`. Nada em projeto Firebase real, então nada vai para
`docs/PRE-PRODUCTION.md`. Arquivo alterado no working tree: `apps/app/__tests__/activityPanel.test.tsx`.
