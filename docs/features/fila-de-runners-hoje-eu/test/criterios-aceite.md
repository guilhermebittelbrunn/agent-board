# Critérios de Aceite (Checklist)

Status por critério: ✅ confirmado, ❌ falhou, 🔒 não verificado (a razão está no texto). O meio de cada
verificação está no `test/report.md`.

## Fila de runners

- [x] **Link para a fila no contador de runners** — ✅
  O popover do contador de runners mostra "Ver fila" em qualquer tela, dentro ou fora de um board, e leva a
  `/runners/queue`. No celular o contador vive na seção "Sua conta" do menu, e o mesmo popover abre dali.

- [x] **Cada execução aparece com posição, nome, etapa, board, status e link** — ✅
  Com quatro execuções locais esperando, a tela mostrou a posição (1 a 4), o nome, a etapa, o selo
  "No board sample-app", o status ("Esperando runner" ou "Nova tentativa às 12:34") e o link "Abrir". O nome
  é o slug do card e a etapa é a chave (`develop`), não o título e o nome da coluna (ver achado médio no
  relatório). Descoberta e auditoria usam o rótulo do tipo; esse caminho não foi percorrido na tela (sem
  dado de descoberta no seed), só nos testes de componente.

- [x] **Grupo separado e só leitura para as retidas pelo limite da coluna** — ✅
  Uma execução em `queued` aparece sob "Retidas pelo limite da coluna", sem número, sem alça e sem botões de
  mover, com o selo "Na fila da coluna". Ela não entra na lista reordenável. Quando a coluna liberar, a
  execução passa a esperar runner e entra no fim da fila.

- [x] **Arrastar uma linha grava a ordem na API** — ✅ (eventos de arraste sintéticos)
  Ao soltar a linha 4 sobre a 1, a ordem mudou na hora, o anúncio dizia "dark-theme agora na posição 1 de 4"
  e a ordem continuou igual depois de recarregar. O ponteiro real arrastando não foi medido: o agent-browser
  não dispara o arraste nativo do Chrome. Veja o critério seguinte.

- [ ] **Arraste com o ponteiro do mouse, em navegador de verdade** — 🔒
  O `agent-browser drag` não iniciou o `dragstart` nativo (a ordem não mudou nas duas tentativas), e isso é
  limite da ferramenta, não do código: os mesmos handlers reagem aos eventos disparados à mão. Precisa de
  uma pessoa arrastando uma linha para o topo e recarregando a página.

- [x] **Alternativa por teclado e anúncio da nova posição** — ✅
  Os botões "Mover X para cima" e "Mover X para baixo" reordenam (fork-cleanup foi da posição 4 para a 1 em
  três cliques) e o primeiro e o último têm o botão da borda desabilitado. A região `aria-live="polite"`
  recebe "fork-cleanup agora na posição 3 de 4." a cada passo. Ouvir isso num leitor de tela é o critério
  seguinte.

- [ ] **Anúncio de posição ouvido num leitor de tela** — 🔒
  O texto chega na região viva, mas ninguém ouviu o resultado com VoiceOver ou NVDA. Fica como roteiro
  manual.

- [x] **Tarefa nova entra no fim da fila** — ✅ (teste unitário)
  A chave de ordem de uma execução sem posição vai depois de todas as que têm (`compareRunnerQueue`,
  `rerankRunnerQueue`). Coberto em `packages/kanban-contract/__tests__/runnerQueue.test.ts`; não foi
  disparada uma execução nova pela tela, porque no emulador sem runner online o picker de "Runner local"
  não aparece.

- [x] **Retentativa futura e limite do Claude mantêm posição e mostram o status** — ✅
  A execução com `notBefore` daqui a 10 minutos ficou na posição em que estava e mostrou "Nova tentativa às
  12:34" em âmbar, sem perder lugar ao reordenar as outras. O fato de só ser pega quando a hora chega é
  regra do claim, coberta por teste unitário (ver critério do claim).

- [ ] **O próximo runner livre pega a primeira da fila que pode rodar** — 🔒
  Precisa de um runner de verdade pegando uma execução. `pickClaimable` ordenando por posição, o filtro de
  tipo e a continuação presa a um runner passam nos testes unitários e de transação (`runnerClaim`,
  `runnerQueueTransaction`), mas ninguém subiu o runner de dev e viu qual execução ele pegou.

- [ ] **Execução esperando vaga não expira e recebe o prazo inteiro ao ser pega** — 🔒
  A regra mudou em `decide.ts` (`findExpired` ignora execução local sem runner) e em `runner-claim.ts`
  (`claimDeadline`). Os testes unitários passam, mas o repro pede um runner com uma vaga ocupada e duas
  execuções passando do prazo da etapa; não foi montado.

- [x] **Reordenação recusada: sem sessão, id alheio, id que já saiu, lista inválida** — ✅
  `PUT /runners/queue` responde 401 sem sessão, 400 `VALIDATION_FAILED` para lista vazia, repetida ou com
  mais de 200 ids, e 409 `RUNNER_QUEUE_STALE` quando o conjunto difere do que espera runner (inclui id de
  outra pessoa, sem revelar se existe). Na tela, uma execução encerrada com a página aberta fez o próximo
  clique devolver o toast "A fila mudou enquanto você reordenava. Ela foi recarregada; tente de novo.", a
  lista veio sem a execução encerrada e a ordem anterior ficou.

- [x] **A ordem vale em todas as abas e dispositivos** — ✅
  A ordem fica na execução (`queueRank`), então recarregar a página, que abre uma sessão nova do React Query,
  mostrou a ordem gravada. O polling de 15 s está no código (`POLL_MS`) e no `refetchInterval`; não foi
  esperado um ciclo de polling entre duas abas.

- [x] **Estado vazio da fila** — ✅
  Sem execução esperando, a tela mostra "Nada esperando runner" e explica quando uma execução aparece.

- [ ] **Estado de erro ao carregar a fila** — 🔒
  A rota abortada no navegador não derrubou a tela, porque a primeira carga vem do prefetch no servidor e
  não de uma requisição do cliente. O ramo `loadError` existe no código; ninguém o viu renderizado.

- [x] **Fila legível no celular (390 px), nos dois temas** — ✅
  Re-medido depois do retrabalho. Em 390 px a linha tem duas faixas: alça, posição, nome (268 px para um
  slug longo, truncado com reticências), etapa e board em cima; selo de status, "Abrir" e as setas embaixo,
  com as setas à direita (x 297 a 361). A linha do retry também ficou em duas faixas, sem terceira. Sem
  rolagem horizontal (`scrollWidth` 390 em claro e escuro, 640 e 1440). Em 640 px e 1440 px a linha é uma só.

## Configuração, navegação e menu

- [x] **Configuração com as seções Runners e Tarefas agendadas** — ✅
  O menu lateral da Configuração lista Arquivo do board, Etapas, Fluxo, Ciclo e agenda, Descoberta, Membros,
  Runners, Tarefas agendadas e Atividade. "Runners" mostra "Runners locais" com o passo a passo de
  instalação; "Tarefas agendadas" mostra a tabela "Nuvem: tarefas agendadas por etapa".

- [x] **A barra de seções do board não tem Configuração nem Minhas credenciais** — ✅
  No desktop a barra mostra Quadro, Ciclos, Descobertas e Números; no menu do celular, as mesmas quatro.

- [x] **Engrenagem dentro do board, e nunca fora** — ✅
  Dentro do board há o link "Configuração do board" ao lado do sino, no desktop e no menu do celular, e
  ele leva a `/boards/<id>/settings`. Em "Meus boards" e em "Fila" não há engrenagem.

- [ ] **Item "Configuração" no menu do usuário só dentro de um board** — 🔒
  Fora do board, o menu do perfil lista Perfil, Preferências, Ajuda e Sair, sem "Configuração" (medido).
  Dentro do board, a presença do item não foi aberta na tela; o código só o renderiza com `boardId`.

- [x] **Link do popover de runners para a Configuração** — ✅
  Dentro do board o popover tem "Ver fila" e "Runners deste board" (`.../settings?section=runners`). Em
  "Meus boards" tem só "Ver fila".

- [x] **Endereços antigos de Minhas credenciais** — ✅
  `/boards/<id>/credentials` e `?section=runners` caem em `settings?section=runners`;
  `credentials?section=scheduled` cai em `settings?section=scheduled`, e a aba "Tarefas agendadas" abre
  marcada.

## Detalhe do card e notificações

- [x] **Notificação do board aberto abre no modo escolhido** — ✅
  Com o modo Janela, clicar numa notificação de `pr_opened` do card `dark-theme` abriu a janela sobre o
  kanban. Com o modo Painel, abriu o painel lateral. Com o modo Página, o clique levou à página do card.
  A URL passa a ser a do card nos dois modos de sobreposição.

- [ ] **Notificação de outro board, Ctrl+clique e celular** — 🔒
  O emulador permite um board só (`sample-app`), então não há "outro board". Ctrl+clique e o caso do celular
  não foram percorridos; o comportamento está nos testes de `notificationItem` e `detailOverlay`.

- [ ] **Capa do card abre o card, sem virar foco de teclado, e o arraste continua** — 🔒
  Nenhum card do seed tem capa (a imagem vem de um upload de etapa), então o `Link` da capa não existe na
  tela. Os testes de `boardCardItem` cobrem o `href`, o `tabIndex={-1}` e o `draggable={false}`, mas o
  risco apontado na revisão (a `<img>` iniciar o arraste nativo de imagem) segue sem medida.

- [x] **Sem "Abrir em página inteira" na janela e no painel** — ✅
  O cabeçalho da janela e o do painel têm só os três botões de modo (Página inteira, Janela, Painel) mais
  as setas de navegação e fechar. Não existe botão ou link com o texto "Abrir em página inteira".

- [x] **"Mudanças" logo acima de "Atividade", nos três modos** — ✅
  Na janela, "Mudanças" ficou em y=221 e "Atividade" em y=287, na mesma coluna. No painel, 1354 e 1412. Na
  página, 210 e 268, também na mesma coluna lateral. Na janela, "Recolher histórico" escondeu as duas.

- [x] **Troca de tema anima com a View Transition API** — ✅
  No kanban, o callback de `startViewTransition` terminou em 84 ms com a classe `dark` já trocada, e o
  navegador montou as animações `::view-transition-old(root)` e `::view-transition-new(root)` de 180 ms.

- [x] **Troca instantânea com redução de movimento** — ✅
  Com `prefers-reduced-motion: reduce` emulado, o clique no botão de tema não chamou `startViewTransition` e
  a classe `dark` mudou na hora.

- [ ] **Troca instantânea em navegador sem a API** — 🔒
  O Chrome do teste tem a API. O ramo de fallback existe em `mode-toggle.tsx` e o teste do `ModeToggle`
  (9 testes) o cobre.

- [x] **Ícone de notificação diz a origem e a cor diz o nível** — ✅
  `runner_offline` mostrou o ícone de runner em âmbar ("Runner, alerta"), `stage_failed` o de tarefa em
  vermelho ("Tarefa, crítico"), `discovery_finished` o de descoberta em azul ("Descoberta, informação"),
  `cycle_finished` o de ciclo em azul ("Ciclo, informação") e `pr_opened` o de tarefa em azul. Nenhum ícone
  saiu com `aria-hidden`, e o nome acessível junta origem e nível.

- [x] **Contraste do ícone nos dois temas** — ✅
  Razão medida contra o fundo composto: de 5,51 a 5,98 no claro e de 5,90 a 8,97 no escuro, todas acima de
  4,5:1.

## Transversais

- [x] **Tema claro e escuro nas telas tocadas** — ✅
  Fila (vazia e com itens), Configuração, popover, notificações e detalhe foram vistos nos dois temas, com
  exceção do detalhe em janela/painel, visto só no claro.

- [x] **Autorização da rota de fila** — ✅
  `GET` e `PUT /runners/queue` exigem sessão (401 sem ela) e leem só as execuções que a pessoa disparou
  (`triggeredBy.userId`). Coberto pelos 7 testes de `runnerQueueRoutes.test.ts`.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre pelo botão do GitHub do emulador e importe
`sample-app`.

1. **Fila com itens.** Suba um runner de dev, registre-o, deixe-o ocupado ou parado e dispare três etapas em
   "Runner local". Abra `/pt-br/runners/queue`. Esperado: três linhas numeradas com o status "Esperando
   runner".
2. **Arraste real.** Arraste a última linha para o topo com o mouse e recarregue. Esperado: a ordem fica.
3. **Teclado e leitor de tela.** Com VoiceOver ligado, Tab até "Mover X para cima" e acione. Esperado: o
   leitor fala "X agora na posição N de M".
4. **Claim pela posição.** Com a ordem trocada, inicie o runner. Esperado: ele pega a execução do topo.
5. **Sem expirar.** Com um runner de 1 vaga ocupada e duas execuções além do prazo da etapa, espere a vaga
   abrir. Esperado: nenhuma termina com `timeout` e a seguinte começa com o prazo cheio.
6. **Duas abas.** Abra a fila em duas abas, deixe uma execução ser pega na primeira e reordene na segunda
   antes do polling. Esperado: toast de "A fila mudou…" e lista recarregada.
7. **Celular.** Abra a fila em 390 px. Esperado (depois da correção): nome, etapa, status e botões legíveis,
   sem sobreposição.
8. **Capa.** Num card com imagem, Tab pelo quadro, arraste o card pela capa e clique nela. Esperado: Tab não
   para na capa, o arraste move o card, o clique abre no modo escolhido.
9. **Notificação.** Com modo Janela, clique numa notificação do board aberto (abre por cima), de outro board
   (abre a página), com Ctrl+clique (nova aba) e no celular (página).
10. **Menu do perfil dentro do board.** Abra o menu do usuário e confira o item "Configuração".
