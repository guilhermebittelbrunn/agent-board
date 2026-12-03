# Relatório de teste: ui-ux-polish

Data: 2026-12-02. Branch `feat/ui-ux-polish` (18 commits sobre `origin/main`, já no remoto). Escopo: o diff
de `apps/app`, `packages/design-system` e `packages/internationalization`. As skills vendorizadas em
`.claude/skills/` não têm runtime e ficaram fora. Critérios em [`criterios-aceite.md`](criterios-aceite.md).

Resultado: **bloqueado**. A suíte passa inteira e a maior parte do que o handoff afirmava se confirmou no
browser, mas dois critérios do plano falharam por código de produção:

1. As páginas de 404 respondem **HTTP 200**, não 404 (o conteúdo da página está certo).
2. O diálogo "Nova spec" **não devolve o foco** ao botão que o abriu: depois de Esc, Cancelar ou Fechar, o
   foco cai no `body`.

Causa e correção sugerida na seção "Defeitos". Nenhum código de produção foi alterado nesta etapa.

## Cobertura

| comando | arquivos | testes | resultado |
|---|---|---|---|
| `pnpm --filter app test` (1ª vez) | 149 de 150 | 1277 | falhou por ambiente: `Timeout starting forks runner` com a máquina carregada (`pnpm install` da worktree rodando junto); um arquivo não chegou a iniciar |
| `pnpm --filter app test` (de novo, máquina livre) | 150 | 1283 | passou |
| `pnpm --filter @repo/design-system test` | 18 | 171 | passou |
| `pnpm --filter @repo/internationalization test` | 4 | 33 | passou |
| `pnpm --filter api test apiErrorCodes` | 1 | 2 | passou (o diff não cria `error.code`) |
| `pnpm --filter app typecheck` | | | sem erro |
| `pnpm --filter @repo/design-system typecheck` | | | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | | | sem erro |
| `pnpm stack:run pnpm test` (root, com JDK 21) | | | 14 de 14 tarefas, 0 em cache, 2m36s |

No root: app 150/1283, api 148/1936, `api:test:emulator` 13/180, design system 18/171, i18n 4/33,
kanban-contract 26/458, runner 24/280, auth 14/211, analytics 3/41, security 3/65, shared 4/51, sdk 3/16,
next-config 2/34, e2e 4/40. Nenhuma falha. `npx biome check` nos dois arquivos de teste alterados: limpo.
`pnpm check` não foi refeito: o `/review` mediu `Checked 1271 files` sem erro e esta etapa só mexeu em
dois arquivos de teste, conferidos com o Biome acima.

### Testes criados

| arquivo | teste | o que prova |
|---|---|---|
| `apps/app/__tests__/useExpired.test.ts` | `treats an unparseable expiry as not expired` | `expiresAt` que não é data continua `false` depois de 10 minutos de relógio falso |
| `apps/app/__tests__/useExpired.test.ts` | `keeps an expiry beyond the timer ceiling as not expired` | expiração 44 dias à frente (acima de 2^31-1 ms) continua `false`; o timer não dispara na hora |
| `apps/app/__tests__/emptyState.test.tsx` | `com ação e sem título, mostra a descrição e a ação` | o bloco é `div`, tem um só `p` (sem linha de título) e o botão da ação aparece |

As duas correções do `/review` (`useExpired` e `EmptyState`) agora têm teste e ele passa.

## Decisões de custo de teste

Nenhum teste da faixa cara foi criado. O diff não toca API, Firestore, regras nem sessão, então nada aqui
tem a infra como objeto.

- `useExpired`: hook com timers falsos, faixa barata. Os três testes que já existiam cobriam o caso normal.
- `EmptyState`: componente isolado, faixa barata.
- `notFoundIfMissing`: o teste unitário existente cobre 404, 500 e sucesso. O status HTTP da resposta só
  aparece com o app de pé; medi com `curl` na passada e2e, sem teste novo.
- Stores, busca, contagem de render, diálogos de disparo, descoberta, ciclo e cabeçalho: os testes da F1 a
  F4 já cobriam; rodei os que existem.

## Verificar no `/test`: vereditos

F1:

- Arrastar entre colunas, para Tarefas e dentro de Tarefas: **confirmado** no browser para Tarefas → Análise
  (abre "Disparar a etapa Análise?") e pelo menu "⋯" para Concluído e de volta para Tarefas (move sem
  confirmação). Reordenar dentro de Tarefas não foi arrastado no browser; fica com os 17 testes do
  `boardColumnsMove`.
- Soltar fora de coluna limpa o realce: 🔒 não reproduzido no browser, porque o `agent-browser drag` solta
  sempre num alvo. Fica com o teste de jsdom.
- ⌘K em todas as abas: **confirmado**. Abriu em Quadro, Ciclos, Descobertas, Membros, Configuração,
  Atividade, Credenciais e no card; Esc devolve o foco ao gatilho "Buscar cards, descobertas e ciclos deste
  board".
- Trocar de board no meio do arraste: 🔒. Só havia um board no emulador.
- Contagens de antes em `origin/main`: **medido**, tabela abaixo.

F2:

- Largura do cabeçalho: **confirmado**. A 1440 px a navegação do board mede 1377 a 1392 px em todas as abas,
  Configuração e detalhe da descoberta inclusive (a diferença de 15 px é a barra de rolagem vertical). Nenhuma
  aba tem `scrollLeft` diferente de 0. O título começa em x=24 em todas.
- Link de voltar a 390 px: **confirmado**. No card, "Voltar para sample-app" leva a
  `/boards/agent-board-demo--sample-app` (clicado). Novo ciclo e detalhe do ciclo voltam para Ciclos. Quadro,
  Configuração e Descobertas voltam para Boards. A lista mostra "Meus boards". Rolagem horizontal: 0 em todas.
- 404 de board, card, ciclo e descoberta: **derrubado em parte**. No browser, o conteúdo está certo (detalhe
  abaixo). Com `curl -i` e o cookie da sessão, as quatro URLs respondem **HTTP/1.1 200 OK**, com
  `x-robots-tag: noindex` e o marcador `NEXT_HTTP_ERROR_FALLBACK;404` no HTML. Ver "Defeitos".
  - Board: "Erro 404", "Board não encontrado", "O board não existe ou você não tem acesso ao repositório dele
    no GitHub.", link "Voltar aos boards" para `/pt-br/boards`. Sem abas, sem trilha do board e sem UUID.
  - Card: "Card não encontrado" e "Voltar ao quadro" para `/pt-br/boards/agent-board-demo--sample-app`.
  - Ciclo e descoberta: mostram o 404 do board, como o handoff descreve.
- ⌘K na página de 404 (achado do review): **confirmado**. Abre "Buscar no board" do board que não existe e
  mostra "Parte dos resultados não carregou. Feche e abra a busca para tentar de novo."
- 500 no prefetch continua no `LoadErrorState`: confirmado pelo teste de `notFoundIfMissing` (500 não chama
  `notFound`) e pela leitura do review. Não derrubei a API no meio da passada, porque o resto do roteiro usava a
  mesma pilha. 🔒 no browser.
- Status traduzidos: **confirmado**. Prévia do novo board: "Specs com o status Aprovada em specs/BACKLOG.md".
  "Não prontas": "Depende de slack-alerts (Proposta)", "Bloqueada: status Adiada", selos "Proposta" e "Adiada".
- Atividade do ciclo com `code`: **confirmado**. `/observe dark-theme` e `feat/dark-theme` aparecem em
  `<code>`. Link relativo na branch do card: 🔒 no browser, porque o executor de teste não escreve link
  relativo; o teste `cycleDetailClient` cobre (`feat/alpha` e o caso sem branch).
- Vazios com a copy nova: **confirmado**:
  - Atividade: "Nenhuma mudança registrada" e uma frase, numa caixa tracejada no topo.
  - Ciclos: "Nenhum ciclo ainda. Use Novo ciclo para escolher as specs."
  - Histórico de descobertas: "Nenhuma descoberta ainda."
  - Credenciais: "Nenhum runner registrado."
  - Colunas: Análise diz "Arraste um card de Tarefas para cá."; as demais etapas, "Os cards chegam aqui
    quando a etapa anterior termina."
- "PR aberta" com checks pendentes: **confirmado**. No quadro: "PR aberta · PR #2147 · checks pendentes". No
  card: selo "PR aberta" e a caixa "O que acontece agora: A PR está aberta e espera os checks e o merge. O card
  vai para Concluído depois do merge." Sem a linha solta "Aguardando o merge".
- Árvore de acessibilidade da nova descoberta: **confirmado**. `toolbar "Onde procurar"`, `radiogroup "Foco"`,
  `radiogroup "Quantas propostas"`. A 390 px os grupos medem 309 px, quebram em duas linhas (84 px de altura) e
  não há rolagem horizontal.
- "2 specs" numa linha: **confirmado**. O título "Dependências não entregues" ainda quebra em duas linhas, mas a
  contagem fica inteira.

F3:

- Disparar, parar, "Rodar agora" e Nova spec devolvendo o foco: **disparar e parar confirmados; Nova spec
  derrubado; Rodar agora 🔒**.
  - Arrastar para Análise e Cancelar: foco no link "Busca por texto nos cards".
  - Menu "⋯" → Mover para Análise → Esc: foco em "Ações de Busca por texto nos cards".
  - Arrastar e "Disparar Análise": foco em "Parar: Busca por texto nos cards" (o controle do próprio card).
  - "Parar" → Esc: foco volta a "Parar: Busca por texto nos cards".
  - "Nova spec" do cabeçalho e "+" de Rascunhos, fechando com Esc, Cancelar e Fechar (por teclado e por
    clique): foco no `body` nas quatro combinações medidas. O botão de origem continua no DOM
    (`isConnected: true`).
  - "Rodar agora" só aparece com o limite de uso esgotado, que o executor de teste não simula.
- Anúncios do leitor de tela: **confirmado** pelo texto da região `aria-live="polite"`: "Busca por texto nos
  cards: Análise disparada." Sem VoiceOver, a leitura em voz fica 🔒.
- Trocar de board com a confirmação aberta: 🔒, um board só.
- Poll sem piscar os outros cards: o número vem do Vitest (cenário 4: 1 card renderizado). No browser, o card
  que o poll levou de Executando a Aguardando PR não ganhou `animate-in`. Não usei o Profiler do React DevTools.
- Credenciais expirando na hora: **confirmado**. Código gerado às 23:06:50 com "Vale até 2 de dez. de 2026,
  23:16."; o texto ficou igual em duas leituras com 3 s de intervalo (sem contagem por segundo). Às 23:17:09,
  sem recarregar, a página dizia "O código venceu. Gere outro."
- `/runners` buscado só quando o turno muda: 🔒, não acompanhei a aba de rede.
- Login e logout: o login pelo popup do GitHub do emulador funcionou; não fiz logout. 🔒 o logout.
- Contagens e bundle de antes: **medido**, abaixo.

F4:

- Recolher e expandir, e o corte do foco: **confirmado** na Lista. `getAnimations()` deu `collapsible-up 150` ao
  fechar e `collapsible-down 200` ao abrir. Nos nove `CollapsibleContent` da Lista, nenhum controle fica a menos
  de 4 px da borda (anel de 2 px com 2 px de offset), então nada é cortado. O grupo de entregues de "Não
  prontas" e os primeiros passos do runner com runner registrado não apareceram com os dados do emulador: 🔒
  nesses dois.
- Reduced motion: **confirmado** com `set media dark reduced-motion`.
  - Collapsible sem animação nos dois sentidos.
  - Ícone de tema com `transition-property: color, background-color, opacity` (sem `transform`; sem reduced
    motion é `opacity, transform, filter`).
  - Card movido pelo menu com a classe `motion-safe:animate-in` e nenhuma animação rodando.
  - Não há `Switch` nas telas percorridas, então o polegar fica 🔒.
- Fade do card movido: **confirmado**. `animationstart` registrou `enter`, 0.15s, `cubic-bezier(0.23, 1, 0.32, 1)`
  no card movido pelo menu; o card movido pelo poll não animou. O caso "cancelar e o poll levar o card à mesma
  etapa" fica 🔒: depois de cancelar, nenhum elemento ficou com `animate-in`, mas não reproduzi a chegada pelo
  poll.
- Realce da coluna e barra do ciclo: barra **confirmada** com `transform: scaleX(1)` e `origin-left`. Forçando
  `scaleX(0.08)`, a barra de 4 px de altura fica com a ponta direita quase reta; diferença pequena (baixa). Não
  cronometrei o realce de 150 ms no browser.
- Placeholder da foto: 🔒, não simulei rede lenta.
- "Novo board" como link: **confirmado**, `link "Novo board"` com `href` `/pt-br/boards/new`. Não dirigi o
  Cmd+clique; com `href` real o navegador trata sozinho.
- Anel de foco nas abas e no fechar: **confirmado**. Tab do "Perfil" para o painel da conta dá `:focus-visible` e
  `box-shadow` de 2 px de offset mais 4 px no `--ring`. O "Fechar" do diálogo fica sem sombra quando o foco não é
  visível e com anel quando chega pelo Tab.
- Regiões vivas: texto **confirmado** ("5 para decidir" na descoberta; "1 / 1 specs com PR aberta" no ciclo;
  "Aguardando o runner se apresentar…" nas credenciais). VoiceOver: 🔒.
- Autocomplete: **confirmado** `displayName` → `name` e `phone` → `tel`. Com Storage ligado, a foto é `input
  type=file`; o campo de URL só existe sem Storage e fica com o teste. Busca: `autocomplete="off"` e
  `spellcheck="false"`.
- Arraste sem seleção e toque sem atraso: 🔒, sem dispositivo de toque.

## Critérios de aceite: status

| critério | status | meio |
|---|---|---|
| Arrastar move e reordena como antes | ✅ | e2e (arraste e menu) + unit |
| Soltar fora do quadro e trocar de board limpam o arraste | 🔒 | unit e leitura; sem segundo board |
| Busca ⌘K em todas as abas | ✅ | e2e + unit |
| Renderização do quadro só toca o que mudou | ✅ | unit (contagem antes e depois) |
| Diálogos de disparo, parada e Nova spec devolvem o foco | ✅ (reteste) | e2e: Nova spec (7 casos), disparo e parada ok + unit `newSpecDialogFocus`; Rodar agora 🔒. Ver "Reteste após o retrabalho" |
| Anúncios do leitor de tela | ✅ | e2e (texto da região) + unit; voz 🔒 |
| Poll sem piscar os outros cards | ✅ | unit + e2e (sem animação no card do poll) |
| Cabeçalho na largura cheia | ✅ | e2e (medida a 1440 px) |
| Voltar no celular | ✅ | e2e a 390 px |
| 404 de board e de card | ✅ (critério ajustado) | e2e: página certa, `curl -i` dá 200 com `noindex` nas quatro URLs; o usuário aceitou o 200 |
| Erro que não é 404 continua no estado de erro | ✅ | unit + leitura; browser 🔒 |
| Status de spec traduzidos | ✅ | e2e |
| Atividade do ciclo com markdown e links na branch do card | ✅ | e2e (`code`) + unit (links) |
| Estados vazios com a mesma forma | ✅ | e2e + unit (caso novo) |
| PR aberta | ✅ | e2e |
| Nova descoberta com grupos nomeados | ✅ | e2e (árvore e 390 px) |
| Novo ciclo sem spec | ✅ | e2e |
| Recolher e expandir | ✅ | e2e na Lista; runner e entregues 🔒 |
| Reduced motion | ✅ | e2e; switch 🔒 |
| Fade do card movido | ✅ | e2e; caso cancelar + poll 🔒 |
| Barra do ciclo e realce da coluna | ✅ | e2e (barra); ponta em 8% levemente reta, baixa |
| Novo board como link | ✅ | e2e (`href`) + unit |
| Anel de foco por teclado | ✅ | e2e |
| Regiões vivas da descoberta e do ciclo | ✅ | e2e (texto) + unit; voz 🔒 |
| Autocomplete na conta | ✅ | e2e + unit |
| Credenciais sem relógio de 1 s | ✅ | e2e (expirou às 23:17 sem recarregar) + unit (data inválida e teto) |
| Temas e celular | ✅ | e2e: contraste mínimo 4,63:1 no claro e 6,46:1 no escuro; 0 de rolagem horizontal a 390 px |
| Copy pelo dicionário | ✅ | busca por literal no diff: nenhum texto de UI fora do dicionário |
| Store só com estado de interface | ✅ | leitura do review + `stageRunDialogStore.test` (`reset`) |
| Bundle sem bibliotecas pesadas no quadro | ✅ | build com analisador |

## Renderização: antes e depois

`RENDER_COUNT_REPORT=1 NODE_ENV=test npx vitest run boardRenderCounts` em `apps/app`, 6 colunas com 10 cards.
O "antes" rodou numa worktree temporária de `origin/main` (`a55d0de`) com o teste copiado. Tirei os dois cenários
e o `BoardAnnouncer` que dependem das stores novas, que não existem no main; o resto do arquivo é igual.

| cenário | renders de card (antes → depois) | cards distintos | commits de coluna | colunas distintas | ms no Profiler (jsdom) |
|---|---|---|---|---|---|
| 1 `dragstart` | 50 → 1 | 50 → 1 | 6 → 1 | 6 → 1 | 55,66 → 3,75 |
| 2 `dragover` em três colunas | 150 → 0 | 50 → 0 | 18 → 5 | 6 → 3 | 152,14 → 1,92 |
| 3 `drop` | 50 → 1 | 50 → 1 | 6 → 2 | 6 → 2 | 14,98 → 1,50 |
| 4 poll com um card alterado | 50 → 1 | 50 → 1 | 10 → 7 | 6 → 6 | 16,21 → 9,96 |
| anúncio pela store | não existe no main → 0 | → 0 | → 0 | → 0 | → 0 |
| abrir a confirmação pela store | não existe no main → 0 | → 0 | → 0 | → 0 | → 0 |

Os milissegundos são do jsdom e variam entre rodadas; as contagens são o número de registro.

Busca: no main, acrescentei ao `boardSearch.test.tsx` o mesmo espião de `cardSearchItems` e digitei cinco
valores depois de abrir. Antes: **5 chamadas**. Depois: **0** (teste "builds the items once and only filters
them while typing").

## Bundle: antes e depois

`ANALYZE=true npx next build --webpack` em `apps/app`, nos dois. Os dois builds passaram. Lido em
`.next/analyze/client.html`.

| medida | `origin/main` | branch |
|---|---|---|
| chunks de cliente | 93 | 97 |
| JS de cliente, soma (parsed) | 2.510.940 B | 2.363.701 B (−147.239 B) |
| JS de cliente, soma (gzip) | 795.416 B | 753.439 B (−41.977 B) |
| `recharts` | 42.240 B, em `1100-….js` | ausente |
| `react-day-picker` | 49.758 B, em `183-….js` | ausente |
| `embla-carousel` | ausente | ausente |
| `fuse.js` | ausente | ausente |
| `zustand` | ausente | 7.703 B somados em 10 chunks |
| chunk da página do quadro (`[id]/page`) | 39.490 B (11.821 gzip) | 51.492 B (15.227 gzip) |
| chunk do layout do board (`[id]/layout`) | 420 B | 22.065 B (7.204 gzip) |
| chunk da página do card | 55.813 B (15.545 gzip) | 46.206 B (12.721 gzip) |

O total do cliente caiu 147 KB. O chunk da página do quadro e o do layout cresceram: a busca e as stores
passaram a morar ali, e os componentes do design system entram por caminho direto em vez de pelo chunk
compartilhado. O manifesto do Next 16 não expõe a lista de arquivos de entrada por rota, então não somei o
"first load" de cada página.

## Defeitos

### 404 responde HTTP 200 (médio)

- Repro: `curl -s -o /dev/null -w '%{http_code}'` com o cookie da sessão em `/pt-br/boards/nao-existe`,
  `/pt-br/boards/<id>/cards/nao-existe`, `/cycles/nao-existe` e `/discoveries/nao-existe` dá **200** nas quatro.
  O HTML traz a página de 404 certa, `x-robots-tag: noindex` e `NEXT_HTTP_ERROR_FALLBACK;404`.
- Causa provável: toda rota de `boards/(pages)/[id]/` tem `loading.tsx`, e `(authenticated)/(common)/(pages)/loading.tsx`
  envolve todas elas. O Next começa a transmitir a resposta com o esqueleto e status 200; o `notFound()` chamado
  depois, dentro da página, só troca o conteúdo e marca `noindex`. É o comportamento documentado do Next para
  `notFound()` depois de o streaming começar.
- O que a pessoa vê está certo. O defeito é só o status, que o plano (§8) e o handoff afirmavam ser 404.
- Correção sugerida, uma das duas:
  - (a) aceitar o 200 com `noindex` e corrigir o critério, já que o app é privado e nenhum robô chega lá;
  - (b) tirar o 404 de dentro da fronteira de carregamento: resolver o board num `layout.tsx` fora de qualquer
    `loading.tsx` (o que pede mover o `loading.tsx` de `(pages)/` para baixo) e repetir no card. Isso mexe na
    estrutura de carregamento de todas as páginas.

  Recomendo a (a).

### "Nova spec" não devolve o foco (alto para teclado)

- Repro: no quadro, Tab até "Nova spec" (cabeçalho ou "+" de Rascunhos), Enter, depois Esc, Cancelar ou
  Fechar. `document.activeElement` fica no `body`; o botão continua no DOM.
- Causa provável: o `NewSpecDialogHost` abre o diálogo pela store (`openNewSpec`) sem guardar quem abriu, e o
  `NewSpecDialog` não recebe `onCloseAutoFocus`. A restauração padrão do Radix não acontece neste app: o
  `DiscardProposalDialog` da descoberta faz o mesmo (testado, foco no `body` depois de Esc), e o diff não mudou
  o comportamento dele. Por isso os diálogos de disparo e parada já usam `restoreRunDialogFocus`. O defeito
  provavelmente já existia no main; não comparei no browser porque a worktree do main não subiu app.
- Correção sugerida: `openNewSpec` guarda `document.activeElement` na store (como `openerOf` faz para o
  disparo); o `NewSpecDialog` aceita `onCloseAutoFocus`, e o `NewSpecDialogHost` passa um handler que chama
  `event.preventDefault()` e foca o elemento guardado, se ele ainda estiver conectado. Teste: abrir pelo botão,
  fechar e conferir `document.activeElement`.

## Qualidade visual (Impeccable)

Régua: playbooks `critique` e `audit` em modo Operate, aplicados na mesma passada do `agent-browser`, sobre a
direção da `design-overhaul`. O `impeccable detect` não rodou. O `sloplint --scope app --url` do Hallmark saiu
"clean, 0 FAIL", mas sem o tier de render (falta `puppeteer-core`) e sem sessão, então a URL caiu no login: não
conta como evidência.

| dimensão | nota (0–4) | leitura |
|---|---|---|
| Acessibilidade | 3 | Contraste AA em tudo medido (mínimo 4,63:1 no claro, 6,46:1 no escuro). Grupos da descoberta nomeados. Perde pelo foco no `body` depois de fechar "Nova spec" e "Descartar proposta". |
| Theming | 3 | Claro e escuro coerentes nas telas tocadas. A grade de regras do novo board ainda mostra a célula vazia com a cor da borda (V15, fora do escopo). |
| Responsivo | 3 | Sem rolagem horizontal a 390 px, link de voltar em toda página com trilha, grupos da descoberta quebrando. O link de voltar tem 20 px de altura. |
| Integridade de implementação | 3 | Estados vazios e de erro com uma forma só; 404 sem UUID nem abas. Perde pelo status 200 do 404 e pela copy do 404 de ciclo e descoberta. |
| Total | 12/16 | A linha de base era 11/16 com as mesmas quatro dimensões. |

A performance foi medida pelo Vitest e pelo build (seções acima), não por nota.

Achado alto: o foco perdido no "Nova spec" (critério ❌ acima). Nenhum layout quebrado, contraste abaixo de
4,5:1 ou estado ausente.

Achados médios e baixos:

| sev. | tela | tema | o que foi visto | `arquivo:linha` provável |
|---|---|---|---|---|
| médio | 404 de ciclo e descoberta | ambos | Ciclo ou descoberta inexistente num board que existe mostra "Board não encontrado. O board não existe ou você não tem acesso ao repositório dele no GitHub." e "Voltar aos boards". A frase está errada para esse caso e a saída leva para longe do board. | `boards/(pages)/[id]/not-found.tsx`; `cycles/[cycleId]/page.tsx` e `discoveries/[discoveryId]/page.tsx` (chave do board no `notFoundIfMissing`) |
| baixo | 404 de board | ambos | ⌘K abre "Buscar no board" de um board inexistente, com "Parte dos resultados não carregou". | `boards/(pages)/[id]/layout.tsx:17` |
| baixo | todas com trilha, 390 px | ambos | O link "‹ <pai>" tem 20 px de altura, abaixo dos 44 px de alvo de toque. | `apps/app/shared/components/ui/Header.tsx` |
| baixo | detalhe do ciclo | ambos | Barra de 4 px com `rounded-full` encolhida por `scaleX`: em 8% a ponta direita fica quase reta. | `boards/(components)/CycleSummary.tsx:108` |
| baixo | quadro | ambos | "Não prontas" continua com barra de rolagem própria, e o título "Dependências não entregues" quebra em duas linhas (o V11 entrou só em parte, como planejado). | `boards/(components)/NotReadyCards.tsx` |

Da linha de base, sumiram V1, V2, V3, V4, V5, V6, V8, V9 e V12, e a contagem do V11. Continuam, todos baixos e
na fila: V15 (célula cinza na grade de regras), V17 (`radiogroup` do modo de exibição com parada de Tab
própria), V19 ("search-cards." / "md" no painel Detalhes), V20 (título da aba "Card | agent-board") e V23
(sobretítulo "Descobertas" acima do H1).

## Evidências e2e

Pilha própria no emulador, 1440x900 e 390x844, escuro e claro pelo botão do cabeçalho, reduced motion por
`agent-browser set media`. Os prints ficaram em `test/e2e/` (29 arquivos, ignorados pelo `.gitignore`); o texto
deste relatório é a evidência. Fora do modo board, nada foi enviado ao board.

Dados criados pela UI:

- board `agent-board-demo/sample-app` (fake do GitHub do emulador);
- sincronização do backlog: 3 cards em Tarefas, 7 em Não prontas, 1 em Concluído;
- disparo da Análise de "Busca por texto nos cards", que o executor de teste levou até Aguardando PR com a PR #2147;
- um ciclo com "Tema escuro" (PR #1716);
- uma descoberta com 5 propostas.

## Ambiente do e2e

- `pnpm stack:up` com JDK 21 no `PATH`: app em `http://localhost:50596`, API em `50597`, Auth emulator `50598`,
  Firestore `50599`, Storage `50601`; reserva de 50596 a 50603. Nenhuma porta fixa (3000, 3002, 8080, 9099) foi
  usada.
- `pnpm stack:down` saiu com código 0: "pilha derrubada; portas 50596, 50597, 50598, 50599, 50600, 50601,
  50602, 50603 liberadas". `nc -z` nas oito portas: todas fechadas.
- `pnpm stack:run pnpm test` subiu e derrubou a própria pilha.
- Apaguei os `apps/app/AGENTS.md` e `apps/api/AGENTS.md` que o `next dev` gerou. Nada foi gravado em
  `.claude/skills/` (`git status` limpo ali).
- Removi a worktree temporária de `origin/main` com `git worktree remove` e `git worktree prune`.
- O build com analisador deixou `apps/app/.next/` na branch (ignorado pelo git).

## Lacunas

Do handoff e do review:

- `useCallback` de `useFormatDisplayDateTime` sem teste próprio: **continua aberta**.
- `useBoardSearchStore` fora do provider só coberto de forma indireta: **continua aberta**.
- Nenhum teste monta uma `page.tsx` para provar o `notFoundIfMissing`: **continua aberta** no Vitest; no
  browser, as 4 URLs de 404 mostraram a página certa.
- `CardNotFoundAction` e os dois `not-found.tsx` sem teste: **continua aberta** no Vitest; **fechada** no
  browser (link "Voltar ao quadro" com o `href` do board).
- `EmptyState` nos consumidores: **fechada** para o caso novo (teste criado) e no browser para Atividade,
  Ciclos, Descobertas, Credenciais e colunas.
- `BoardClient` inteiro sem montagem: **continua aberta**.
- `StageRunDialogs` e `NewSpecDialogHost` sem teste próprio: **continua aberta**. O browser achou o defeito do
  foco no `NewSpecDialogHost`, e o teste dele deve vir com a correção.
- `useScreenColumns`, `useLatest` e `ListCardRow`: **continua aberta**.
- Efeito visual de reduced motion: **fechada** no browser (collapsible, ícone de tema, card movido); switch 🔒.
- Entrada do card pelo menu "⋯": **fechada** no browser (`enter` de 0.15s).
- `title`, `select-none` e chevrons: **fora de escopo**.
- `ResponsiveImage`, `sheet` e `mode-toggle`: `mode-toggle` **fechada** no browser (transição sem `transform`
  com reduced motion); `ResponsiveImage` e `sheet` **continuam abertas**.
- `useExpired` com data inválida e além do teto: **fechada** (testes criados).
- `EmptyState` com ação e sem título: **fechada** (teste criado).

Novas desta etapa:

- teste de foco do "Nova spec";
- decisão sobre o status do 404;
- "Rodar agora", troca de board com arraste ou diálogo aberto, logout, `/runners` por turno e placeholder da
  foto, que pedem roteiro do executor de teste, um segundo board ou rede lenta.

## Estado de dev alterado

Nada em projeto real. A conta `qa-ui-ux-polish@example.com` (login `qa-polish`), o board, os cards, o ciclo e a
descoberta existiram só no emulador e sumiram com o `stack:down`. Nenhuma senha foi usada: o login foi pelo
popup do GitHub do Auth emulator.

## Reteste após o retrabalho

Reteste de 2026-12-03, focado no commit `297d594` (foco do "Nova spec"). O 404 com HTTP 200 foi aceito pelo
usuário e não foi medido de novo; a linha dele na tabela de critérios agora diz "critério ajustado".

### Testes

| comando | resultado |
|---|---|
| `pnpm --filter app test` | 151 arquivos, 1286 testes, todos passando (138 s) |
| `pnpm --filter app typecheck` | sem erro |

Sem `--force`. O `pnpm check` e o `pnpm test` da raiz não rodaram de novo: o retrabalho mexeu só em
`apps/app`, e o `/review` mediu o `pnpm check` depois da correção.

### Foco do "Nova spec" no browser

Pilha própria no emulador, conta `qa-ui-ux-polish@example.com` criada pelo popup do GitHub do Auth emulator,
board `agent-board-demo/sample-app`. Cada caso abriu o diálogo com Enter no botão focado e fechou só pelo
teclado (Esc, ou Tab até o botão e Enter). Depois de fechar, li `document.activeElement`:

| abriu por | fechou por | tema | `document.activeElement` depois de fechar |
|---|---|---|---|
| botão "Nova spec" do cabeçalho | Esc | escuro | `BUTTON` "Nova spec", fora da região "Colunas do quadro" |
| botão "Nova spec" do cabeçalho | Cancelar | escuro | o mesmo botão do cabeçalho |
| botão "Nova spec" do cabeçalho | Fechar | escuro | o mesmo botão do cabeçalho, com o anel de foco visível |
| "+" de Rascunhos | Esc | escuro | `BUTTON` "Nova spec" dentro da região "Colunas do quadro" (o "+") |
| "+" de Rascunhos | Cancelar | escuro | o "+" de Rascunhos |
| "+" de Rascunhos | Fechar | escuro | o "+" de Rascunhos |
| "+" de Rascunhos | Esc | claro | o "+" de Rascunhos, com o anel de foco visível |

Ao abrir, o foco foi para o campo "O que você quer construir?" (`TEXTAREA`) nos sete casos. O defeito da
passada anterior, foco no `body`, não apareceu mais. O caso do botão que sai da página antes de o diálogo
fechar ficou só no teste unitário (`newSpecDialogFocus.test.tsx`), porque a UI não oferece um jeito de
remover o botão com o diálogo aberto.

### Regressão do disparo e da parada

- Disparo: "⋯" de "Tema escuro" pelo teclado, "Mover para Análise", diálogo "Disparar a etapa Análise?",
  Esc. O foco voltou para "Ações de Tema escuro". Confirmando o disparo, o foco foi para "Parar: Tema
  escuro", o controle do mesmo card na coluna Análise.
- Parada: "Parar: Atalhos de teclado no quadro" com Enter abriu o diálogo com o foco em "Continuar
  rodando"; Esc devolveu o foco para "Parar: Atalhos de teclado no quadro".

Os dois continuam como na passada anterior.

### Observação fora do escopo do retrabalho

Com o foco em "Parar: Tema escuro", o executor de teste levou o card de Análise para Testando em poucos
segundos, e o foco caiu no `body` quando o card apareceu na outra coluna. Quem navega por teclado perde a
posição quando o poll move o card focado. Não é regressão do `297d594`, nenhum critério desta feature cobre
esse caso e não comparei com o `main`. Fica como follow-up de severidade média para teclado; não bloqueia.

### Critério reavaliado

"Diálogos de disparo, parada e Nova spec devolvem o foco" passou de FALHOU para PASS, por e2e (os sete casos do "Nova spec", o disparo
e a parada acima) e pelo teste unitário. "Rodar agora" continua 🔒, como antes. Das lacunas novas da passada anterior, "teste de foco do Nova spec" e "decisão sobre o status do 404" estão **fechadas**; as demais continuam abertas.

### Ambiente

- `pnpm stack:up` com JDK 21 no `PATH`: app em `http://localhost:62531`, API em `62532`, Auth emulator
  `62533`, Firestore `62534`, Storage `62536`; reserva de 62531 a 62538. Nenhuma porta fixa foi usada.
- `pnpm stack:down`: "pilha derrubada; portas 62531, 62532, 62533, 62534, 62535, 62536, 62537, 62538
  liberadas". `nc -z` nas oito portas: todas fechadas.
- Apaguei os `apps/app/AGENTS.md` e `apps/api/AGENTS.md` que o `next dev` gerou. Nada foi gravado em
  `.claude/skills/`; o `git status` voltou limpo, com exceção destes dois arquivos de documentação.
- Prints em `test/e2e/r01` a `r06` (ignorados pelo `.gitignore`). Fora do modo board, nada foi enviado.

### Estado de dev alterado

Nada em projeto real. A conta, o board e os cards existiram só no emulador e sumiram com o `stack:down`.
Nenhuma senha foi usada.
