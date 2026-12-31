# Importar um repositório

Importar um repositório = aplicar o [kit](../../kit/README.md) nele, instalar o GitHub App do board e criar o board apontando para ele. O board lê o `.kanban/board.yml` versionado e monta as colunas a partir dele. O primeiro repositório é o next-boilerplate.

## Passo a passo

1. **Aplicar o kit** numa branch de feature do repositório alvo: `node kit/apply.mjs <repo>` (grava também `.kanban/kit-version`). Revisar e ajustar `board.yml` e `setup.sh`, citar a regra no `CLAUDE.md`, abrir PR.
2. **Validar sem o board:** rodar uma spec inteira com `--board local` (`/analyze`, `/develop`, `/review`, `/test`). É o gate da fase 0: nenhuma etapa pode parar esperando alguém.
3. **Instalar o GitHub App** do board no repositório.
4. **Criar o board** no agent-board: escolher o repositório; o board busca `.kanban/board.yml` na branch base, valida com `parseBoardConfig` e mostra os erros, se houver.
5. **Configurar executores:** registrar o runner local (token emitido pelo board) e, para a nuvem, uma tarefa agendada por etapa com gatilho de API (URL + token de disparo) — ver [ARCHITECTURE.md](ARCHITECTURE.md#executores).
6. **Puxar o backlog:** toda spec das pastas (`specAuthoring.path` e `featuresDir`) ou listada no `backlog.index` vira card: primeiro as do índice, na ordem dele, depois as demais. As entregues vão para Concluído. As com status `readyStatus` (padrão `approved`) e sem bloqueio ficam prontas; as demais aparecem em "Não prontas" com o motivo (frontmatter inválido, status fora do fluxo, dependência não entregue). Uma spec `approvableStatus` sem bloqueio pode ser aprovada pelo painel.

## Pelo wizard: repositório sem pipeline

No passo "Preparar repositório", o wizard lê o repositório e mostra o que ele já tem: `board.yml`, `setup.sh`, regra do modo board, comandos (com e sem a seção "Modo board"), agents, skills, docs e `specs/BACKLOG.md`. Repositório com `.kanban/board.yml` segue o fluxo acima. Sem ele, aparece o formulário (nome, branches, origem dos cards, comando de instalação, etapas com modelo e esforço, aprovação do plano, voltas de retrabalho) e a prévia em abas: `board.yml` gerado e validado com o contrato, skills, arquivos (novo, seção, adaptado, existente, com a escolha de manter o seu ou usar o do preset) e colunas. O preset vem de `BOARD_PRESET_REF` na API; sem ele, o wizard mostra o fluxo do kit.

"Abrir PR de preparo" escreve o pipeline numa branch `chore/agent-board-setup` pela API do GitHub (árvores e commit, sem clone), abre a PR em rascunho e mostra o andamento. Com a adaptação ligada (padrão quando a stack difere da do agent-board), a API enfileira um run do tipo `setup` que o runner local de quem abriu o preparo pega: ele roda `/adapt-pipeline --board` na branch da PR, com `opus` e esforço `high`, e termina com `complete_stage`. A etapa só aceita `complete_stage` e `post_update`; sucesso leva à checagem das referências de skill, qualquer outro resultado (ou runner que sumiu, ou prazo estourado) falha o preparo com `REPO_SETUP_ADAPTATION_FAILED`. Sem runner, depois de 2 minutos o wizard mostra "Seguir sem adaptar", que cancela o run e vai direto para a checagem; o botão também aparece quando a adaptação falhou. Passada a checagem a PR sai do rascunho; "Fazer merge" a mergeia e o wizard relê o `board.yml`. O passo final de criar o board ainda é o fluxo antigo de preview e criação, e a tela própria para quem só tem `maintain` não existe: o `POST /boards` recusa com `BOARD_IMPORT_FORBIDDEN`.

## Antes do primeiro card

Um board novo só anda se o repositório tiver o que puxar e se o ritmo dos cards não esbarrar em limite externo.
Confira os quatro pontos:

1. **Specs.** Um repositório vindo do idea-lab já nasce com as do MVP e as da entrega aprovadas, na PR de partida:
   mergeie a PR antes de criar o board. Num fork do next-boilerplate sem elas, rode `/kickoff --specs` e depois
   `pnpm delivery:specs`, ou abra uma Descoberta: com `docs/product/kickoff.json` no repositório, ela propõe
   primeiro os módulos do MVP.
2. **Deploy só pela `production`.** Crie a branch `production`, aponte para ela a branch de produção de cada projeto na
   Vercel e desligue o resto no `vercel.json` de cada app, nesta ordem (o arquivo antes da troca derruba o deploy de
   produção):

   ```json
   { "git": { "deploymentEnabled": { "**": false, "production": true } } }
   ```

   Sem isso, cada push de cada card gera um deploy por app. O limite do plano estoura, o check da Vercel falha e o
   board trava o merge.
3. **Testes por etapa.** O `/test` roda só o que a branch mudou, e a suíte completa fica com o CI. O repositório
   precisa de um CI que a rode em toda PR.
4. **Prazo e vagas.** O `limits.stageTimeoutMinutes` do kit é 90. Numa máquina de 16 GB, deixe o runner local com uma
   ou duas vagas: com três ou mais, as etapas disputam CPU e morrem no prazo.

## Atualizar o kit de um repositório já importado

Quando a Configuração do board mostrar "Kit do repositório desatualizado", rode `node kit/apply.mjs <repo> --update` no checkout do agent-board, revise o diff, commite na branch base do repositório e clique em "Recarregar configuração". Detalhes em [`kit/README.md`](../../kit/README.md#atualizar-um-repositório).

## `.kanban/board.yml`

Schema: `packages/kanban-contract/src/boardConfig.ts`. Modelo comentado: [`kit/.kanban/board.yml`](../../kit/.kanban/board.yml).

| Campo | Padrão | Regra |
|-------|--------|-------|
| `version` | — | Sempre `1` |
| `name` | — | Nome do board |
| `baseBranch` | `main` | Precisa estar em `protectedBranches` (agentes nunca commitam nela) |
| `protectedBranches` | `main, master, production, production-backup` | — |
| `branchPattern` | `feat/{slug}` | Precisa conter `{slug}`; o resultado não pode ser uma branch protegida |
| `backlog.source` | `specs` | `specs` ou `manual` |
| `backlog.index` | `specs/BACKLOG.md` | Fonte da ordem; precisa existir, mas não precisa listar todas as specs |
| `backlog.readyStatus` | `approved` | Status da spec que vira card pronto |
| `backlog.approvableStatus` | `proposed` | Status que o painel pode aprovar; a aprovação fica no card e o arquivo não muda |
| `backlog.doneStatus` | `done` | Status de spec entregue; uma dependência só conta como entregue com ele |
| `backlog.deliveredStatus` | `done` | Status da spec entregue: o card vai para Concluído na sincronização |
| `featuresDir` | `docs/features` | Onde ficam os artefatos de cada feature; `<featuresDir>/<slug>/spec.md` é uma spec entregue que a sincronização acha |
| `stages[].key` | — | Único, kebab-case; `spec` é reservada para a escrita de specs |
| `stages[].column` | — | Título da coluna |
| `stages[].command` | — | Slash command do repositório (`/develop`) |
| `stages[].agent` | — | Opcional; só informativo no card |
| `stages[].model` | `sonnet` | `opus`, `sonnet` ou `haiku` |
| `stages[].effort` | `medium` | `low`, `medium`, `high`, `xhigh`, `max` |
| `stages[].runners` | `local, cloud` | Executores permitidos para a etapa |
| `stages[].approval` | `none` | `none`, `optional` (o dono liga/desliga) ou `required` |
| `stages[].onRework` | — | Etapa **anterior** para onde o card volta em `needs_rework` |
| `stages[].onPrComment` | — | Comando disparado a cada comentário novo na PR |
| `stages[].pullRequest.autoResolveConflicts` | `true` | Com a PR em conflito com a base, o board roda o `onConflict` sozinho, uma vez por commit da PR. A Configuração do board pode desligar |
| `stages[].pullRequest.requireChecks` | `true` | Com `false`, o board mergeia pelo botão uma PR sem nenhum check na cabeça (repositório sem CI). Check com falha ou rodando continua bloqueando, e a proteção de branch do GitHub continua valendo |
| `stages[].onChecksFailed` | — | Comando que o board roda sozinho quando os checks da cabeça da PR terminam e algum falha, uma vez por commit |
| `stages[].verify.command` | — | Comando que o runner roda no worktree antes de aceitar o `success` da etapa (até 500 caracteres). Na segunda falha, a etapa fecha como `needs_rework` ou `failed`. Limites em [`CONTRACT.md`](CONTRACT.md) |
| `stages[].verify.timeoutMinutes` | `10` | Tempo máximo do comando, de 1 a 60. Passar dele conta como falha, e o prazo da etapa continua valendo |
| `limits.maxCheckFixRunsPerPr` | `2` | Correções automáticas de CI por PR, de 0 a 5; um push de pessoa zera a conta; 0 desliga |
| `specAuthoring.command` | `/spec` | Comando da coluna Rascunhos, que escreve a spec a partir do pedido |
| `specAuthoring.agent` | `estrategista-produto` | Autor dos eventos da escrita no card |
| `specAuthoring.model` / `effort` | `opus` / `high` | Modelo e esforço da escrita |
| `specAuthoring.runners` | `local, cloud` | Executores permitidos para a escrita |
| `specAuthoring.path` | `specs/features/{slug}.md` | Onde o agente grava a spec na branch do card; precisa conter `{slug}`. A sincronização também procura as specs abertas aqui |
| `limits.maxReworkLoops` | `2` | 0–5; depois disso o card fica *aguardando você* |
| `limits.maxStageRetries` | `2` | 0–3; novas tentativas automáticas de uma etapa que falha, depois de 30 s, 2 min e 5 min. 0 desliga. A Configuração do board pode trocar o valor sem editar o arquivo |
| `limits.maxTurnsPerStage` | `200` | Limite de turnos por execução |
| `environment.install` | — | Comando de instalação |
| `environment.setupScript` | — | Script de preparo do ambiente de nuvem |
| `flow.order` | `sequential` | `sequential` ou `free`; com `sequential`, a pessoa só leva o card para a etapa seguinte depois que a atual terminou com sucesso |
| `secretScan.enabled` | `true` | Varredura de segredo do runner local antes de commit e envio, com o Gitleaks da máquina; `false` desliga |
| `retention.imageDays` | `90` | Dias, a partir da saída do card do fluxo (Concluído ou Descartados), até o board apagar os prints das etapas e as imagens dos comentários; de 0 a 3650; 0 desliga |

Uma dependência passa a contar como entregue quando a spec dela, lida na base, tem o `doneStatus`. Depois do
merge da PR do card, o board relê o backlog sozinho se houver card em Tarefas que depende dele, por isso a
mudança de status precisa entrar na própria PR.
