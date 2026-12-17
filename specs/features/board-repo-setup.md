---
id: board-repo-setup
title: Preparar o repositório pelo board na criação do board
status: in-progress
value: alto
effort: G
audience: time
phase: 4
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/new/NewBoardClient.tsx", "apps/api/(shared)/lib/board-import.ts", packages/internationalization/translations/apps/app/pages/common/boards.ts]
feature: board-repo-setup
updated: 2026-12-17
---

# Preparar o repositório pelo board na criação do board

> **Resumo**
> - **O quê:** o wizard de Novo board passa a aceitar qualquer repositório em que a pessoa é admin ou maintain (pelo link, com a instalação do GitHub App no caminho) e, quando falta o pipeline, abre uma PR que leva ao repositório o pipeline genérico do ai-tooling (`generic/`, tag `generic/v1.0.0`): `board.yml`, agents, comandos, regras, hooks, docs e todas as skills que eles citam.
> - **Por quê:** hoje só dá para criar board em repositório que já tem o App instalado e o kit aplicado à mão com `node kit/apply.mjs`. Quem parte de um repositório comum não tem `board.yml` nem os agents, e o wizard só mostra o erro.
> - **Status:** `in-progress` · valor alto · esforço G · time
> - **Próximo passo:** `/develop` (plano em `docs/features/board-repo-setup/analyze/plan.md`; card único, maintain prepara e admin cria o board)

## Problema

O passo 1 do wizard lista só os repositórios das instalações do GitHub App. Para usar outro, a pessoa precisa
sair do board, instalar o App no GitHub e voltar sem nenhuma pista de que era isso que faltava. O passo 2 exige
`.kanban/board.yml` na branch padrão. Num repositório que nunca recebeu o kit, o wizard mostra "arquivo não
encontrado" e para ali: não há como gerar o arquivo nem trazer os comandos e agents que cada coluna dispara.

O pipeline do agent-board também depende de skills. Cada agent cita várias das 25 skills de `.claude/skills/`
(o `desenvolvedor` cita `ponytail`, `frontend-design`, `ui-ux-pro-max`, `hallmark` e mais doze), e a
`humanizer` mora em `~/.claude/skills`, fora do repositório. Levar os agents sem as skills deixa referências
quebradas, e na nuvem a `humanizer` já não existe hoje.

## O que já existe no repo

- `apps/api/(shared)/lib/board-import.ts:199`: `listAdminRepositories` lê `listInstallationRepositories()` e filtra
  por papel admin ou maintain. Por isso só aparecem repositórios com o App instalado.
- `apps/api/(shared)/lib/board-import.ts:140`: `resolveImportTarget` lê `.kanban/board.yml` da branch padrão e valida
  com `parseBoardConfigYaml`.
- `apps/api/(shared)/lib/github/github-rest-client.ts:521` e `:744`: `createPullRequest` e `mergePullRequest` já
  existem, usados pela etapa de PR.
- `apps/api/(shared)/lib/github/github-webhook-events.ts:45`: o webhook `installation_repositories` já chega.
- `docs/board/ACCESS.md`: o App já tem `Contents: Read and write` e `Pull requests: Read and write`, o bastante para
  criar branch, gravar arquivos e abrir PR.
- `kit/apply.mjs` e `kit/README.md`: aplicam o kit pela linha de comando, criando o que falta e inserindo a seção
  "Modo board" nos comandos que já existem. É a regra de mesclagem que o preset precisa repetir.
- `apps/app/.../boards/(pages)/new/NewBoardClient.tsx`: wizard de dois passos (Repositório e Ler o board.yml), com
  `BoardColumnsPreview` e `BoardRulesSummary`, que servem para o preview.
- Repositório `guilhermebittelbrunn/ai-tooling`, tag `generic/v1.0.0`: o pipeline do agent-board sem a stack, em
  `generic/`. Traz os agents, os comandos (inclusive o `/adapt-pipeline`), as regras, o hook, o `settings.json`, os docs
  que os agents citam, os modelos de `.kanban/` e o esqueleto de `specs/`. Também tem:
  - `generic/manifest.yml`: o destino, o modo e a condição de cada arquivo;
  - `generic/skills/`: as skills próprias;
  - `generic/skills-lock.json` e `generic/scripts/fetch-skills.py`: as 20 skills de terceiros, fixadas no commit de
    origem;
  - `.claude/scripts/check-skill-refs.py`: a checagem de referências;
  - `generic/install.sh`: faz a mesma instalação pela linha de comando.

  A versão com a stack do agent-board fica em `projects/agent-board/`.
- **Lacuna:** não há como escolher repositório fora das instalações, nem gerar `board.yml`, nem levar o pipeline e as
  skills ao repositório a partir do board. O preset existe; falta o board consumi-lo.

## Referências

- Protótipo navegável do wizard novo:
  [`docs/design/prototypes/board-repo-setup.html`](../../docs/design/prototypes/board-repo-setup.html). Abre direto
  no navegador e mostra os três passos, as abas do passo 1, o modal de instalação do App, o formulário com o
  preview em abas (`board.yml`, Skills, Arquivos, Colunas), o andamento da PR de preparo e as notas técnicas. Vale
  para fluxo, estados e textos; cor e componentes seguem o design system.
- GitHub: [instalar um GitHub App com repositórios pré-selecionados](https://docs.github.com/en/apps/sharing-github-apps/sharing-your-github-app),
  [Setup URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url),
  [`GET /repos/{owner}/{repo}/installation`](https://docs.github.com/en/rest/apps/apps#get-a-repository-installation-for-the-authenticated-app)
  e [Git Database API](https://docs.github.com/en/rest/git) para gravar vários arquivos num commit.
- Contrato do arquivo: `packages/kanban-contract/src/boardConfig.ts` e `docs/board/IMPORT.md`.

## Proposta — corte de MVP

### Passo 1: repositório

- [ ] Aba "Colar link": aceita `owner/nome` ou `https://github.com/owner/nome`. A API consulta a instalação do App
  naquele repositório com o JWT do App, sem token da pessoa, e confere o papel dela.
- [ ] Repositório sem o App mostra "Instalar o App", que abre a página de instalação do GitHub com o repositório já
  marcado. A Setup URL do App devolve a pessoa ao wizard com o repositório escolhido.
- [ ] Mensagens distintas para link inválido, repositório inexistente ou sem acesso, e papel abaixo de maintain.
- [ ] A lista atual continua como a aba "Com o App".

### Passo 2: preparar o repositório

- [ ] O board lê o repositório e mostra o que encontrou: `board.yml`, `setup.sh`, regra do modo board, comandos (com ou
  sem a seção "Modo board"), agents, skills, docs do pipeline e `specs/BACKLOG.md`.
- [ ] Repositório já pronto segue pelo fluxo de hoje (ler e validar o `board.yml`).
- [ ] Repositório incompleto mostra um formulário: nome, branch base (padrão do repositório), branch de cada card,
  origem dos cards, comando de instalação detectado pelo lockfile, etapas ligadas com modelo e esforço, aprovação
  do plano e voltas de retrabalho.
- [ ] A origem dos cards começa em `specs` e "Escrever specs pelo board" (coluna Rascunhos, `/spec`) começa ligado.
  A pessoa pode trocar para `manual`.
- [ ] Preview ao vivo em abas: o `board.yml` gerado, validado no cliente com o schema de `@repo/kanban-contract`; as
  skills, por grupo e por agent; os arquivos, marcados como novo, seção adicionada, adaptado ou já existente; e as
  colunas.
- [ ] Arquivo que já existe não é sobrescrito sem escolha: a pessoa decide entre manter o seu e usar o do preset.
  Comando que já existe só ganha a seção "Modo board", como no `kit/apply.mjs`. Skills que o repositório já tem
  ficam intocadas.
- [ ] "Abrir PR de preparo" cria a branch `chore/agent-board-setup` a partir da base, grava tudo num commit e abre a
  PR como rascunho. Nada vai direto para a base.

### Preset no ai-tooling

- [ ] O board lê o preset pelo endereço público do ai-tooling, na tag fixada por uma variável de ambiente da API
  (hoje `generic/v1.0.0`): o `generic/manifest.yml` decide o que entra, para onde e em que modo (`create`,
  `section`, `adapt`, `lock`), e o campo `when` liga cada arquivo às opções do formulário (etapas ligadas, backlog
  por specs). A tag usada fica registrada no comentário de topo do `board.yml` gerado.
- [ ] O preset leva o pipeline inteiro do agent-board: os agents, os comandos, as regras (`board-mode`,
  `git-commits`, `code-comments`, `writing-skills`), o hook que bloqueia escrita em branch protegida, o
  `settings.json` com a allow list do `agent-browser`, a `cycle-policy.md`, os docs que os agents citam
  (`docs/review-checklist.md`, `docs/feature-analysis-guide.md`, `docs/TASK-PIPELINE.md`), o esqueleto de `specs/`
  e a seção "Pipeline de agentes" do `CLAUDE.md`.
- [ ] As 25 skills chegam ao repositório em `.claude/skills/`:
  - próprias, lidas de `generic/skills/`: `spec-audit` e as de stack `write-tests`, `new-crud`, `new-api-route` e
    `i18n-sync`;
  - de terceiros, baixadas da origem no commit fixado em `generic/skills-lock.json`, com a licença de cada uma. O
    ai-tooling não guarda cópia delas. São as de base (`ponytail`, `caveman`, `humanizer`, `brainstorming`,
    `security-audit`, `agent-browser`), as de design e motion (`frontend-design`, `ui-ux-pro-max`,
    `design-taste-frontend`, `hallmark`, `impeccable`, `anti-ui-slop`, `ui-design`, `emil-design-eng`,
    `review-animations`, `improve-animations`, `animation-vocabulary`, `web-design-guidelines`, `founder-brand`) e a
    `vercel-react-best-practices`, que os agents só acionam quando o projeto usa React.
- [ ] O lock vai junto para `.claude/skills-lock.json`, e o `.claude/scripts/check-skill-refs.py` vai junto para o
  repositório.
- [ ] Os agents ficam com a mesma base do agent-board. O que depende da stack já está entre
  `<!-- stack:begin <id> -->` e `<!-- stack:end <id> -->`, com uma instrução de descoberta que funciona sem
  adaptação.

### Adaptação à stack

- [ ] Opção "Adaptar à stack lendo o código", ligada por padrão quando a stack difere da do agent-board. Um runner
  roda o `/adapt-pipeline` do preset na branch da PR, com `--board`: lê o código, reescreve só os blocos
  `stack:begin`/`stack:end` e as quatro skills de stack, e faz um commit na mesma PR.
- [ ] A adaptação não remove nem troca skill de base ou de design, e não muda quais skills cada agent cita. Pode
  passar a citar skills que o repositório já tinha.
- [ ] Antes de a PR sair de rascunho, o `check-skill-refs.py` confere que toda skill citada por um agent ou comando
  existe no repositório e que todo bloco de stack fecha. Se falhar, a PR não fica pronta e o wizard mostra o motivo.
- [ ] O `setup.sh` gerado instala a CLI do `agent-browser` e confere o `python3` que a `ui-ux-pro-max` usa.

### Depois da PR

- [ ] O wizard mostra o andamento (branch, commit, PR, adaptação, checagem) e os botões "Ver a PR no GitHub" e "Fazer
  merge", que reaproveita o `mergePullRequest`.
- [ ] O webhook `pull_request` fechado com merge avança o wizard: o board lê o `board.yml` da base e mostra as colunas.
- [ ] Passo 3, "Criar board": resumo das colunas e das regras, e o botão que cria o board como hoje.

### Fora do corte

- Aba "Seus repositórios", com a lista de tudo a que a pessoa tem acesso no GitHub. Exige guardar o token GitHub da
  pessoa (o login pelo Firebase não guarda) ou usar o fluxo de token de usuário do GitHub App. Fica para uma spec
  própria.
- Criar o board lendo o `board.yml` da branch da PR, antes do merge.
- Atualizar o preset num repositório que já tem board (levar a versão nova do ai-tooling por outra PR).
- Aposentar o `kit/` em favor do `generic/install.sh` do ai-tooling. Até lá, o kit e o preset precisam ser mantidos
  em sincronia à mão.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipos do manifesto do preset e do plano de arquivos (novo, seção, adaptado, existente); função que gera o `board.yml` a partir do formulário e passa pelo `parseBoardConfig` |
| `packages/sdk` | Ações para verificar um repositório pelo link, ler a detecção, abrir a PR de preparo e consultar o andamento dela |
| `apps/api` | Rota de verificação por link com o JWT do App; leitura do preset no ai-tooling; gravação em lote pela Git Database API; PR de preparo; tratamento do webhook `pull_request` para o wizard; disparo do `/adapt-pipeline` no runner |
| `apps/app` | Wizard de três passos com as abas do passo 1, o formulário e o preview do passo 2, a tela de andamento da PR e o passo 3 |
| `packages/internationalization` | Textos novos do wizard e códigos de erro novos em `apiErrors` |
| Infra/env | Setup URL do GitHub App apontando para `/boards/new`; tag do preset numa variável de ambiente da API (`generic/v1.0.0`); acesso de saída da API a `raw.githubusercontent.com` e `codeload.github.com` |

## Riscos e trade-offs

- O `/adapt-pipeline` ainda não rodou num repositório real. O primeiro uso pode mostrar bloco de stack faltando ou
  instrução insuficiente; a correção vai para o ai-tooling numa tag nova.
- As skills de design pesam: `hallmark`, `design-taste-frontend`, `impeccable` e `ui-ux-pro-max` somam cerca de
  14 MB em cada repositório, e o board baixa todas da origem a cada PR de preparo. A Git Database API aceita, mas a
  PR fica grande.
- Skill de terceiro cujo repositório some ou é reescrito quebra a PR de preparo. O board precisa mostrar qual skill
  falhou em vez de abrir a PR sem ela.
- Kit e preset vão divergir enquanto o `kit/apply.mjs` não ler do ai-tooling.
- A adaptação depende de um runner disponível. Sem runner, a PR fica em rascunho esperando, ou a pessoa desliga a
  adaptação e recebe as skills de stack iguais às do agent-board.
- A `ui-ux-pro-max` e a `brainstorming` fixadas no lock não são idênticas às cópias do agent-board: a primeira foi
  fixada num commit coerente da origem, e a segunda difere em dois scripts auxiliares.

## Sinais de pronto

- Um repositório sem nada do pipeline, colado pelo link, recebe o App, a PR de preparo e, depois do merge, vira board
  sem a pessoa rodar nada no terminal.
- No repositório preparado, toda skill citada em `.claude/agents/` e `.claude/commands/` existe em `.claude/skills/`.
- Uma spec roda de `/analyze` a `/test` nesse repositório, com o `desenvolvedor` acionando `ponytail` e as skills de
  design numa tarefa de UI.
- Um repositório com arquivos próprios (comandos, skills) termina a PR com esses arquivos intactos, salvo o que a
  pessoa escolheu substituir.

## Decisões

- O board lê o preset pelo endereço público do ai-tooling numa tag fixa, sem instalar o GitHub App nele.
- O `/adapt-pipeline` vive no preset, para evoluir junto com os agents que ele adapta.
- As skills de terceiros vêm da origem pelo lock; o ai-tooling não redistribui nenhuma.

## Perguntas em aberto

- A PR de preparo usa `chore/agent-board-setup` ou o `branchPattern` do board? **Recomendação:**
  `chore/agent-board-setup`, porque o `branchPattern` só existe depois do merge do `board.yml`.
