# Critérios de Aceite (Checklist)

Legenda do status ao fim de cada parágrafo: ✅ passou, ❌ falhou, 🔒 não verificado (e por quê). O meio usado
(unit, rota, e2e) vem entre parênteses. Caixa marcada = ✅.

Terceira rodada de `/test`, depois da correção do timer de "Seguir sem adaptar". Os critérios que as rodadas
anteriores mediram e que a correção não tocou guardam o resultado antigo, marcado "(rodada anterior)".

- [x] **Link inválido, repositório sem acesso, App ausente e papel baixo mostram respostas distintas**
  `GET /boards/setup/verify` responde `VALIDATION_FAILED` (400) para um texto que não é `owner/nome`,
  `installation: "missing"` com `installUrl` quando o App não está no repositório, `REPO_SETUP_ROLE_TOO_LOW` (403)
  para papel `write` e `GITHUB_REPOSITORY_NOT_ACCESSIBLE` (404) para quem não tem acesso. No wizard,
  `agent-board-demo/inexistente` mostra "O GitHub App ainda não está neste repositório" e o link "Instalar o App",
  cujo destino é `https://github.com/apps/<slug>/installations/new?state=agent-board-demo%2Finexistente`. O texto
  `foo` não gera mensagem de sucesso: a dica "Cole o link do repositório no GitHub ou escreva dono/repositorio."
  continua na tela. ✅ (rota; e2e)

- [ ] **A volta do GitHub pela Setup URL retoma o repositório certo**
  O wizard lê o `state` e abre a aba "Colar link" com o repositório. Só o `installUrl` é coberto por teste; a volta
  pela Setup URL exige instalar o App no GitHub real. 🔒

- [x] **Repositório sem `board.yml` mostra detecção, formulário e prévia, e o YAML gerado é válido**
  `agent-board-demo/no-kanban` abre "Preparar o repositório", oito itens "Não encontrado", o selo "Preset
  agent-board generic/v1.0.0", o formulário e as abas `board.yml`, Skills, Arquivos (4) e Colunas com o selo
  "Válido". Rodapé "6 novos · 0 com seção adicionada · 0 mantidos". Em claro e escuro, 1440 px. ✅ (e2e;
  `repoSetupStep.test.tsx`; `repoSetupRoutes.test.ts`)

- [x] **Repositório que já tem `board.yml` segue o fluxo de antes, sem preparo**
  Detecção `ready` com `setupId: null`; `POST /boards/setup` recusa com `REPO_SETUP_ALREADY_CONFIGURED` (409).
  `sample-app` abre direto a leitura do `board.yml`, com colunas, regras e "Criar board". ✅ (rota; e2e)

- [ ] **Arquivo existente não é sobrescrito sem escolha; comando existente só ganha a seção; skill existente fica igual**
  A regra vive em `planSetupFiles` e o contrato tem teste, mas o fake não cria arquivo existente do manifesto, então
  a aba Arquivos só foi vista com quatro arquivos novos. `RepoSetupFileList` com arquivo existente segue sem teste.
  🔒 (rodada anterior, sem fixture)

- [x] **A PR sai em rascunho na `chore/agent-board-setup` e o andamento chega a "pronta para o merge"**
  Com a adaptação desligada ou depois de "Seguir sem adaptar", o andamento chega a "A PR está pronta para o merge"
  em menos de 15 s, com "Ver PR no GitHub" e "Fazer merge". O link é `<a href=".../pull/8424" target="_blank"
  rel="noopener noreferrer">`. ✅ no fake (e2e); 🔒 contra o GitHub real (blobs, ritmo de 750 ms, limite secundário).

- [ ] **Skill que não baixa impede a PR e aparece pelo nome**
  O fake não falha o download de uma skill e o `setup-writer` segue sem teste. 🔒 (lacuna aberta)

- [ ] **A PR só sai de rascunho com a checagem de referências aprovada**
  `skillRefs.test.ts` cobre a checagem, e o fake chegou a `ready`. A conversão do rascunho e o caminho
  `check_failed` não foram inspecionados. 🔒

- [x] **Recarregar a página volta ao andamento do preparo, não ao formulário**
  `ready` e `adapting` voltam ao andamento depois do F5 (medido de novo: em `adapting`, o F5 mostra o aviso e o
  botão). `merged` volta ao formulário. `writing` com retomada de `skillsDone` 🔒 (a escrita no fake termina em
  segundos). ✅ (e2e; `repoSetupStepResume.test.tsx`; `repoSetupRoutes.test.ts`)

- [ ] **Merge pelo board avança o wizard e o passo 3 cria o board**
  O merge funciona e o botão vira "Continuar para criar o board". O clique não sai da tela porque o fake não copia a
  árvore da branch para a base, e a detecção continua `needs_setup`. 🔒 (exige GitHub real ou um fake que aplique o
  merge). A parte "depois de `ready`" foi medida em `sample-app`: ver os dois critérios do passo 3 abaixo.

- [x] **Maintain num repositório com `board.yml` vê o aviso de admin, com link e botão de copiar, sem chamar a prévia**
  Com `qa-maintainer` em `sample-app`: título "Criar o board", subtítulo "O repositório está pronto. Quem cria o
  board precisa ser admin no GitHub.", passo 3 ativo no indicador (os passos 1 e 2 com marca de feito; "Passo 3 de 3"
  em 390 px), alerta "Um admin precisa criar o board" com o texto "Você é maintain neste repositório, e só um admin
  cria o board. Envie este link para um admin do repositório.", o link
  `<origem>/pt-br/boards/new?repository=agent-board-demo%2Fsample-app` e o botão "Copiar link", que trocou o rótulo
  para "Link copiado". A aba de rede mostrou só `detection` e `verify`, nenhum `GET /boards/preview`. Claro, escuro
  e 390 px sem rolagem horizontal. ✅ (e2e; `newBoardClientAdminRequired.test.tsx`)

- [x] **Maintain com a detecção em erro vê a resposta da API, não o aviso de admin**
  Com a chamada de `detection` abortada na rede, a tela ficou em "Ler o board.yml", o passo 2 ativo, chamou
  `GET /boards/preview` e mostrou "Só quem é admin no repositório do GitHub pode criar ou recarregar o board.
  (Código do erro: <uuid>)". ✅ (e2e; teste de `NewBoardClient`). O sufixo com UUID continua sem ajudar quem lê.

- [x] **Maintain num repositório que já tem board não recebe o pedido de admin**
  O ramo mostra `wizard.readConfig.alreadyHasBoard`. ✅ (`newBoardClientAdminRequired.test.tsx`); não percorrido no
  browser.

- [ ] **Maintain sem `board.yml` prepara, faz o merge e, depois de "Continuar", cai no aviso**
  O preparo e o merge de maintain foram vistos na rodada anterior. A volta para a detecção `ready` exige que o merge
  copie os arquivos para a base, o que o fake não faz. 🔒

- [x] **Admin com link recebido do maintainer abre a prévia e "Criar board"; o board é criado**
  Com a conta admin em `sample-app`: colunas (Tarefas, Análise, Executando, Revisando, Testando, Aguardando PR,
  Concluído), regras e "Criar board". O clique levou a `/pt-br/boards/agent-board-demo--sample-app`. ✅ (e2e). Nota de
  UX: nessa tela o indicador diz "Passo 2 de 3" (e "Ler o board.yml" ativo) no momento de criar. O passo 3 só existe
  para o maintain.

- [x] **Maintain e admin são tratados pela API conforme o papel efetivo**
  `verify` devolve `canCreateBoard` verdadeiro para admin e falso para maintain; `write` leva a
  `REPO_SETUP_ROLE_TOO_LOW`; `none` leva a `GITHUB_REPOSITORY_NOT_ACCESSIBLE` (404). ✅ (rota)

- [x] **Preparo repetido e preparo desconhecido respondem com `error.code` estável**
  `REPO_SETUP_IN_PROGRESS` (409), `REPO_SETUP_NOT_FOUND` (404), `REPO_SETUP_NOT_READY` (409). ✅ (rota)

- [x] **Reabrir o preparo com a branch já existente falha com `REPO_SETUP_BRANCH_EXISTS`**
  Medido na rodada anterior no e2e: "A branch chore/agent-board-setup já existe no repositório…" com "Tentar de
  novo" e "Voltar ao formulário". ✅ (rodada anterior)

- [x] **Retry, merge e "Seguir sem adaptar" respeitam o estado do preparo**
  `retry` só em `failed` e `check_failed`; `skip-adaptation` só em `adapting` ou falha de adaptação; `merge` só em
  `ready`. ✅ (rota)

- [x] **PR de preparo fechada ou mesclada no GitHub atualiza o preparo pelo webhook**
  ✅ (unit, `setupWebhook.test.ts`); 🔒 com assinatura real do GitHub.

- [ ] **Adaptação com runner local entra em `adapting` e o runner pega o job**
  Nenhum runner de pé no e2e (o cabeçalho mostrou "Nenhum runner online"). Claim, job e ferramentas têm teste de
  unidade. 🔒 (percurso com runner real)

- [x] **Sem runner, o aviso e "Seguir sem adaptar" aparecem sozinhos depois de 2 min, e o clique leva a "pronta para o merge"**
  Com a adaptação ligada e nenhum runner de pé, a tela ficou em "Adaptando o pipeline ao repositório" sem recarregar.
  O run tinha `queuedAt` 16:13:31.078Z (lido no emulador do Firestore), então o prazo era 16:15:31.078Z. Um
  `MutationObserver` na página registrou o texto "Seguir sem adaptar" às 16:15:31.098Z, 20 ms depois do prazo, na
  mesma aba, sem F5 (a variável `window.__t0` criada antes continuou viva). A tela mostrou "Nenhum runner seu pegou a
  adaptação. Ligue o runner nesta máquina ou siga sem adaptar: o pipeline fica como veio do preset." com "Ver PR no
  GitHub" e "Seguir sem adaptar". O clique levou a "A PR está pronta para o merge" e "Fazer merge" em menos de 12 s.
  ✅ (e2e; `repoSetupProgress.test.tsx`, teste de deriva)

- [x] **O timer do aviso não dispara se um runner pega o run antes do prazo, e é limpo**
  Com `claimed` virando `true` antes dos 2 min, o botão não aparece nem depois de 3 min, e `vi.getTimerCount()` cai de
  1 para 0 depois da nova renderização. ✅ (unit, `repoSetupProgress.test.tsx`)

- [x] **Data de fila inválida não reagenda o timer sem fim**
  Com `queuedAt: "not-a-date"`, depois de 1 min de relógio falso não sobra timer pendente e o aviso não aparece.
  ✅ (unit, `repoSetupProgress.test.tsx`)

- [ ] **Sem `BOARD_PRESET_REF`, o wizard funciona como hoje e a API responde com `error.code`**
  A API responde `REPO_SETUP_PRESET_NOT_CONFIGURED` (503) na detecção e no `POST` (rota). O aviso `unavailable` só
  com `board.yml` ausente não foi percorrido no browser (a pilha sobe com a variável). 🔒 (UI)

- [x] **Layout, temas e acessibilidade do passo 2, do andamento e do aviso de maintain**
  Em 1440 px, formulário e prévia lado a lado, com barra fixa; em 390 px tudo empilha e `scrollWidth` = 390. Claro e
  escuro legíveis nas duas larguras. O link de repassar fica numa linha rolável e focusable (em 390 px aparece
  cortado, com o botão de copiar ao lado). Nesta rodada, a tela de andamento com o aviso sem runner foi vista em escuro e claro a 1280 px e em claro a 390 px (`scrollWidth` igual à largura da janela, botões lado a lado). Contraste não medido por ferramenta. ✅ (e2e)

## Roteiro de teste manual

Ambiente: `pnpm stack:up` com `GITHUB_APP_SLUG` e `BOARD_PRESET_REF=generic/v1.0.0` no `apps/api/.env.example`
(deixe-os vazios de volta depois), cliente fake do GitHub e emulador do Auth. Entrar por "Entrar com GitHub": no
popup do emulador, "Add new account", e-mail qualquer e "Screen name" `qa-admin` (admin) ou `qa-maintainer`
(maintain). Se o clique em "Sign in with Github.com" não fechar o popup no `agent-browser`, dispare-o por
`document.querySelector('#sign-in').click()`.

1. Como `qa-admin`, abrir `/pt-br/boards/new`, aba "Colar link": `foo` não mostra sucesso;
   `agent-board-demo/inexistente` mostra "O GitHub App ainda não está neste repositório" e "Instalar o App".
2. Abrir `?repository=agent-board-demo/no-kanban`. Esperado: "Preparar o repositório", oito itens "Não encontrado",
   selo "Válido", rodapé "6 novos · 0 com seção adicionada · 0 mantidos".
3. Com "Adaptar à stack lendo o código" ligado, "Abrir PR de preparo". Esperado: "Adaptando o pipeline ao
   repositório". **Não recarregue.** Passados 2 min do `queuedAt`, o aviso "Nenhum runner seu pegou a adaptação…" e
   "Seguir sem adaptar" aparecem sozinhos (medido: 20 ms depois do prazo).
4. Clicar "Seguir sem adaptar": em até 15 s, "A PR está pronta para o merge". "Ver PR no GitHub" abre em nova aba.
5. "Fazer merge": o botão vira "Continuar para criar o board". No fake a tela não muda depois do clique.
6. Sair e entrar como `qa-maintainer`. Abrir `?repository=agent-board-demo/sample-app`. Esperado: título "Criar o
   board", passo 3 ativo, alerta "Um admin precisa criar o board", o link e "Copiar link" (vira "Link copiado").
   Na aba de rede, nenhum `GET /boards/preview`.
7. Ainda como maintain, bloquear `**/boards/setup/detection*` na rede e recarregar. Esperado: "Ler o board.yml" e a
   mensagem "Só quem é admin no repositório do GitHub pode criar ou recarregar o board."
8. Como `qa-admin`, abrir o mesmo link de `sample-app`: colunas, regras e "Criar board"; clicar leva ao board.
9. Em 390 px e nos dois temas, repetir os passos 3 a 6: sem rolagem horizontal.
