# Relatório de teste: usabilidade do board (rodada 3)

Resultado: **bloqueado por achado 🟡, sem 🔴**. Os dois defeitos da rodada anterior estão corrigidos e foram medidos de novo no browser, sem patch local: modal e painel abrem e ficam abertos, e a faixa do Board não quebra entre 768 e 1535 px. Sobram quatro achados de severidade baixa, todos já conhecidos. O mais pesado é o campo de comentário abaixo da dobra a 1280x700, que a spec lista como risco. O estado `blocked` segue a regra da etapa (critério com ❌).

## Comandos e números

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 142 arquivos, 1192 testes, passando (antes do teste novo) |
| `pnpm --filter app exec vitest run __tests__/boardDetailOverlayProvider.test.tsx` | 8 testes passando (eram 6; 2 novos) |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passando |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando (o diff não adiciona `error.code`) |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm check` | limpo, 1203 arquivos |
| `pnpm stack:run pnpm test` (raiz, JDK 21, inclui `test:emulator`) | exit 0, 14 de 14 tarefas: app 142 arquivos e 1194 testes, api 133 e 1751, `api:test:emulator` 12 e 175, runner 220, kanban-contract 395, auth 211, e2e (unit) 40 |

Sem `--force`. A raiz precisou do `stack:run` porque as suítes de emulador pedem a pilha dedicada.

## Itens "Verificar no /test" do review.md

Rodada 3 do review:

1. Overlay abre e fica aberto, em modal e em painel: **confirmado**. Diálogo na tela após 3 s; a 390 px o modal mede 390x844.
2. Histórico: **confirmado**. Voltar fecha, Avançar reabre, reload na URL do detalhe mostra só o `h1` do card. Trocar de card com o painel aberto não empilha entrada.
3. Sair do overlay por um link da barra e Voltar: **não exercitado, continua aberto**.
4. Faixa do Board a 768, 1024, 1280, 1440 e 1536 px: **confirmado**. A 1536 px as três partes ficam numa linha. Abaixo disso a faixa empilha, as ações cabem numa linha e não há rolagem horizontal. A 768 px o breadcrumb encolhe para "B… > sa…" (🟢).
5. Itens herdados que dependiam do overlay: **confirmados**. Busca (Cmd+K, Enter), tarefa recém-criada, descartar rascunho no painel, trocar de card volta à aba Tarefa, arrastar com painel aberto (diálogo "Disparar a etapa Análise?", painel segue aberto), lista de ciclos e de descobertas.
6. Esc no modal e foco: **defeito 🟢 confirmado** (com a aba visível). O primeiro Esc é gasto pelo tooltip do seletor de modo; o foco termina no `body`.

Rodada 3 do develop:

1. Faixa entre 768 e 1280 px: ver item 4 acima.
2. Barra superior nas seis seções e na descoberta, a 768, 1024 e 1440 px: **confirmado**. Seis links numa linha, `aria-current`, nav centrada a 1440 px. Nome longo do board: não testado.
3. Menu compacto a 390 px: **confirmado** (Enter abre, Esc fecha e devolve o foco ao gatilho, setas e Enter navegam). **Derrubado (🟢):** o nome acessível "Escolher seção do board" difere do texto visível.
4. Cmd+K e lupa: Cmd+K **confirmado** no Quadro. Clique na lupa **continua aberto**.
5. Tooltips de Credenciais por foco: **confirmado** nas três ajudas, 320 px.
6. Ícones das linhas de runner: **🔒**, sem runner registrado na pilha.
7. Suíte completa do app: **confirmado**.

Itens da primeira rodada que o review mantém:

- Atividade rolada ao fim: confirmado. Campo de comentário visível em 1280x700: **derrubado de novo** (ver achados).
- Aba Pedido só com pedido; contagens do ciclo (Decisões (12) = 12 itens, Para revisar (2) = 2): confirmado.
- Nova tarefa (texto volta depois de Cancelar, chave some ao criar, "Descartar rascunho" só com texto): confirmado. Aviso de anexo: só unit.
- Convidar alinhado a 1440, 1100 e 800 px, com e sem erro; a 640 px empilha: confirmado.
- Descoberta (link, interruptor, sem lista vazia): confirmado.
- Configuração e Credenciais (menu lateral, `?section=`, `Select` a 390 px): confirmado.
- Overlay com erro de carga: **🔒**, a UI não oferece caminho.
- Sem "spec" visível e `h1` `sr-only`: confirmado.

## Achados

`B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Sev. | Arquivo | Problema e reprodução |
|---|---|---|
| 🟡 | `B/(components)/ActivityPanel.tsx` e coluna lateral de `B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx` | 1280x700, `/boards/<id>/cards/search-cards` em página inteira: "Comentar no card" em y=1371, 670 px abaixo da dobra; a página rola 740 px até ele. A lista mostra 330 px de 1864 e a Pull request empurra a Atividade para baixo. A spec pede altura máxima que considere a altura da janela. |
| 🟢 | `B/(components)/DetailOverlay.tsx` | Modal aberto por clique: foco inicial no seletor de modo, cujo tooltip consome o primeiro Esc; ao fechar o foco vai ao `body`. |
| 🟢 | `B/(components)/BoardSectionNav.tsx:81` | `aria-label` do gatilho difere do texto visível (WCAG 2.5.3), a 390 px em qualquer seção. |
| 🟢 | `B/(components)/BoardSectionNav.tsx` / `Header.tsx` | A 768 px o breadcrumb encolhe para "B… > sa…". |

## Testes criados ou estendidos

Faixa barata (Vitest, jsdom). Nenhum teste da faixa cara: o objeto é UI.

| Arquivo | O que prova |
|---|---|
| `apps/app/__tests__/boardDetailOverlayProvider.test.tsx` (+2, total 8) | O overlay continua aberto quando o pathname do router alcança o `href` depois do atraso; um segundo detalhe aberto por `replaceState` com pathname atrasado é o que fica na tela |

Sem teste novo nos demais módulos: o diff só mexe em `apps/app`, i18n e a prop `showOverlay` do `Sheet`, nenhuma rota de API mudou, e `DetailOverlay`, `NewSpecDialog`, `DecidedProposalList`, `ActivityPanel`, `CardContentTabs`, `settingsHelp`, `ScheduledTaskTable`, `RunnerList` e `BoardSectionNav` já têm arquivo de teste próprio.

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| `BoardDetailOverlayProvider` (pathname atrasado e depois alcançando o `href`; `replaceState` com atraso) | Fechada (2 testes novos) |
| `DetailOverlay`, `NewSpecDialog` com rascunho, `DecidedProposalList`, `ActivityPanel`/`CardContentTabs`, `settingsHelp`, `ScheduledTaskTable`, menu compacto | Fechadas (testes verdes + browser) |
| Slot `center` do `Header`, ícones do `RunnerList` em unit | Fechadas |
| Faixa do `BoardClient` | Fechada pelo browser (layout) |
| Ícones do `RunnerList` no visual | Aberta (sem runner na pilha) |
| Overlay com erro de carga | Aberta (sem caminho de UI) |
| Sair do overlay por link e Voltar | Aberta |
| Ctrl/Cmd+clique, tooltip por mouse, clique na lupa, aviso de anexo no browser | Abertas (têm unit) |
| Contraste do selo "Sua vez", nome longo do board, `pnpm e2e` | Fora de escopo (e2e roda no CI) |
| Merge de `origin/main` (10 conflitos, do review) | Aberta; não é do `/test` |

## Evidências do e2e

- Modal (escuro e claro): janela centralizada de cerca de 1020 px com seletor de modo, "Abrir em página inteira", botão de fechar, abas Tarefa/Artefatos, Detalhes e Atividade. Clique no fundo fecha.
- Painel (1920 px): sem `[data-slot=sheet-overlay]`, `body` com `pointer-events: auto`. Clicar em outro título trocou o `h1` do painel de "Busca por texto nos cards" para "Atalhos de teclado no quadro", sem histórico novo.
- Arrastar com painel aberto: o card "Tema escuro" para Análise abriu "Disparar a etapa Análise?"; "Cancelar e voltar o card" fechou o diálogo e deixou o painel.
- Ciclo no painel: "2 / 2 tarefas com PR aberta", 12 decisões, 2 para revisar, Atividade abaixo das abas.
- Preferência: `panel` gravado; navegador fechado e reaberto, o seletor mostra "Painel lateral".
- Armadilhas de automação (não são defeitos do app): a aba headless fica com `visibilityState` "hidden" e as animações de saída do Radix não terminam, então menu e diálogo parecem presos depois de Esc; as medições de Esc e foco foram refeitas com `--headed`. O `click` do `agent-browser` não rola contêiner interno; foi preciso `scrollintoview`.
- Prints em `test/e2e/` (40 arquivos, `01` a `83`; o `.gitignore` os descarta). Conta de teste do popup GitHub do emulador, sem senha. Nenhuma pessoa real nos prints.
- `agent-board-upload` respondeu `STORAGE_NOT_CONFIGURED` nas 12 tentativas; nenhum print foi para o card.

## Ambiente do e2e

- `pnpm stack:up`: app 54786, api 54787, auth 54788, firestore 54789, storage 54792 (mais 54790, 54794 e 54795). `pnpm stack:down` imprimiu que as oito portas foram liberadas; `lsof` confirmou as cinco principais livres.
- JDK: o `java` do `PATH` é o 17; a pilha subiu com `JAVA_HOME` do `openjdk@21` do Homebrew.
- Login por popup GitHub do emulador, com script Playwright em `/tmp` (fora do repo) que importou um board de exemplo, sincronizou o backlog e gravou o estado de sessão. Nenhuma credencial em arquivo versionado.
- `apps/api/AGENTS.md` e `apps/app/AGENTS.md` aparecem sem rastreio (gerados pelo servidor de dev, fora do diff); não foram tocados.

## Estado de dev alterado

Só no emulador, que morreu com o `stack:down`: um board importado, um ciclo concluído com duas tarefas, uma descoberta com proposta aceita e aprovada, um rascunho criado e descartado.

## Recomendação

Sem 🔴, o fluxo pedido funciona de ponta a ponta. O ❌ com peso é o campo de comentário a 1280x700. Os outros dois ❌ são 🟢 (foco/Esc e nome acessível). Opção A: rodada curta de `/develop` para dar altura máxima à Atividade pela altura da janela e tirar o `aria-label` do gatilho. Opção B: aceitar os três e registrá-los na spec de continuação.
