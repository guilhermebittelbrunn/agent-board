# Relatório de teste: Fila de runners e ajustes de navegação

Branch `feat/fila-de-runners-hoje-eu` (não protegida). Escopo: `git diff origin/main...HEAD`, 73 arquivos, em
`packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/design-system` e
`packages/internationalization`.

**Veredito: aprovado, com ressalvas abertas.** Depois do retrabalho a fila cabe em 390 px (ver "Re-teste
após o retrabalho 1"). Critérios: 25 ✅, 0 ❌, 9 🔒, em 34 (`test/criterios-aceite.md`). O defeito 2 (slug
no lugar do título do card) segue aberto como continuação.

## Defeitos

| # | severidade | onde | o que |
|---|------------|------|-------|
| 1 | alta (corrigido no retrabalho 1) | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/(components)/RunnerQueueRow.tsx:61-112` | Em 390 px a linha da fila perde a informação principal: o nome encolhe para um caractere ("f", "s"), o selo de status cobre o nome da etapa e, na linha do retry, os botões de mover vão para uma linha própria. O bloco do nome (`min-w-0 flex-1`) é espremido pelos itens que não encolhem (selo de status, link "Abrir", botões). Nos dois temas. A correção é de layout: empilhar nome e etapa em uma linha e mandar selo, "Abrir" e botões para uma segunda linha abaixo de `sm`. É defeito de código, não de ambiente. |
| 2 | média | `RunnerQueueClient.tsx:52-66` | A linha mostra o slug do card ("search-cards") e a chave da etapa ("develop"), não o título do card ("Busca por texto nos cards") nem o nome da coluna ("Executando"). O DTO da fila não carrega o título. A spec pede "nome da tarefa" e "etapa". Quem usa o board pelos títulos vai ler a fila em outro vocabulário. |
| 3 | baixa | testes | A suíte do `pnpm test` do root falhou na primeira tentativa por carga: `helpClient.test.tsx` estourou os 20 s e o `api:test` registrou "Timeout starting forks runner", com os 191 arquivos passando. A segunda tentativa, sem mudança de código, passou inteira. Nenhum teste relacionado ao diff. |

## Cobertura

Comandos, na ordem em que rodaram:

| comando | resultado |
|---------|-----------|
| `pnpm --filter app test` | 223 arquivos, 1996 testes, passam |
| `pnpm --filter api test` | 191 arquivos, 2628 testes, passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passam |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passam (`RUNNER_QUEUE_STALE` está em `apiErrors`) |
| `pnpm --filter app typecheck` | sem erro (rodado depois dos testes novos) |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1618 arquivos, sem erro (depois dos testes novos) |
| `pnpm stack:run pnpm test` (1ª) | falhou por carga: `helpClient` 20 s e timeout de fork do vitest na API |
| `pnpm stack:run pnpm test` (2ª, sem `--force`, cache vazio) | 14 tarefas ok: app 225 arquivos / 1999 testes; api 191 / 2629; `test:emulator` 22 / 215; kanban-contract 890; design-system 174; auth 211; runner 434; sdk 16; e2e 40; os demais passam |

Testes criados por mim (no working tree, sem commit):

- `apps/app/__tests__/useReorderRunnerQueue.test.tsx` (2 testes): o cache mostra a nova ordem antes de o
  salvamento responder, e volta à anterior com alerta quando a API recusa.
- `apps/app/__tests__/boardSettingsLink.test.tsx` (1 teste): a engrenagem aponta para as configurações do
  board dado, com o nome acessível traduzido.
- `apps/api/__tests__/runnerQueueRoutes.test.ts` (+1 teste): 201 ids em `PUT /runners/queue` volta 400
  `VALIDATION_FAILED` e não chama o repositório.

## Decisões de nível de teste

- Os três testes novos são da faixa barata (hook com `QueryClientProvider`, componente isolado, rota com
  `vi.mock`). Nenhum teste da faixa cara foi criado.
- `listQueue` e `reorderQueue` sem teste de emulador: o `test:emulator` existente (22 arquivos) passou, mas
  não exercita essas duas consultas. O que seria provado a mais é a consulta de igualdade e a disputa com o
  claim contra o Firestore real. Os dois métodos rodaram contra o emulador na passada de navegador (leitura da
  fila, reordenação, 409 por conjunto diferente), então a lacuna é de teste automatizado, não de
  comportamento. Fica aberta, prioridade baixa.
- Rotas e módulos tocados sem teste novo: `GET/PUT /runners/queue` já tinha 6 testes de rota com mock
  (401, split waiting/held, 400, 409, caminho feliz); `pickClaimable` e `findExpired` têm casos novos em
  `runnerClaim` e `orchestratorDecide`; o mapper de execução em `runMapper`; o contrato em
  `runnerQueue.test.ts` (88 linhas); `ModeToggle` em `modeToggle.test.tsx`; `NotificationItem` em
  `notificationItem.test.tsx`.

## Verificar no `/test`

1. **View Transition anima mesmo: confirmado.** No kanban cheio, o callback de `startViewTransition` rodou
   por 84 ms e, ao terminar, a classe `dark` já estava trocada. O navegador montou
   `::view-transition-old(root)` e `::view-transition-new(root)` de 180 ms e o grupo de 250 ms. Com
   `prefers-reduced-motion: reduce` emulado, `startViewTransition` não foi chamado e a classe mudou na hora.
2. **Claim pela posição: 🔒.** Exige o runner de dev pegando uma execução. Não foi montado. A lógica passa em
   `runnerClaim` e `runnerQueueTransaction`.
3. **Execução esperando vaga não expira: 🔒.** Exige runner com vaga ocupada e execuções além do prazo. Os
   testes unitários de `decide.ts` e `runner-claim.ts` passam.
4. **`RUNNER_QUEUE_STALE`: confirmado, com ressalva sobre o repro.** Duas abas reordenando não geram o 409,
   porque a API só recusa quando o conjunto de execuções difere, e a última ordem simplesmente vence. O 409
   saiu quando uma execução deixou de esperar runner com a página aberta: o toast mostrou "A fila mudou
   enquanto você reordenava. Ela foi recarregada; tente de novo." e a lista veio sem a execução. O repro do
   `review.md` precisa dessa troca para ser reproduzível.
5. **Arraste nativo: parcial, com 🔒 para o ponteiro real.** Eventos `dragstart/dragover/drop/dragend`
   disparados na página reordenaram, anunciaram "dark-theme agora na posição 1 de 4" e persistiram depois do
   recarregamento. O `agent-browser drag` não inicia o arraste nativo do Chrome (duas tentativas, a ordem não
   mudou), então o arraste com o mouse fica 🔒.
6. **Capa clicável: 🔒.** Nenhum card do seed tem capa, o que impede medir o arraste pela imagem, o Tab e o
   clique.
7. **Notificação no modo escolhido: confirmado para o board aberto.** Janela abriu por cima do kanban,
   Painel abriu o painel, Página abriu a página do card. Outro board, Ctrl+clique e celular: 🔒 (um board só
   no emulador, e Ctrl+clique e celular não foram tentados).
8. **Ícone de notificação acessível: confirmado.** Os ícones saem com `role="img"` e `aria-label` ("Tarefa,
   informação", "Runner, alerta", "Tarefa, crítico", "Descoberta, informação", "Ciclo, informação"); nenhum
   com `aria-hidden`.
9. **Redirects e engrenagem: confirmado**, com um item 🔒. `/boards/<id>/credentials` e `?section=runners`
   caem em `settings?section=runners`; `credentials?section=scheduled` cai em `settings?section=scheduled`.
   "Meus boards" não tem engrenagem e o menu do perfil não tem "Configuração". O item "Configuração" do menu
   do perfil dentro de um board não foi aberto.
10. **Itens abertos do handoff:**
    - Item 1 (fila com itens reais): confirmado, com a ressalva do defeito 2.
    - Item 3 (`aria-live` ouvido): 🔒, o texto chega à região viva mas não foi ouvido.
    - Item 7 (contraste de `text-signal`): confirmado, 5,51 no claro e 6,74 no escuro, medidos sobre o
      fundo composto.
    - Item 10 ("Mudanças" acima de "Atividade"): confirmado nos três modos, e o recolher da janela esconde
      as duas.
    - Item 12 (menu do celular): confirmado, a engrenagem aparece só dentro do board; "Ver fila" está no
      popover do contador, que mora na seção "Sua conta" do menu.

## Evidências do navegador

Pilha própria: `STACK_APP_URL` na porta 51134, API na 51135, emulador do Auth na 51136, Firestore na 51137
e Storage na 51139 (as portas 51138, 51140 e 51141 também foram reservadas). Login pelo botão do GitHub do
emulador com a conta `qa-fila@example.com`; nenhuma senha foi usada. Board `sample-app` importado do GitHub
falso do emulador.

Para ter execuções esperando runner sem runner online, criei cinco documentos `run` direto no emulador
(quatro com `executor: local` e `runnerId: null`, uma em `queued`; uma das locais com `notBefore` daqui a 10
minutos), e quatro documentos `notification` (runner_offline, stage_failed, discovery_finished, cycle_finished). O picker de "Runner local" só aparece
com runner online, e o `Automático` cai no executor falso do emulador. Os dados morreram com o `stack:down`.

O que a tela mostrou:

- **Fila vazia (escuro):** título "Fila", descrição, bloco tracejado com "Nada esperando runner" e a
  explicação de quando uma execução aparece.
- **Fila com itens (claro e escuro):** quatro linhas numeradas, alça de arraste, nome, etapa, selo do board,
  selo de status ("Esperando runner" em azul, "Nova tentativa às 12:34" em âmbar), "Abrir" e setas; o grupo
  "Retidas pelo limite da coluna" com um item sem número, sem alça e sem setas e o selo "Na fila da coluna".
  Primeira seta de cima e última de baixo desabilitadas.
- **Teclado:** três cliques em "Mover fork-cleanup para cima" levaram a linha da posição 4 para a 1; o
  `aria-live` trouxe "fork-cleanup agora na posição 3 de 4." e depois "…na posição 1 de 4."
- **409:** descrito no item 4 acima.
- **Configuração (escuro):** nove seções no menu lateral; "Runners" abre "Runners locais" e a URL ganha
  `?section=runners`.
- **Popover de runners:** fora do board só "Ver fila"; dentro, "Ver fila" e "Runners deste board".
- **Menu do celular dentro do board (claro):** as quatro seções, mais, na seção "Sua conta", contador de
  runners, sino com 3 não lidas, engrenagem, tema e menu do perfil.
- **Notificações (claro):** quatro linhas com ícone por origem, cor por nível, título e texto; a lista
  rolável corta o último texto, como esperado.
- **Detalhe em janela e painel (claro):** sem "Abrir em página inteira"; três botões de modo, setas e
  fechar; "Mudanças" recolhida logo acima de "Atividade".

Prints em `docs/features/fila-de-runners-hoje-eu/test/e2e/` (01 a 22; o `.gitignore` os descarta). Doze
foram enviados ao board com `agent-board-upload`, todos aceitos: fila vazia (escuro), fila com itens
(escuro e claro), fila no celular (claro e escuro), Configuração e Configuração > Runners (escuro), menu do
celular dentro do board (claro), notificação abrindo a janela e o painel (claro) e notificações com os
ícones por origem (claro e escuro). O limite é de 12 por execução, então não subiu o popover nem o board.

## Qualidade visual (Impeccable)

Passada de `critique` e `audit` sobre fila, Configuração, popover, menu do celular, notificações e
detalhe. Não rodei `impeccable detect` nem `sloplint`: a leitura foi pela tela e pelas medidas do
navegador.

| dimensão | nota (0 a 4) | observação |
|----------|--------------|------------|
| acessibilidade | 3 | `ol` rotulada, botões de mover com nome, `aria-live` presente, ícones com nome acessível, contraste dos ícones acima de 4,5:1; o anúncio não foi ouvido |
| tema claro e escuro | 4 | fila, selos e ícones legíveis nos dois temas |
| responsivo | 1 | a linha da fila quebra em 390 px (defeito 1) |
| anti-padrões | 3 | linhas densas e consistentes com o board; sem gradiente nem decoração |
| estados | 3 | vazio, itens, retida e 409 vistos; o erro de carga não |

Achados, além do defeito alto 1 e da média 2:

- **Médio, fila em desktop:** o selo "Nova tentativa às 12:34" mostra só a hora; passando da meia-noite a
  pessoa não sabe o dia. `RunnerQueueClient.tsx:61` (`formatTime`).
- **Baixo, Configuração > Runners:** a coluna de conteúdo ocupa só ~770 px de 1440 e deixa uma faixa vazia à
  direita; segue o `width="narrow"` do `Container`. Sem ação.
- **Baixo, detalhe em janela:** o botão "Recolher histórico" fica sobre o canto da caixa "Mudanças"
  (`DetailHistoryAside`), cobrindo parte do título à esquerda. Visto no claro.
- **Baixo, notificação:** o texto de `runner_offline` termina com reticências no meio de uma instrução
  ("Suba runner-qa com…"); o corte vem do `line-clamp` do item.

## Ambiente do e2e

`pnpm stack:up` reservou as portas 51134 (app), 51135 (API), 51136 (Auth), 51137 (Firestore), 51139 (Storage)
e mais 51138, 51140 e 51141. `pnpm stack:down` imprimiu "pilha derrubada; portas 51134, 51135, 51136, 51137,
51138, 51139, 51140, 51141 liberadas", e conferi com `lsof` que 51134 a 51137 e 51139 não respondiam. As duas
rodadas de `pnpm stack:run pnpm test` liberaram as portas delas no fim. Java 21 pelo `JAVA_HOME` do Homebrew;
o `java -version` padrão da máquina é o 17.

## Lacunas herdadas

| lacuna | veredito |
|--------|----------|
| Sem teste de emulador para `listQueue`/`reorderQueue` | **continua aberta**; a navegação exercitou as duas contra o emulador, mas sem teste automatizado |
| Sem teste de `BoardRunnersSection`, `BoardSettingsLink` e item "Configuração" do `ProfileDropdown` | **parcial**: `BoardSettingsLink` fechada com teste novo; `BoardRunnersSection` e o item do `ProfileDropdown` continuam abertos (a seção foi vista na tela, o item dentro do board não) |
| `useReorderRunnerQueue` sem teste de hook | **fechada** (2 testes novos) |
| Sem teste para reordenação recusada acima de 200 ids | **fechada** (1 teste novo) |
| Teto de 200 ids contra fila sem teto | **continua aberta** (revisão: caso raro, sem ação) |

## O que falta testar

- Arraste com ponteiro real, leitor de tela, claim com runner de verdade e prazo de execução esperando vaga:
  roteiro manual no fim de `test/criterios-aceite.md`.
- Capa clicável (precisa de card com imagem), notificação de outro board, Ctrl+clique, celular e o item
  "Configuração" do menu do perfil dentro de um board.
- Descoberta e auditoria na fila: só por teste de componente.
- Estado de erro da fila.

## Estado de dev alterado

Só o emulador, que o `stack:down` apagou. Nenhum dado de projeto Firebase real, nenhuma conta nova no
projeto de dev, nada a acrescentar em `docs/PRE-PRODUCTION.md`. Nenhuma credencial foi gravada neste
arquivo. Arquivos novos no working tree: os três testes acima.

## Re-teste após o retrabalho 1

Commits novos conferidos: `cdeca787` e `d9e3569e` (linha empilhada abaixo de `sm`, setas à direita) e
`d32e0943` (teto do teste vem do contrato).

- `pnpm stack:run pnpm test` (cache vazio): 14 tarefas ok. app 225 arquivos / 1999 testes; api 191 / 2629;
  `test:emulator` 22 / 215. Sem a falha de carga da rodada anterior.
- Navegador, pilha própria (app 57541, API 57542, Auth 57543, Firestore 57544, Storage 57546; todas
  liberadas pelo `stack:down`). Login pelo popup do GitHub do emulador, board `sample-app` importado, quatro
  execuções criadas direto no emulador (duas esperando runner, uma com retry daqui a 10 min, uma retida).
  O orquestrador encerra execuções sem runner depois da carência, então a maioria das medições pegou só uma
  linha; a primeira carga em 390 px claro pegou duas.
- **Defeito 1: corrigido.** Em 390 px claro: linha de 108 px, nome de 268 px (slug longo truncado com
  reticências), selo e "Abrir" na segunda faixa, setas à direita em x 297 a 361. A linha do retry
  ("Nova tentativa às 13:21") também ficou em duas faixas. `scrollWidth` 390 em 390 px claro e escuro.
  Em 640 px a linha tem 68 px e o `scrollWidth` é 640; em 1440 px, 54 px e 1440, tudo numa faixa.
- Item de verificação 1 da re-revisão: confirmado para `waiting` e `retry`. `usage_hold`, o anúncio do
  `aria-live` e o arraste por eventos em 390 px não foram refeitos (🔒): `ordering` e os handlers continuam
  no `li`, sem mudança.
- Prints em `test/e2e/` (30 a 33); os dois de 390 px foram enviados ao board.
- Estado de dev alterado: só o emulador, derrubado.
