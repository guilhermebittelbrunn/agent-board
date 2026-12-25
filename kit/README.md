# kit — preparar um repositório para o agent-board

Tudo o que um repositório precisa para ser importado num board. Aplique com:

```bash
node kit/apply.mjs ../caminho/do/repositorio
```

O script tem três modos:

- sem flag: instala. Só cria o que falta e só insere a seção nos comandos que ainda não a têm. É idempotente;
- `--update`: troca o que o kit gerencia pela versão atual do kit. Mostra o diff de cada arquivo e pergunta
  `Apply these changes? [y/N]`; `--yes` grava sem perguntar. Sem terminal e sem `--yes`, mostra o diff, não
  grava e sai com 1;
- `--check`: compara, não grava e sai com 1 se algo diverge ou falta.

Sem terminal, o wizard "Criar board" faz o equivalente por uma PR de preparo (`chore/agent-board-setup`) a partir
do preset do ai-tooling e, se a pessoa quiser, adapta o pipeline à stack com `/adapt-pipeline` no runner local
(detalhes em [`docs/board/IMPORT.md`](../docs/board/IMPORT.md#pelo-wizard-repositório-sem-pipeline)). O kit deste
diretório segue sendo o caminho de quem tem o checkout.

Revise o diff no repositório alvo antes de commitar (numa branch de feature, nunca em `main`).

| Arquivo no repositório alvo | Origem | O que faz |
|-----------------------------|--------|-----------|
| `.kanban/kit-version` | `kit/.kanban/kit-version` | Versão do kit instalada (`KIT_VERSION`, em `@repo/kanban-contract`). O board lê esse arquivo e avisa na Configuração quando falta ou está atrás. Só é gravado quando nenhum trecho gerenciado diverge do kit |
| `.kanban/board.yml` | `kit/.kanban/board.yml` | Contrato com o board: etapas → comandos, modelos, branch base, backlog, limites. O `name` vira o nome da pasta |
| `.kanban/setup.sh` | `kit/.kanban/setup.sh` | Prepara o ambiente de nuvem (deps, agent-browser, firebase-tools) |
| `.claude/rules/board-mode.md` | `kit/.claude/rules/board-mode.md` | O que muda quando um comando recebe `--board <card-id>`: sem perguntas interativas, commit e push por etapa, relatório no card |
| `.claude/commands/resolve-conflicts.md` | `kit/.claude/commands/resolve-conflicts.md` | Comando do botão "Resolver conflitos" (`onConflict`): merge de `origin/<base>` na branch do card, gates e push; se não resolve, aborta o merge e termina com `failed`. Copiado só se faltar |
| Seção "Modo board" em `.claude/commands/{spec,analyze,develop,review,test,observe,mediate}.md` | `kit/commands/*.md` | Resumo, por etapa, de como aplicar a regra; inserida antes do primeiro `##`. O de `spec` é a escrita de specs na coluna Rascunhos |

## Gerenciado e modelo

O kit gerencia a regra `.claude/rules/board-mode.md` (arquivo inteiro) e o trecho entre
`<!-- board-mode:start -->` e `<!-- board-mode:end -->` de cada comando, inclusive `resolve-conflicts` e
`fix-checks`. `.kanban/board.yml`, `.kanban/setup.sh` e o resto de `resolve-conflicts.md` e `fix-checks.md`
(a linha de gates, por exemplo) são modelos: criados quando faltam e nunca sobrescritos nem comparados.

## Atualizar um repositório

Quando a Configuração do board avisar que o kit está desatualizado, ou depois de mudar o kit aqui:

```bash
node kit/apply.mjs ../caminho/do/repositorio --update
```

Confira o diff, responda `y`, faça o commit na branch base do repositório e clique em "Recarregar
configuração" no board: a versão lida de `.kanban/kit-version` sobe e o aviso some. Edição feita dentro dos
marcadores se perde, e é por isso que o diff aparece antes. Um comando com `<!-- board-mode:start -->` e sem o
marcador de fim tem o trecho trocado até o próximo título `## `, e a saída avisa. Um `## Modo board` sem
nenhum marcador não é tocado: a saída diz `unmarked` e o `--check` conta como divergência.

## Mudar um trecho gerenciado

Mude `kit/` e o `.claude/` deste repositório juntos, suba `KIT_VERSION` em
`packages/kanban-contract/src/kit.ts`, grave o número novo em `kit/.kanban/kit-version`, registre o digest novo
em `MANAGED_DIGESTS` no `packages/kanban-contract/__tests__/kitSync.test.ts` e rode
`node kit/apply.mjs . --update --yes` na raiz. O `pnpm --filter @repo/kanban-contract test` falha se o `.claude/`
divergir do kit ou se um trecho do kit mudar sem a versão subir.

## Depois de aplicar

1. Ajuste o `.kanban/board.yml`: colunas, modelos, `approval` da análise, `limits`.
2. Ajuste o `.kanban/setup.sh` ao que o repositório precisa na nuvem.
3. Cite a regra no `CLAUDE.md` do repositório, na lista de regras sempre em contexto.
4. Valide sem o board, com o modo local da regra:
   `claude -p "/analyze <spec> --board local"`, depois `/develop`, `/review` e `/test` com o mesmo slug.
   Perguntas e relatórios aparecem em `docs/features/<slug>/board/outbox.md`; respostas vão em `inbox.md`.
5. Instale o GitHub App do board no repositório e crie o board ([`docs/board/IMPORT.md`](../docs/board/IMPORT.md)).

## Nuvem (tarefas agendadas)

Na nuvem a sessão não tem o servidor `kanban`: a regra do modo board manda chamar as ferramentas por HTTP, com o
`apiUrl` e o `runToken` do bloco de disparo. Cada membro cria a tarefa agendada pelo guia em Minhas credenciais
(o prompt é o mesmo para todas as etapas) e usa o `.kanban/setup.sh` como script de setup do ambiente. O ambiente
precisa liberar o domínio da API; sem browser nele, a etapa de teste falha na validação visual e roda no runner
local.

## Escrita de specs no board

A coluna Rascunhos roda o comando do bloco `specAuthoring` do `board.yml` (padrão `/spec`). O
repositório precisa de um `/spec` com a seção "Modo board" deste kit, ou de outro comando que siga o mesmo
contrato: ler o pedido no `get_card`, os anexos com `get_attachment`, perguntar com `ask` e gravar a spec
em `specAuthoring.path` na branch do card. Quando a spec já existe na branch, o comando a ajusta a partir de
`feedback.request`, sem reescrever do zero. Sem `.claude/commands/spec.md`, o `apply.mjs` pula a seção e
avisa.

Com o kit 10, a escrita pode propor a divisão de um pedido grande: o agente pergunta no card e, com o "sim",
encerra a etapa com as partes em `complete_stage.split`, sem arquivo de spec. Repositórios num kit anterior
continuam gravando uma spec por pedido.

### Descoberta de specs

Na página Descobertas, o board roda o mesmo comando (`/spec`) sem slug: `/spec --board <id-da-descoberta>`. O
agente lê o repositório num checkout da base, sem branch própria, e entrega cada proposta pela ferramenta
`propose_spec`; o runner nega `git commit` e `git push` nessa sessão. A seção "Modo board" do `/spec` deste
kit já traz o trecho "Descoberta". Atualize o runner antes de usar a feature: um runner antigo ignora o tipo
da execução e monta o prompt com um slug vazio.

### Auditoria do backlog

O aviso de specs entregues e não arquivadas oferece uma auditoria: o board roda `/spec --sync --board <id-da-auditoria>`
num runner local, numa branch própria, e abre a PR do que foi arquivado. O comando precisa da subseção
"Auditoria do backlog" da seção "Modo board" deste kit, aberta pela linha `<!-- board-mode:backlog-audit -->`:
sem ela o board recusa a auditoria com `BACKLOG_AUDIT_KIT_OUTDATED`. Quem importou antes da versão 4 do kit roda
`node kit/apply.mjs ../caminho/do/repositorio --update` para receber a subseção. Atualize também o
runner: um runner anterior à auditoria não relata o tipo e a execução termina como `runner_outdated`.

A partir da versão 10, só essa auditoria escreve `specs/BACKLOG.md` e `specs/reference/AUDIT.md`. O fechamento
de uma spec no `/test` mexe só na spec, e o board a acha pela pasta.

## Etapa de PR

A etapa com `pullRequest` no `board.yml` (no kit, `pr`) é a de PR: ao entrar nela, o board abre a PR da
branch do card para `baseBranch` com o GitHub App, como rascunho quando `pullRequest.draft` é `true`, e
roda o comando da etapa (`/observe`). Comentário ou review novo na PR roda o `onPrComment` (`/mediate`),
até `limits.maxPrCommentRunsPerHour` vezes por hora (`0` desliga). Quando o comando da etapa termina, o
card fica parado nela até a PR ser mergeada (vai para Concluído) ou fechada sem merge (volta para o fim de
Tarefas). O board nunca mergeia sozinho: com a PR aberta, quem tem papel `operator` ou acima vê no card
"Marcar como pronta para review", "Atualizar com `<base>`", "Resolver conflitos" e "Fazer merge" (com
confirmação), e qualquer membro vê o estado da PR (em dia, atrás da base, em conflito) e o botão
"Sincronizar agora". O board também confere a PR no GitHub quando o card é lido, no máximo uma vez por minuto
por board, para o caso de o webhook se perder.

Três chaves da etapa controlam isso: `onConflict` (comando do botão "Resolver conflitos"; o kit traz
`/resolve-conflicts`), `pullRequest.mergeMethod` (`merge`, `squash` ou `rebase`; padrão `merge`) e
`pullRequest.requireChecks` (padrão `true`; com `false`, uma PR sem nenhum check, de repositório sem CI, pode
ser mergeada). Sem `onConflict`, o card mostra o conflito e o link para o GitHub, sem botão.

`onChecksFailed` liga a correção automática de CI, e o kit já o traz ligado com `/fix-checks`: quando todos os
checks da cabeça da PR terminam e algum falha, o board roda o comando, uma vez por commit e até
`limits.maxCheckFixRunsPerPr` vezes por PR (padrão 2; um push seu zera a conta). Depois do teto, o card espera
você. O board lê as suítes dos GitHub Apps e também os commit statuses, que é como a Vercel publica o deploy.

O `/fix-checks` lê o log de cada check com `gh run list`, `gh run view` e `gh pr checks` (só leitura; o runner
os libera sozinho, mas a máquina precisa ter o `gh` autenticado com acesso de leitura ao Actions do
repositório). Ele separa o que o código corrige (lint, formatação, typecheck, teste, build) do que não corrige
(limite de taxa do deploy, cota do Actions, segredo ausente, falha de infraestrutura do CI, check instável).
Corrige o primeiro grupo, roda os gates e dá push na branch do card, sem merge, rebase nem push forçado. Se nada
é corrigível, não commita: a execução não conta no teto da PR, e o card espera você com o motivo de cada check e
o que fazer, na linha do tempo. O `apply.mjs` copia o comando para `.claude/commands/fix-checks.md`; ajuste os
gates dele ao repositório. Para desligar, apague ou comente `onChecksFailed` no `board.yml`.

O App precisa da permissão `Commit statuses: read` e do evento `Status` para o board ver o deploy da Vercel.
Sem a permissão, o board segue só com as suítes.

Só uma etapa pode ter `pullRequest`, e ela tem de ser a última. Um board importado antes dessa chave
existir continua levando o card a Concluído quando a última etapa termina, até alguém acrescentar
`pullRequest` ao `board.yml` e recarregar o board na tela Configuração.

O App precisa de `Contents: Read and write` (merge e atualização da branch), `Pull requests: Read and write`, `Commit statuses: Read-only`, `Deployments: Read-only` e dos eventos `Pull request`, `Pull request review`,
`Issue comment`, `Check suite`, `Status` e `Deployment status` ([`docs/board/ACCESS.md`](../docs/board/ACCESS.md)). Sem `Deployments` e o evento, o card só não mostra o link do preview da PR. Sem a permissão de PR, o
card mostra o erro e um botão para tentar de novo, e o merge e a atualização respondem `GITHUB_APP_PERMISSION_MISSING`.

## Verificação da etapa

Com `verify` numa etapa do `board.yml`, o runner roda o comando no worktree antes de aceitar que ela terminou bem:

```yaml
    verify:
      command: npm run lint && npm test
      timeoutMinutes: 10 # de 1 a 60; o padrão é 10
```

A primeira falha volta para o agente com o final da saída. Na segunda, a etapa não fecha como sucesso. Depois de
mudar o arquivo, use "Recarregar configuração" no board e atualize o runner: um runner antigo aceita a etapa sem
medir, e o relatório diz "Não medido". Com sandbox ligado no board, o comando não roda.

- O comando roda na sua máquina com o seu usuário, e vagas em paralelo rodam vários ao mesmo tempo. Evite comando que
  abre porta fixa.
- O final da saída aparece no card. O runner mascara segredos de formato conhecido; não use um comando que imprime
  variáveis de ambiente ou credenciais.
- Ele mede os arquivos do worktree, com ou sem commit, e a branch controla o que o comando chama. Não substitui o CI
  nem a revisão.

## Repositórios com outro pipeline

O board só conhece o `board.yml` e o contrato das ferramentas (`get_card`, `ask`, `complete_stage`…). Um
repositório com outros comandos funciona se cada comando listado em `stages` respeitar a regra do modo board.
