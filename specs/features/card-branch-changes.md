---
id: card-branch-changes
title: Arquivos alterados da branch no detalhe do card
status: in-progress
value: alto
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/github/github-rest-client.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx"]
feature: card-branch-changes
updated: 2026-12-10
---

# Arquivos alterados da branch no detalhe do card

> **Resumo**
> - **O quê:** o detalhe do card mostra o que a branch dele mudou em relação à base: linhas adicionadas e removidas, número de arquivos e a lista de arquivos com status e +/- de cada um, com link para o GitHub.
> - **Por quê:** hoje o board permite fazer merge sem mostrar uma linha do que o agente mudou. Para saber se a etapa tocou 3 arquivos ou 60, é preciso abrir o GitHub.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop`

## Problema

Depois de Executando, Revisando e Testando, o card tem relatórios e artefatos, mas nada mostra o tamanho e o
alcance da mudança. O painel da PR mostra só "N commits", e o card que ainda não chegou em Aguardando PR não
mostra nem isso. Quem acompanha pelo celular, ou decide o merge pelo botão "Fazer merge", não vê se o agente
mexeu num arquivo que não devia (lockfile, `.github/`, regras do Firestore) nem se a mudança ficou muito maior
que a spec pedia. Hoje o merge pelo board ou é feito às cegas ou obriga a abrir o GitHub antes, e aí o botão
perde o sentido.

## O que já existe no repo

- `apps/api/(shared)/lib/github/github-rest-client.ts:531-540`: `compareBehindBy` chama `GET /compare/{base}...{sha}`
  com `per_page=1` e lê só `behind_by`. A lista de arquivos que a mesma resposta traz é descartada.
- `apps/api/(shared)/lib/github/github-rest-client.ts:500-509`: `getPullRequest` lê a PR. O GitHub devolve
  `additions`, `deletions` e `changed_files` nesse corpo, mas nenhum campo do repositório guarda esses números
  (busca por `additions`, `deletions` e `changed_files` em `apps/` e `packages/` sem resultado).
- `apps/app/.../boards/(components)/CardPullRequest.tsx:133-140`: o painel da PR mostra "{count} commits"; não há
  lista de commits nem de arquivos.
- `apps/app/.../cards/[slug]/CardDetailClient.tsx:166-176`: a branch aparece como texto.
- `docs/board/ACCESS.md`: o GitHub App já tem `Contents: read & write` e `Pull requests: read & write`. Ler o
  compare e a PR não pede permissão nova.
- **Lacuna:** nenhuma rota, tipo ou tela expõe os arquivos alterados nem os totais de linhas da branch do card.

## Referências

- [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web) (coletado em 2026-12-09): "the
  **Changes** card in the panel beside the chat shows the lines added and removed, such as `+42 -18`". Clicar nos
  números abre a visão de diff.
- [Codex cloud](https://learn.chatgpt.com/docs/cloud) (2026-12-09): depois da tarefa, dá para "Inspect changed files
  and check results".
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#construir-ou-adotar): o Vibe Kanban tem "revisão de diff e PR" no
  próprio board.
- Prevalência: 3 das 4 ferramentas de agente consultadas mostram as mudanças na tela da tarefa (Claude Code na web,
  Codex cloud, Vibe Kanban). No Cursor, a documentação oficial não confirma; só há relatos no fórum.
- [Compare two commits](https://docs.github.com/en/rest/commits/commits#compare-two-commits) (2026-12-09): a lista
  `files` traz `status`, `additions`, `deletions` e `changes` por arquivo e cobre até 300 arquivos por comparação.
  [Get a pull request](https://docs.github.com/en/rest/pulls/pulls) traz `additions`, `deletions` e `changed_files`.

## Proposta — corte de MVP

- [ ] Seção "Mudanças" no detalhe do card, visível quando a branch existe no remoto: `+A −D` e o número de
  arquivos, comparando a base do board com a cabeça da branch.
- [ ] Lista de arquivos com status (novo, alterado, removido, renomeado) e +/- de cada um. Cada arquivo abre no
  GitHub: na aba de arquivos da PR quando ela existe, senão na comparação.
- [ ] A leitura acontece quando a pessoa abre a seção, e o resultado fica guardado pela sha da cabeça. O poll do
  card não chama o GitHub nem lê o Firestore por causa dela.
- [ ] Acima de 300 arquivos, o card mostra os totais, avisa que a lista está cortada e leva ao GitHub.
- [ ] Quem tem papel `viewer` vê a seção (capacidade `view`).
- [ ] Estados vazio (branch sem commits além da base), carregando e erro do GitHub, com texto do dicionário.

### Fora do corte

- Diff linha a linha no board: o GitHub já faz isso bem, e o `patch` traria conteúdo de repositório privado para
  dentro do board.
- Comentar uma linha e mandar ao agente, como o Claude Code na web faz: no board, isso passaria pelo pedido ao
  refazer a etapa (`stage-rerun-feedback`), numa próxima fatia.
- Alerta para caminhos sensíveis (lockfile, `.github/`, regras): útil, mas a lista de caminhos é decisão por
  repositório; fica para depois de ver a lista simples em uso.
- Mudança por etapa (o que Executando mudou e o que Revisando mudou): exige guardar a sha de cada execução.
- Selo `+A −D` no card fechado do quadro.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo do resumo de mudanças (totais, arquivos, status, corte em 300) |
| `packages/sdk` | Ação para ler as mudanças de um card |
| `apps/api` | Rota de leitura sob `requireBoardApi` com capacidade `view`; chamada ao compare do GitHub App; cache pela sha |
| `apps/app` | Seção Mudanças no detalhe do card, com os três estados |
| `packages/internationalization` | Textos da seção e códigos de erro novos em `apiErrors` |
| Infra/env | Nenhuma permissão nova no GitHub App; nenhuma variável nova |

## Riscos e trade-offs

- Cada abertura da seção com sha nova custa uma chamada à API do GitHub pela instalação do App. O teto de
  requisições da instalação não foi reconferido nesta rodada; o cache pela sha e a leitura sob demanda mantêm o
  volume perto do número de vezes que alguém abre a seção.
- Depois do merge, a branch pode ser apagada. Com PR mergeada, a leitura usa a PR; sem PR e sem branch, a seção
  mostra o estado vazio.
- Nome de arquivo é dado do repositório. A tela renderiza como texto, nunca como HTML.

## Sinais de pronto

- Um card em Testando mostra `+A −D`, o número de arquivos e a lista, e os números batem com a comparação no
  GitHub para a mesma sha.
- Abrir o card duas vezes sem commit novo faz uma chamada ao GitHub, não duas.
- Um `viewer` vê a seção; uma pessoa sem acesso ao board recebe 404.

## Perguntas em aberto

- A seção começa aberta ou recolhida? **Recomendação:** recolhida; a lista e os totais carregam ao abrir.
- Mostrar a seção também em Tarefas, quando a branch ainda não existe? **Recomendação:** não; ela aparece a partir
  da primeira etapa que faz push.
