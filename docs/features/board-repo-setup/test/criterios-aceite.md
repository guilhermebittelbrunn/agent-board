# Critérios de Aceite (Checklist)

Legenda do status ao fim de cada parágrafo: ✅ passou, ❌ falhou, 🔒 não verificado (e por quê). O meio usado
(unit, rota, e2e) vem entre parênteses. Caixa marcada = ✅.

- [x] **Link inválido, repositório sem acesso, App ausente e papel baixo mostram respostas distintas**
  `GET /boards/setup/verify` responde `VALIDATION_FAILED` (400) para um texto que não é `owner/nome`,
  `installation: "missing"` com `installUrl` quando o App não está no repositório (e `installUrl: null` sem
  `GITHUB_APP_SLUG`), `REPO_SETUP_ROLE_TOO_LOW` (403) para papel `write` e `GITHUB_REPOSITORY_NOT_ACCESSIBLE`
  (404) para quem não tem acesso. No wizard, `owner/inexistente` mostra o título "O GitHub App ainda não está
  neste repositório" com o link "Instalar o App". ✅ (rota `repoSetupRoutes.test.ts`, `repoSetupAccess.test.ts`;
  e2e para o caso App ausente). O texto inline do link `foo` não foi lido no e2e: ficou só no teste de rota.

- [ ] **"Instalar o App" abre o GitHub e a volta pela Setup URL retoma o repositório certo**
  O link leva a `github.com/apps/<slug>/installations/new` com `state=<owner>/<repo>`; ao voltar por
  `/boards/new?installation_id=…&setup_action=install&state=<owner>/<repo>` o wizard verifica o repositório do
  `state`. Só o `installUrl` com `state` é coberto por teste; a volta pela Setup URL não foi percorrida.
  🔒 (a instalação do App exige o GitHub real; o `installUrl` está coberto em `repoSetupAccess.test.ts`).

- [x] **Repositório sem `board.yml` mostra detecção, formulário e prévia, e o YAML gerado é válido**
  Para `agent-board-demo/no-kanban` o passo 2 se chama "Preparar repositório", lista oito itens "Não
  encontrado" (`.kanban/board.yml`, `setup.sh`, `board-mode.md`, comandos, agents, skills, docs,
  `specs/BACKLOG.md`), mostra o selo "Preset agent-board generic/v1.0.0", o formulário e as abas
  `board.yml`, Skills, Arquivos (4) e Colunas, com o selo "Válido". Apagar `{slug}` do padrão de branch mostra
  "Inclua {slug} no padrão da branch." e desabilita "Abrir PR de preparo". O servidor recusa opções que geram
  YAML inválido com `REPO_SETUP_CONFIG_INVALID` (422). ✅ (e2e, `repoSetupStep.test.tsx`,
  `repoSetupRoutes.test.ts`).

- [x] **Repositório que já tem `board.yml` segue o fluxo de antes, sem preparo**
  A detecção responde `status: "ready"` e `setupId: null`, e `POST /boards/setup` recusa com
  `REPO_SETUP_ALREADY_CONFIGURED` (409). No wizard, `sample-app` cai na leitura do `board.yml`, sem formulário
  de preparo. ✅ (rota, e2e).

- [ ] **Arquivo existente não é sobrescrito sem escolha; comando existente só ganha a seção; skill existente fica igual**
  A regra vive em `planSetupFiles` (contrato) e a aba Arquivos precisa mostrar "manter o meu" ou "usar o do
  preset" por arquivo existente. O repositório de exemplo não tem nenhum arquivo do manifesto, então a aba só
  foi vista com quatro arquivos novos. 🔒 (sem fixture com arquivo existente no fake; o contrato está coberto
  pelos testes de `@repo/kanban-contract`, `RepoSetupFileList` com arquivo existente segue sem teste).

- [x] **A PR sai em rascunho na `chore/agent-board-setup` e o andamento chega a "pronta para o merge"**
  `POST /boards/setup` responde 202 e agenda a escrita; o andamento passa de "Preparando o repositório" a "A PR
  está pronta para o merge" com "Ver PR no GitHub" e "Fazer merge". A branch usada é `chore/agent-board-setup`.
  A contagem de 25 skills, o commit único e o rascunho só foram vistos no fake. ✅ no fake (e2e); 🔒 contra o
  GitHub real (blobs, ritmo de 750 ms, limite secundário).

- [ ] **Skill que não baixa impede a PR e aparece pelo nome**
  `REPO_SETUP_SKILL_UNAVAILABLE` leva o nome da skill em `failure.detail`, e o andamento mostra "Tentar de
  novo". O fake não tem como falhar o download de uma skill. 🔒 (nenhum teste do `setup-writer` cobre o caso;
  lacuna aberta).

- [ ] **A PR só sai de rascunho com a checagem de referências aprovada**
  Depois da escrita, `checking` lê a árvore da branch e só passa a `ready` sem `checkProblems`; com problemas
  vai a `check_failed`. No e2e o fake chegou a `ready` com adaptação desligada, mas a conversão do rascunho e
  o caminho `check_failed` não foram inspecionados. 🔒 (`skillRefs.test.ts` cobre a checagem, não a conversão
  da PR).

- [x] **Recarregar a página volta ao andamento do preparo, não ao formulário**
  `GET /boards/setup/detection` devolve `setupId` quando há preparo em andamento e `null` quando ele já foi
  mesclado. O `RepoSetupStep` abre `RepoSetupProgress` com o `setupId` e chama `GET /boards/setup/[id]`. No
  e2e, recarregar com o preparo em `ready` voltou a "A PR está pronta para o merge", e com o preparo já
  `merged` voltou ao formulário. ✅ (e2e em `ready` e `merged`; `repoSetupStepResume.test.tsx`; detecção em
  `repoSetupRoutes.test.ts`). `writing` e `adapting` pelo F5 não foram percorridos no e2e: a escrita no fake
  termina em segundos.

- [ ] **Merge pelo board avança o wizard e o passo 3 cria o board**
  `POST /boards/setup/[id]/merge` chama `mergePullRequest` com o `headSha` checado e método `squash`, grava
  `merged` e responde 200; fora de `ready` responde `REPO_SETUP_NOT_READY` (409). No e2e o botão trocou para
  "Continuar para criar o board", mas o clique não saiu da tela: o fake do GitHub não copia os arquivos da
  branch de preparo para a base, então a detecção continua `needs_setup`. O wizard não tem rótulo de passo 3
  (`Passo 2 de 2`). ❌ em parte: o merge funciona e a rota é coberta; a transição para a criação do board não
  pôde ser vista. 🔒 (exige GitHub real ou um fake que aplique o merge na base).

- [ ] **Maintain prepara e faz o merge, mas o passo 3 pede um admin**
  A rota de merge aceita maintain; `POST /boards` continua recusando com `BOARD_IMPORT_FORBIDDEN`. O plano
  pedia, no lugar do erro, um aviso "um admin precisa criar" com o link do wizard e sem botão "Criar board".
  Com a conta maintain num repositório com `board.yml`, a tela mostrou o título "Ler o board.yml", o subtítulo
  "As colunas do board saem deste arquivo. Corrija o que estiver errado no repositório e leia de novo." e,
  no lugar do aviso, o erro "Só quem é admin no repositório do GitHub pode criar ou recarregar o board.
  (Código do erro: <uuid>)". Sem link para repassar e sem passo 3. ❌ (escopo do plano não entregue; é o que o
  `develop` deixou como `partial`).

- [x] **Maintain e admin são tratados pela API conforme o papel efetivo**
  `verify` devolve `canCreateBoard: true` para admin e `false` para maintain; `write` leva a
  `REPO_SETUP_ROLE_TOO_LOW` em `verify`, `POST /boards/setup`, `GET`, `merge`; `none` leva a
  `GITHUB_REPOSITORY_NOT_ACCESSIBLE` (404). Quem perdeu o acesso ao repositório não lê, não refaz e não faz
  merge de um preparo existente. ✅ (rota, `repoSetupRoutes.test.ts`).

- [x] **Preparo repetido e preparo desconhecido respondem com `error.code` estável**
  Um segundo `POST /boards/setup` com preparo ativo responde `REPO_SETUP_IN_PROGRESS` (409) sem agendar
  escrita; id inexistente responde `REPO_SETUP_NOT_FOUND` (404); `retry` fora de `failed`/`check_failed`
  responde `REPO_SETUP_NOT_READY` (409). O `installationId` do documento vem do acesso verificado, nunca do
  corpo. ✅ (rota).

- [x] **Reabrir o preparo com a branch de preparo já existente falha com `REPO_SETUP_BRANCH_EXISTS`**
  Depois de um preparo mesclado, abrir outro no mesmo repositório mostra "A branch chore/agent-board-setup já
  existe no repositório. Apague-a ou use a PR que ela já tem. Detalhe: chore/agent-board-setup", com
  "Tentar de novo" e "Voltar ao formulário". O nome da branch aparece duas vezes na mensagem. ✅ (e2e).

- [x] **Retry, merge e "Seguir sem adaptar" respeitam o estado do preparo**
  `retry` só em `failed` e `check_failed` (limpa `failure` e zera o lease); `skip-adaptation` só em `adapting`
  ou em falha com `REPO_SETUP_ADAPTATION_FAILED`, senão `REPO_SETUP_NOT_READY`; o `merge` só em `ready`.
  ✅ (rota).

- [x] **PR de preparo fechada ou mesclada no GitHub atualiza o preparo pelo webhook**
  O webhook `pull_request.closed` leva o preparo a `merged` (com merge) ou `closed` (sem merge), só quando a
  instalação e o número da PR conferem com o preparo; outro evento, outro repositório, outra instalação ou
  outra PR são ignorados. ✅ (unit, `setupWebhook.test.ts`). 🔒 com assinatura real do GitHub.

- [ ] **Adaptação com runner local entra em `adapting` e o runner pega o job**
  O writer enfileira um run `setup` sem board, o claim só entrega ao dono e o card de runners mostra "Ocupado
  com a adaptação de um repositório". O e2e subiu sem runner. 🔒 (a parte de API e do runner está coberta por
  `setupWriterAdaptation`, `runnerJob`, `session`, `setupTools` e `setupAdaptation`; o percurso com um runner
  real não foi feito).

- [ ] **Sem runner, o preparo chega a "Seguir sem adaptar" e segue para a PR pronta**
  Com a adaptação ligada, o andamento mostra "Adaptando o pipeline ao repositório". Depois de 2 min sem runner
  o aviso "Nenhum runner seu pegou a adaptação. Ligue o runner nesta máquina ou siga sem adaptar: o pipeline
  fica como veio do preset." e o botão "Seguir sem adaptar" deveriam aparecer; clicar leva a `checking` e
  `ready` ("Fazer merge" apareceu em menos de 8 s). ❌ no aparecimento: com a página aberta durante 2 min 30 s o
  botão não apareceu, só depois de recarregar. O botão e o clique funcionam. (defeito abaixo)

- [ ] **Sem `BOARD_PRESET_REF`, o wizard funciona como hoje e a API responde com `error.code`**
  A detecção e o `POST /boards/setup` respondem `REPO_SETUP_PRESET_NOT_CONFIGURED` (503); o wizard cai no
  fluxo do kit e só mostra o aviso "aplique o kit" quando o repositório não tem `board.yml`. A API está
  coberta; o aviso condicionado a `missing` não foi percorrido no browser e `NewBoardClient` segue sem teste.
  🔒 (API ✅ em `repoSetupRoutes.test.ts`; UI não verificada).

- [x] **Layout, temas e acessibilidade do passo 2 e do andamento**
  Em 1440 px o formulário e a prévia ficam lado a lado, com a barra fixa de ações no rodapé; em 390 px tudo
  empilha, a largura do documento é 375 px (sem rolagem horizontal) e a barra quebra em duas linhas, com
  "Voltar" ao lado do resumo e "Abrir PR de preparo" abaixo. Tema claro e escuro legíveis nas duas larguras.
  O indicador mostra "Passo 2 de 2" no celular. ✅ (e2e). Contraste não foi medido com ferramenta.

## Roteiro de teste manual

Ambiente: `pnpm stack:up` com `BOARD_PRESET_REF=generic/v1.0.0` e `GITHUB_APP_SLUG` preenchidos para a API (o
`.env.example` os deixa vazios), cliente fake do GitHub e emulador do Auth. Conta de QA: entrar por "Entrar com
GitHub" no emulador e preencher o "screen name" com `qa-admin` (admin) ou `qa-maintainer` (maintain).

1. Entrar como `qa-admin`. Abrir `/pt-br/boards/new`, aba "Colar link", e verificar `foo` (sem aviso de
   sucesso), `owner/inexistente` (título "O GitHub App ainda não está neste repositório" e link "Instalar o
   App"). Esperado: mensagens distintas.
2. Abrir `/pt-br/boards/new?repository=agent-board-demo/no-kanban`. Esperado: "Preparar o repositório", oito
   itens "Não encontrado", formulário com nome `no-kanban`, selo "Válido" na prévia, rodapé "6 novos · 0 com seção
   adicionada · 0 mantidos".
3. Trocar "Branch de cada card" para `feat/fixo`. Esperado: "Inclua {slug} no padrão da branch." e "Abrir PR de
   preparo" desabilitado. Voltar para `feat/{slug}`.
4. Desligar "Adaptar à stack lendo o código" e clicar "Abrir PR de preparo". Esperado: "Preparando o
   repositório", depois "A PR está pronta para o merge" com "Ver PR no GitHub" (abre em nova aba) e "Fazer
   merge". Recarregar a página: continua nessa tela.
5. Clicar "Fazer merge" e "Continuar para criar o board". Com o GitHub real, esperado: prévia com colunas e
   regras e o botão "Criar board". No fake a tela não muda (limitação do fake).
6. Reabrir o preparo no mesmo repositório (outra aba ou depois do merge). Esperado: falha com "A branch
   chore/agent-board-setup já existe no repositório…", "Tentar de novo" e "Voltar ao formulário".
7. Reiniciar a pilha para limpar a memória do fake. Com "Adaptar" ligado, abrir o PR de preparo. Esperado:
   "Adaptando o pipeline ao repositório". Esperar 2 min com a aba aberta: o aviso e "Seguir sem adaptar" devem
   aparecer sozinhos (hoje só aparecem depois de recarregar). Clicar: segue para "Fazer merge".
8. Entrar como `qa-maintainer`, abrir `?repository=agent-board-demo/sample-app`. Esperado pelo plano: aviso
   para chamar um admin, com link. Hoje: "Só quem é admin no repositório do GitHub pode criar ou recarregar o
   board." e título "Ler o board.yml".
9. Em 390 px e nos dois temas, repetir os passos 2 e 4: sem rolagem horizontal, formulário e prévia
   empilhados, barra fixa sem cobrir o último campo.
