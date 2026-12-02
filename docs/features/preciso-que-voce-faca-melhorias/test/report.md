# Relatório de teste: usabilidade do board

Resultado: **bloqueado por defeito de código**. Os gates passam e a maior parte da interface foi percorrida, mas o modal e o painel de detalhe não abrem no código commitado (achado 🔴). A faixa do Board continua quebrando entre 768 e 1280 px. Esta rodada fechou os itens que tinham ficado 🔒 na anterior, exceto os que dependem de o overlay abrir sem patch.

## Comandos e números

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 142 arquivos, 1192 testes, todos passando (eram 135 e 1158; 7 arquivos novos e 2 estendidos) |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passando |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm check` | limpo, 1203 arquivos |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando (nenhum `error.code` novo no diff) |
| `pnpm stack:run pnpm test` (raiz, JDK 21, inclui `test:emulator`) | 14 de 14 tarefas ok, sem cache: runner 220, api 1751, app 1192, `api:test:emulator` 175 |

Sem `--force`. O `pnpm test` da raiz rodou sem cache porque os arquivos de teste novos invalidam o `app:test`.

## Itens "Verificar no `/test`" (revisão, rodadas 1 e 2)

Rodada 1:

1. **Overlay abre e fica aberto: derrubado.** A correção do review (`pushState` só com `{ boardDetail }`) não basta. O Next atualiza o `usePathname` numa transição depois do `pushState`; no primeiro commit do overlay, o efeito de `BoardDetailOverlayProvider.tsx:71` ainda vê o pathname antigo e chama `update(null)`. No browser: a URL vira a do card e nada abre, em modal e em painel (um `MutationObserver` não registrou nenhuma mudança no DOM). Com um patch local (o efeito só fecha quando o pathname muda) o overlay abriu. Patch revertido com `git checkout`; o diff ficou fora do repositório.
2. **Painel não bloqueia o board: confirmado com o patch local.** Sem `[data-slot=sheet-overlay]`, `body` com `pointer-events: auto`; arrastar com o painel aberto abre "Disparar a etapa Análise?" e o painel fica; clicar em outro título troca o conteúdo e um Voltar fecha. A 1440 px o painel (44 rem) cobre os botões de ação dos cards em Tarefas.
3. **Modal: confirmado em parte, com o patch local.** X e Esc fecham; o primeiro Esc é gasto pelo tooltip do seletor de modo e o segundo fecha. O foco não volta ao card (fica no `body`).
4. **"Abrir em página inteira":** confirmado por unit (`<a href>`); o clique de ponta a ponta fica sem medir porque depende do overlay.
5. **Preferência persiste: confirmado** (`localStorage` sobreviveu a vários reloads).
6. **Entradas do overlay: parcial, com patch.** A lista de ciclos abre no painel e o título na tabela do ciclo troca o conteúdo. Busca, Nova tarefa recém-criada e lista de descobertas: 🔒.
7. **Descartar rascunho dentro do overlay fecha o overlay: 🔒** (precisa de overlay e de card em rascunho).
8. **Trocar de card volta à aba Tarefa: 🔒.** O `key` por href foi lido, não medido.
9. **Atividade: confirmado em parte.** Rolada ao fim na página inteira (1183 de 1183) e no modal, claro e escuro, a 390 px sem rolagem horizontal. **Derrubado:** a 1280x700 o campo de comentário fica em y=823, abaixo da dobra, na página inteira.
10. **Aba Pedido e contagens do ciclo: confirmado.** Pedido só em card com pedido; Decisões (2) e Para revisar (1) batem com as listas.
11. **Nova tarefa: confirmado.** O texto reaparece; aviso de anexo ("Os anexos não ficam guardados; o texto sim."); Descartar rascunho limpa a tela e o storage; criar limpa (unit).
12. **Convidar alinhado: confirmado.** `top` igual (299 px) a 800, 1100 e 1440 px, também com erro; a 640 px empilha.
13. **Descoberta: confirmado.** Título é link; com o interruptor ligado e a tarefa em Rascunhos a proposta fica; depois de aprovada ela some e sobra só a mensagem, sem caixa vazia.
14. **Configuração e Credenciais: confirmado.** Menu lateral, `?section=flow` atualizado ao clicar, reload mantém, inválido cai na primeira, `Select` abaixo de `md`, tooltip abre por foco e por mouse nas quatro ajudas.
15. **Overlay com erro de carga: 🔒.** A interface não abre overlay com slug inexistente; exigiria rota interceptada.
16. **Sem "spec" visível e `h1` `sr-only`: confirmado.** As ocorrências visíveis são títulos de card do seed.

Rodada 2:

1. **Faixa do Board entre 768 e 1280 px: derrubado de novo, o defeito persiste.** A 1280 px as ações ficam em 2 linhas (Nova tarefa desce); a 1024 e a 768 px, em 3. A 768 px o seletor Kanban/Lista termina cortado em x=729 e Sincronizar passa da borda do contêiner. A 1440 px as três partes cabem.
2. **Barra superior nas seis seções e no detalhe da descoberta: confirmado** a 1440 e 1100 px (links centrados, ativa marcada). Nome longo do board não foi testado; a 768 px o breadcrumb já encolhe para "B… > sa…".
3. **Menu compacto a 390 px: confirmado.** Clique abre, lista seis itens, ArrowDown duas vezes e Enter vai a Ciclos. **Derrubado (🟢):** nome acessível "Escolher seção do board" contra texto visível "Quadro".
4. **Ctrl/Cmd+K e lupa: 🔒**, não exercitados.
5. **Tooltips de Credenciais por foco e mouse: confirmado.** Texto legível em `max-w-xs`.
6. **Ícones das linhas de runner: 🔒.** Nenhum runner registrado na pilha; cobertos só por teste unitário.
7. **Suíte completa do app: confirmado** (1192 passando).

## Achados

`B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Sev. | Arquivo:linha | Problema |
|---|---|---|
| 🔴 | `B/(components)/BoardDetailOverlayProvider.tsx:71` | O efeito que fecha o overlay compara `overlay.href` com `usePathname()` no primeiro commit, antes de o Next aplicar o novo pathname. Modal e painel nunca aparecem e a URL fica presa no card. Correção sugerida: fechar só quando o pathname mudar para um destino diferente do `href` (guardar o pathname anterior numa ref), como no patch local validado. O caso `it.fails` de `boardDetailOverlayProvider.test.tsx` prende o defeito; quando a correção entrar o Vitest o reprova e ele deve virar `it`. |
| 🟡 | `B/(pages)/[id]/BoardClient.tsx:212` | A grade `md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)]` deixa pouco para a coluna das ações: 2 linhas a 1280 px, 3 a 1024 e 768 px, botão cortado a 768 px. |
| 🟡 | `B/(components)/ActivityPanel.tsx` (altura) | A 1280x700 o campo de comentário fica abaixo da dobra na página inteira. |
| 🟢 | `B/(components)/DetailOverlay.tsx` | Depois de fechar, o foco cai no `body`, não no card de origem; o tooltip do seletor de modo abre sozinho e consome o primeiro Esc. |
| 🟢 | `B/(components)/BoardSectionNav.tsx:81` | `aria-label` do gatilho do menu compacto diferente do texto visível. |

## Testes criados ou estendidos

Faixa barata (Vitest e jsdom, sem processo externo). Nenhum teste da faixa cara: o objeto é UI e nada exige emulador.

| Arquivo | O que prova |
|---|---|
| `boardDetailOverlayProvider.test.tsx` (novo, 6) | `pushState` sem as flags do Next, `replaceState` no segundo `open`, popstate fecha e reabre, mudança de rota fecha, e o caso `it.fails` do defeito 🔴 |
| `detailOverlay.test.tsx` (novo, 6) | painel sem `[data-slot=sheet-overlay]`, modal como diálogo, link de página inteira como `<a>`, corpo por tipo de detalhe, nada em modo página |
| `newSpecDialogDraft.test.tsx` (novo, 7) | restaurar, debounce, botão descartar só com texto, descartar, criar limpa, aviso de anexo ao fechar, sem aviso sem anexo |
| `decidedProposalList.test.tsx` (novo, 5) | título como link, descartada sem link, filtro, mensagem sem `<ul>`, sem interruptor quando as iniciadas são desconhecidas |
| `cardContentTabs.test.tsx` (novo, 2) | aba Pedido só com pedido |
| `activityPanel.test.tsx` (novo, 4) | rolagem ao fim na montagem e na troca de `scrollKey`, rodapé, `sticky` só no `aside` |
| `settingsHelp.test.tsx` (novo, 2) | frase curta, botão de ajuda, texto completo abre por foco |
| `boardSectionNav.test.tsx` (+1) | itens do menu compacto são links e marcam a ativa |
| `scheduledTaskSection.test.tsx` (+1) | descrição curta com botão de ajuda, texto longo oculto |

Nenhuma rota de API foi tocada pelo diff (só `apps/app`, i18n e a prop `showOverlay` do `Sheet`), então não há decisão de rota mockada nem de infra a registrar.

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| `BoardDetailOverlayProvider` | **Fechada** (e revelou o defeito 🔴) |
| `DetailOverlay` | **Fechada** |
| `NewSpecDialog` com rascunho | **Fechada** |
| `DecidedProposalList` | **Fechada** |
| `ActivityPanel` e `CardContentTabs` | **Fechada** |
| `settingsHelp` | **Fechada** |
| Menu compacto: navegação dos itens | **Fechada** (links e ativa por unit; ArrowDown e Enter no browser) |
| `ScheduledTaskTable` com a ajuda | **Fechada** |
| Faixa do `BoardClient` | **Continua aberta** em unit: é layout, só se mede no browser, e o browser derrubou |
| Ícones do `RunnerList` no visual | **Continua aberta**: sem runner na pilha |
| Overlay com erro de carga, Ctrl+K, busca e Nova tarefa abrindo overlay | **Continuam abertas** (dependem de o overlay abrir ou de rota interceptada) |

## Ambiente do e2e

- `pnpm stack:up` reservou app 63678, api 63679, auth 63680, firestore 63681, storage 63683, mais 63682, 63684 e 63685. `pnpm stack:down` liberou as oito, e `lsof` confirmou as cinco principais livres. O `stack:run pnpm test` usou portas próprias e também fechou.
- Login: o formulário de e-mail e senha do emulador só enviou depois da hidratação e por digitação de teclado; `fill` e clique logo após o `open` não disparam nada. Para importar o repositório de exemplo foi preciso o login GitHub do emulador (popup), que concluiu com Playwright; o estado de sessão foi carregado no `agent-browser` com `state load`. As contas existem só no emulador (`qa-melhorias@example.com` pelo popup e as duas do seed). Nenhuma credencial foi gravada em arquivo versionado.
- Screenshots em `test/e2e/` (o `.gitignore` os descarta; o texto acima é a prova). O `agent-board-upload` respondeu `STORAGE_NOT_CONFIGURED` nas doze tentativas, então nenhum print foi para o board. Os prints 03 a 08, 15, 31 e 32 mostram o overlay aberto e foram tirados com o patch local.
- Dados de dev: um board importado, um ciclo, uma descoberta com uma proposta aceita e aprovada, cards movidos pelo executor falso. Tudo no emulador, que morreu com o `stack:down`.
- `apps/api/AGENTS.md` e `apps/app/AGENTS.md` apareceram sem rastreio durante a rodada (gerados pelo servidor de dev, fora do diff da feature); não foram incluídos.

## Fora do escopo ou não medido

Contraste do selo "Sua vez" e dos botões fantasma; nome longo do board na barra; Ctrl+K nas outras seções; `pnpm e2e` (Playwright) não foi rodado.
