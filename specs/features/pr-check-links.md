---
id: pr-check-links
title: Link de cada check da PR no card
status: in-progress
value: médio
effort: P
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/github/github-rest-client.ts", packages/kanban-contract/src/pullRequest.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx"]
feature: pr-check-links
updated: 2026-12-14
---

# Link de cada check da PR no card

> **Resumo**
> - **O quê:** cada check no painel da PR do card vira um link para o log ou a página de origem dele, e, numa segunda fatia, o painel mostra o link do deploy de preview da cabeça da PR.
> - **Por quê:** quando o CI falha e a correção automática desiste, ou quando a pessoa quer ver a tela nova pelo celular, o board mostra o nome do check e o resultado, mas não leva a lugar nenhum.
> - **Status:** `in-progress` · valor médio · esforço P · time · plano em [`docs/features/pr-check-links/analyze/plan.md`](../../docs/features/pr-check-links/analyze/plan.md)
> - **Próximo passo:** `/develop pr-check-links`

## Problema

O painel da PR lista os checks com nome e conclusão. Quando um fica vermelho e o `/fix-checks` conclui que não é
corrigível por código (cota, segredo ausente, deploy recusado), o card espera a pessoa, que precisa abrir o
GitHub, achar a PR, a aba de checks e o job certo. O deploy de preview da Vercel chega ao board como commit
status, com o endereço da página de origem, e o board joga esse endereço fora. Quem acompanha pelo celular, que é
o caso do gate G3, não tem como ir do card até o log ou até o app publicado.

## O que já existe no repo

- `apps/api/(shared)/lib/github/github-rest-client.ts:542-563`: `listCheckSuites` guarda `app`, `name`,
  `conclusion`, `headSha` e `at` de cada suíte; nenhum link.
- `apps/api/(shared)/lib/github/github-rest-client.ts:565-581`: `listCommitStatuses` guarda `context`, `state` e
  `description`. O `target_url` que o GitHub devolve em cada status é descartado.
- `packages/kanban-contract/src/pullRequest.ts:44-51`: o tipo `PullRequestCheck` não tem campo de link.
- `apps/app/.../boards/(components)/CardPullRequest.tsx:216-235`: o painel mostra nome e conclusão, sem link por check.
- `docs/board/ACCESS.md`: o App já tem `Checks: read` e `Commit statuses: read`, esta citada justamente para o
  deploy da Vercel. Os links de check não pedem permissão nova.
- Busca por `deployment`, `target_url`, `details_url` e `environment_url` em `apps/` e `packages/`: sem resultado.
- **Lacuna:** o board lê o estado do CI, mas não o caminho até ele.

## Referências

- [Commit statuses](https://docs.github.com/en/rest/commits/statuses) (coletado em 2026-12-09): `target_url` "will
  be linked from the GitHub UI to allow users to easily see the source of the status"; o endpoint combinado
  devolve `target_url` por status.
- [Check runs](https://docs.github.com/en/rest/checks/runs) (2026-12-09): a lista de check runs de uma ref traz
  `html_url` e `details_url` por run, até 100 por página.
- [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github) (2026-12-09): cada push numa PR ganha uma URL
  de preview própria, e a integração usa a API de Deployments do GitHub.
- [Deployment statuses](https://docs.github.com/en/rest/deployments/statuses) (2026-12-09): o campo
  `environment_url` guarda o endereço do ambiente. A página não diz qual permissão de GitHub App a leitura exige.
- O próprio GitHub liga cada status à origem dele na tela da PR. A prevalência entre ferramentas de agente não
  foi levantada para este ponto.

## Proposta — corte de MVP

- [ ] Cada check do painel da PR tem link: commit status leva ao `target_url`; suíte de GitHub App leva à página
  do check run da cabeça (o que falhou, quando houver falha).
- [ ] Check sem link conhecido aparece como hoje, sem link quebrado.
- [ ] O link abre em nova aba e só aceita `https`.
- [ ] No relatório do `/fix-checks` com checks não corrigíveis, cada check citado usa o mesmo link.

### Fora do corte

- **Segunda fatia, preview do deploy:** um link "Abrir preview" no painel da PR, lido do `environment_url` do
  último deployment da cabeça. Fica fora porque provavelmente exige a permissão `Deployments: read` no App (a
  documentação não confirma) e uma nova aprovação da instalação em cada repositório.
- Mostrar o log do check dentro do board.
- Rodar de novo um check pelo board.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Campo opcional de link em `PullRequestCheck` |
| `packages/sdk` | Nenhum além do tipo que já reexporta o contrato |
| `apps/api` | Guardar `target_url`; ler o link do check run da suíte; validar `https` |
| `apps/app` | Link em cada linha do painel da PR e no relatório dos checks |
| `packages/internationalization` | `aria-label` do link ("Abrir o check X no GitHub") |
| Infra/env | Nenhuma para o MVP; a segunda fatia pode pedir `Deployments: read` no GitHub App |

## Riscos e trade-offs

- Ler os check runs da suíte é uma chamada a mais por atualização da PR. Para não gastar chamada a cada poll, o
  link pode ser lido só quando a suíte muda de conclusão.
- `target_url` é escrito por quem publica o status, que pode ser qualquer integração com acesso ao repositório. O
  board aceita só `https` e mostra o domínio no título do link.

## Sinais de pronto

- Numa PR com CI vermelho, clicar no check que falhou abre a página do job no GitHub.
- O status da Vercel no painel abre a página do deploy.
- Um status sem `target_url` aparece sem link e sem erro.

## Perguntas em aberto

- Entra a segunda fatia (preview do deploy), mesmo com a permissão nova no App? **Recomendação:** sim, como spec
  separada depois desta, quando a permissão for confirmada no `/analyze`.
- Suíte com vários check runs: um link por suíte ou um por run? **Recomendação:** um por suíte, apontando para o
  run que falhou ou, sem falha, para o primeiro.
