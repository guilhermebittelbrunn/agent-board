# Handoff do develop: board-repo-setup

Este arquivo cresce por fatia. A fatia 3 e a 4 entram aqui quando saírem.

## Fatia 1: `link-and-install`

Entregue antes desta rodada, nos commits `f4124ade`, `641a2214`, `df23758e` e `4a533ca6` (SDK `verify`, rota
`GET /boards/setup/verify`, abas "Com o App" e "Colar link", botão "Instalar o App", volta pela Setup URL e
copy). Esta rodada não mexeu nela. O que ela afirma de comportamento ainda precisa do `/test`.

## Fatia 2: `setup-preview`

### Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato: schemas, plano de arquivos, mesclagem, `applySetupOptions`, `renderSetupBoardYaml` | commits `9922406b`, `5d0413bf` (rodada anterior) |
| Contrato: valores iniciais do formulário a partir do modelo do preset | `packages/kanban-contract/src/repoSetupYaml.ts` (`readSetupFormDefaults`), `repoSetup.ts` (`MAX_SETUP_REWORK_LOOPS` exportada) |
| SDK `detect` | commit `6ba21f40` (rodada anterior) |
| API: `preset-source`, `repo-detection`, rota `boards/setup/detection`, erros do preset | commits `b1475079`, `284ce8d7` (rodada anterior) |
| App: hook de detecção | `boards/(hooks)/useRepoSetupDetection.tsx`, `apps/app/shared/lib/queryKeys.ts` (`setupDetection`) |
| App: schema do formulário (factory com o dicionário) | `boards/(validations)/repoSetupFormSchema.ts` |
| App: modelo da checklist, valores iniciais, contagens | `boards/(components)/repoSetupModel.ts` |
| App: checklist "O que o board encontrou" | `boards/(components)/RepoSetupDetectionList.tsx` |
| App: formulário (cards Board e Etapas) | `boards/(components)/RepoSetupForm.tsx` |
| App: prévia em abas (board.yml, Skills, Arquivos, Colunas) | `RepoSetupPreview.tsx`, `RepoSetupFileList.tsx` |
| App: orquestração do passo | `RepoSetupStep.tsx`, `boards/(pages)/new/NewBoardClient.tsx`, `newBoardWizardCopy.ts` (`wizardStepCopy`) |
| i18n: `wizard.steps.prepare` e `wizard.prepare.*` | `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| Docs | `docs/board/IMPORT.md`, `docs/board/SCREENS.md` |

Commits desta rodada: `51794da9` (contract), `f6273b5d` (app), `80b08b6a` (i18n), `233ae653` (docs).

### Como o passo 2 decide o que mostrar

`NewBoardClient` chama `useRepoSetupDetection(repository)`. Com `status: "needs_setup"` mostra `RepoSetupStep`. Com
`ready`, ou com qualquer erro da detecção (preset não configurado, fora do ar), cai no fluxo de hoje
(`usePreviewBoardImport`), que só dispara depois que a detecção termina. No caso de erro, aparece antes um
aviso (`wizard.prepare.unavailable`). O formulário gera o `board.yml` com `buildSetupBoardYaml`, o mesmo código
que a API vai usar na fatia 3, então o que o cliente acha válido a API também achará.

### Contrato tocado

Adição só: `readSetupFormDefaults` e os tipos `SetupFormDefaults`/`SetupTemplateStage` (consumidos só por
`repoSetupModel.ts`). Nenhum DTO do SDK mudou. A configuração `alias` do Vitest do app ganhou o subpath
`@repo/kanban-contract/board-config-yaml`, que o alias genérico `@repo` não resolvia.

### Códigos de erro novos

Nenhum nesta rodada (os do preset vieram em `284ce8d7`).

### Desvios do plano

- **Fixture do lock renomeada.** `packages/kanban-contract/__tests__/fixtures/preset/skills-lock.json` estava no
  `.gitignore` (linha `skills-lock.json`), então nunca entrou no commit `9922406b` e o teste do contrato falhava
  num checkout limpo. Copiei o arquivo da tag `generic/v1.0.0` do ai-tooling para `preset-lock.json` e troquei a
  leitura no teste. O `skills-lock.json` da fixture da API (`preset-fixture.ts`) é só um nome dentro do manifesto,
  não um arquivo.
- **`issues.protectedBranch` não existe.** `applySetupOptions` já coloca a branch base em `protectedBranches`,
  então não há erro para mostrar. Entrou `baseBranchRequired`, que o plano não listava.
- **Escolha manter/usar preset fora do nome do campo.** Caminhos como `.claude/rules/x.md` têm ponto e não servem
  como nome de campo do RHF. O formulário guarda `fileChoices: { path, choice }[]` e o servidor receberá o
  `Record` por `toFileChoices`.
- **Rodapé sem `Footer`.** O `Footer` do app sempre desenha o botão primário. Como "Abrir PR de preparo" fica
  oculto nesta fatia, usei a mesma barra fixa (`STICKY_ACTION_BAR_CLASS`) com o resumo e só "Voltar". Na fatia 3
  isso volta a ser `Footer` com `onConfirm`.
- **Aba Colunas sem `rawStages`.** Com o YAML inválido ela mostra só as colunas de Tarefas e Concluído e a lista de
  erros fica na aba `board.yml`.
- **Sem a matriz "quem usa o quê"** da aba Skills do protótipo: precisaria ler os agents do preset, que a detecção
  não devolve.
- `wizard.prepare.footer.open`, `fixToOpen` e `preset.label` do plano não entraram: sem botão não há uso.

### Validação (comandos rodados)

- `pnpm --filter @repo/kanban-contract test`: 42 arquivos, 899 testes passando.
- `pnpm --filter @repo/kanban-contract typecheck`, `pnpm --filter @repo/internationalization typecheck` e
  `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter app test`: 224 arquivos, 2000 testes passando (inclui `repoSetupModel.test.ts` com 9 e
  `repoSetupStep.test.tsx` com 4).
- `pnpm check`: sem achados.
- `pnpm --filter api test apiErrorCodes`: 2 testes passando. Não mexi em erros nesta rodada.

Afirmações cobertas por teste (instrumento = o teste citado):

- Checklist marca tudo ausente num repositório vazio; comando existente sem seção vira "parcial";
  contagem de skills do pipeline (`repoSetupModel.test.ts`).
- Valores iniciais vêm do repositório e do modelo; adaptação começa desligada quando a stack é a do agent-board;
  modelo sem etapas devolve `null` (`repoSetupModel.test.ts`, `repoSetup.test.ts`).
- O formulário mostra nome, o selo "Válido", o YAML gerado e não oferece "Abrir PR"; apagar `{slug}` mostra o
  erro e tira o selo; modelo sem etapas mostra o aviso (`repoSetupStep.test.tsx`).

### A verificar no `/test`

Nada abaixo foi medido, só lido no código.

- Fluxo completo no emulador com o preset de fixture: repositório sem `board.yml` abre o passo "Preparar
  repositório" com checklist, formulário e prévia (repro: `/pt-br/boards/new?repository=<o>/<r>` com
  `BOARD_PRESET_REF` definida).
- Repositório com `board.yml` continua no fluxo antigo, sem chamada extra ao preview antes da detecção
  terminar.
- `BOARD_PRESET_REF` vazia: aviso `unavailable` e fluxo do kit.
- Layout: formulário e prévia empilham abaixo de `xl`; temas claro e escuro; 390 px. Barra fixa de rodapé
  não cobre o último campo.
- Teclado e leitor de tela: os ícones da checklist têm texto `sr-only`, cada `RadioGroup` de arquivo tem
  `aria-label`, o selo "Válido" é `role="status"`. Conferir com a skill `agent-browser`.
- Quatro estados da região com dados: carregando (Container `loading`), erro (aviso), cheio. O vazio não se
  aplica.
- Escolha "usar o do preset" num arquivo existente muda o status para "do preset" na aba Arquivos (só dá para
  ver com um repositório que tenha arquivo do manifesto; a fixture da API não cria esse caso).
- Contagem do rodapé ("novos · com seção · mantidos") com skills já existentes.

### Lacunas de teste conhecidas

- Sem teste do `NewBoardClient` (ramificação detecção × preview). Cobre-se no `/test`.
- `RepoSetupFileList` com escolha por arquivo só é exercitado pelo modelo, não renderizado com arquivos
  existentes.

### Pendências

- Botão "Abrir PR de preparo", andamento e passo 3: fatia 3.
- `docs/SETUP.md`, `apps/api/.env.example` e `kit/README.md` ficam para a fatia em que a variável ou o caminho
  muda de fato (fatia 3).

## Fatia 3: `setup-pull-request`

Commits: `a61db3a0` (contrato), `371ed66e` (sdk), `b6e5b320` (copy de erro), `2c30db21` (api), `f270e6df` (copy do
andamento), `cf5ea3be` (app).

### Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato: estados, passos, `REPO_SETUP_FAILURE_CODES`, `ACTIVE_REPO_SETUP_STATUSES` | `packages/kanban-contract/src/repoSetup.ts` |
| SDK: `open`, `findById`, `retry`, `merge` e DTOs | `packages/sdk/src/actions/repoSetup/action.ts`, `types/board/repoSetup.ts` |
| API: documento e repositório | `(shared)/mappers/repo-setup.mapper.ts`, `(shared)/repositories/repo-setup.repository.ts` |
| API: escrita no GitHub (client, fake) | `github-client.ts`, `github-rest-client.ts`, `github-fake-client.ts` (`getBranchHead`, `createBlob`, `createTree`, `createCommit`, `createBranchRef`) |
| API: fontes do preset e das skills | `lib/repo-setup/setup-sources.ts`, `fixtures/preset-fixture.ts` |
| API: escrita em lote com lease e retomada | `lib/repo-setup/setup-writer.ts`, `setup-plan.ts` |
| API: checagem de referências | `lib/repo-setup/skill-refs.ts` |
| API: rotas | `boards/setup/route.ts` (POST), `[id]/route.ts` (GET), `[id]/retry`, `[id]/merge`; `repo-setup-open.ts`, `repo-setup-target.ts`, `setup-pull-request.ts` |
| API: webhook e criação do board | `pull-request-webhook.ts`, `setup-webhook.ts`, `boards/route.ts` |
| App: botão, andamento, merge, retry | `RepoSetupStep.tsx`, `RepoSetupProgress.tsx`, `useRepoSetupCrud.tsx`, `queryKeys.ts` |
| i18n | `boards.ts` (`wizard.prepare.footer.open`, `wizard.prepare.progress`), `apiErrors` |

### Contrato tocado

`GithubClient` ganhou cinco métodos de escrita; os dois mocks de teste que implementam o tipo inteiro
(`boardAccess.test.ts`, `repoSetupAccess.test.ts`) foram atualizados. `DTO` novos no SDK: `RepoSetupDTO`,
`OpenRepoSetupRequest`. Quem consome: só o app (`RepoSetupStep`, `RepoSetupProgress`).

### Códigos de erro novos

`REPO_SETUP_ALREADY_CONFIGURED`, `REPO_SETUP_IN_PROGRESS`, `REPO_SETUP_NOT_FOUND`, `REPO_SETUP_CONFIG_INVALID`,
`REPO_SETUP_NOT_READY`, `REPO_SETUP_BRANCH_EXISTS`, `REPO_SETUP_SKILL_UNAVAILABLE`, `REPO_SETUP_ADAPTATION_FAILED`,
todos em `apiErrors`.

### Desvios do plano

- **Passo 3 do wizard não foi feito.** Depois do merge, o botão "Continuar para criar o board" só rele a detecção;
  ela volta `ready` e o wizard cai no fluxo antigo de preview/criação. `TOTAL_STEPS` continua 2.
  Sem a tela "Admin precisa criar" para quem tem só maintain (hoje o `POST /boards` responde
  `BOARD_IMPORT_FORBIDDEN`, o que já separa maintain de admin).
- **`POST /boards`**: a regra "admin cria" já existia em `resolveImportTarget`; só entrou o apagamento do
  documento `repoSetup` depois da criação.
- **Sem `setup.sh` gerado.** O arquivo `.kanban/setup.sh` entra como o do preset, sem trocar o comando de install
  (o install já vai no `board.yml`).
- **Fontes das skills sem token.** `setup-sources.ts` lista a árvore com `api.github.com` sem autenticação (teto de 60
  pedidos por hora por IP). Skills próprias são lidas de `generic/skills/<nome>/` na tag do preset (layout visto no
  `ai-tooling` local).
- **Escrita de arquivos grandes**: o lote não é quebrado por 3 MB; binários vão por `createBlob`, texto vai inline.
- **Mostra `failure.detail` e `checkProblems`** no andamento; os passos individuais (arquivos, commit, branch) do
  protótipo não foram desenhados, só o status e a contagem de skills.
- `skip-adaptation`, run `setup`, runner e `adapting`: fatia 4, intocados.
- Docs (`IMPORT.md`, `ACCESS.md`, `SETUP.md`, `.env.example`, `kit/README.md`): não atualizados nesta rodada.

### Validação (comandos rodados)

- `pnpm --filter api test`: 192 arquivos, 2626 testes passando (inclui `skillRefs`, `repoSetupMapper`,
  `apiErrorCodesTranslated`).
- `pnpm --filter app test`: 224 arquivos, 2002 testes.
- `pnpm --filter api|app|@repo/kanban-contract|@repo/sdk|@repo/internationalization typecheck`: sem erro.
- `pnpm check`: sem achados.
- Quatro testes da API ganharam `vi.mock` do `repo-setup.repository` (o módulo importa o Firestore).

### A verificar no `/test`

Nada abaixo foi medido; não existe teste do `setup-writer` nem das rotas.

- Fluxo com o emulador: `POST /boards/setup` devolve 202, o `GET /boards/setup/<id>` chega a `ready` com PR em
  rascunho convertida, `merge` devolve `merged`, e o `GET` da detecção passa a `ready` (o fake guarda a árvore escrita
  em memória, então a checagem lê os arquivos da branch criada).
- Preparo repetido: segundo `POST` com um ativo → `REPO_SETUP_IN_PROGRESS` (409); branch já existente →
  `failure.code = REPO_SETUP_BRANCH_EXISTS`.
- Retomada: matar o processo no meio das skills e abrir o `GET` depois de 5 min; deve continuar de `skillsDone`.
- Contra o GitHub real: ritmo de 750 ms entre pedidos, limite secundário, `raw.githubusercontent.com`, árvore sem
  token das skills.
- Webhook `pull_request` `closed` com e sem merge na PR de preparo.
- `POST /boards` apaga o documento `repoSetup`.
- UI: botão "Abrir PR de preparo", andamento, "Fazer merge", "Tentar de novo", links; tema claro, escuro, 390 px.

### Lacunas de teste conhecidas

`setup-writer`, `setup-sources`, `repo-setup-open`, rotas de setup, `setup-webhook` e `RepoSetupProgress` sem teste.

### O que ficou de fora da fatia 3

Passo 3 do wizard e a tela de admin; docs e `.env.example`; teste do writer contra o fake; fatia 4 inteira.
