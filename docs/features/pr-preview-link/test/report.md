# Relatório de teste: link do deploy de preview da PR

Branch `feat/pr-preview-link`, modo board dentro de um ciclo. A etapa rodou testes, criou 7 testes novos e percorreu o app numa pilha própria. Nenhum defeito de código encontrado.

## Resultado

Todos os 12 critérios passam. Três itens ficam 🔒 não verificados por falta de ambiente real: payload de um `deployment_status` do GitHub, abertura da nova aba ao clicar no link e foco visível do link do card. Detalhes abaixo.

## Testes executados

| Comando | Resultado |
|---|---|
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 796 testes passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passam |
| `pnpm --filter api test` | 178 arquivos, 2464 testes passam (2457 antes desta etapa, mais 7 novos) |
| `pnpm --filter app test` | 212 arquivos, 1870 testes passam |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passam; nenhum `error.code` novo no diff |
| typecheck de `app`, `api`, `@repo/sdk`, `@repo/kanban-contract`, `@repo/internationalization` | sem erro |
| `pnpm check` | 1548 arquivos, sem problema |
| `pnpm test` (raiz, turbo, sem `--force`) | 12 de 14 tarefas passam; falha só `api#test:emulator`, por ambiente (abaixo) |
| `pnpm stack:run pnpm --filter api test:emulator` | 18 arquivos, 205 testes passam |

`pnpm test` na raiz falhou em `api#test:emulator` com "Firestore and Storage emulators must be either both running or both stopped": a porta 8080 estava ocupada por um processo que não é meu (emulador do usuário ou de outro worktree; 9199 estava livre). É ambiente, não código. Não toquei no processo. A mesma suíte, na pilha própria do `stack:run`, passou inteira.

A diferença de 797 para 796 testes em `@repo/kanban-contract` em relação ao handoff vem do caso "removes the environment on inactive", que a revisão apagou junto com o comportamento.

## Testes criados

Arquivos alterados: `apps/api/__tests__/pullRequestWebhook.test.ts` (5 casos) e `apps/api/__tests__/githubWebhookRoute.test.ts` (2 casos).

- `inactive` chegando a um card que tem o preview: responde `handled: false` e o preview continua com `success` e o `statusId` original.
- Dois ambientes diferentes ficam como dois itens.
- Status atrasado (`statusId` menor) não desfaz o `success` mais novo.
- `deployment_status` sem `deployment` responde `ok: false` com `GITHUB_WEBHOOK_PAYLOAD_INVALID`.
- Card com a PR fechada não recebe preview (`handled: false`).
- Rota: `deployment_status` repetido com o mesmo `X-GitHub-Delivery` responde 200 com `repeated: true` e chama o handler uma vez.
- Rota: recusa do handler por payload fora de forma vira 400 `GITHUB_WEBHOOK_PAYLOAD_INVALID`.

A lista de eventos do mock de `isPullRequestWebhook` no teste de rota ganhou `deployment_status`.

### Decisão de nível

Tudo na faixa barata (repositório e guard simulados, Firestore em memória no teste do handler). Não criei teste de emulador: o objeto do teste é a regra do evento, e o `pullRequestDocument` com `Timestamp` já é o mesmo caminho dos checks. A gravação real foi conferida na passada do e2e: lendo o documento do card no emulador, vieram os previews com ambiente, estado, ids e link esperados. Módulos tocados sem teste novo:

- `card.mapper.ts`: `cardMapper.test.ts` já cobre `previews` com `Timestamp`, item inválido, link fora da regra e filtro pela cabeça.
- `githubWebhookPayload.mjs`: `githubWebhookScript.test.ts` já cobre os três tipos novos.
- `pullRequest.ts` (contrato): `pullRequest.test.ts` cobre os eventos, a ordem, o teto de 5, `safePreviewUrl`, `previewSummary` e `headPreviews`.
- `CardPullRequest.tsx` e `BoardCardItem.tsx`: `cardPullRequest.test.tsx` cobre sem preview, pronto com link, sem URL, PR fechada, um, três e card em Tarefas.

## Verificar no `/test` (lista do review)

1. **`inactive` não apaga o preview: confirmado.** Com os três ambientes gravados, enviei `deployment_status` `inactive` para o sha da PR: resposta `200 {"data":{"handled":false}}` e o documento no emulador manteve os três previews. Também coberto pelo teste novo do handler. Se o GitHub manda `inactive` para o deployment da primeira PR quando a segunda publica no mesmo ambiente: 🔒, sem repositório com Vercel.
2. **Fluxos 1 a 7 da §8: confirmados.** Veja a seção de evidências. O fluxo 1 (card sem preview) foi visto depois do `synchronize`, não antes: o primeiro webhook saiu antes do print de base.
3. **Push troca o link: confirmado**, com uma ressalva do emulador. `synchronize` apagou os previews do card e do detalhe; `preview-success` seguinte trouxe o link do sha novo. Na leitura seguinte do quadro, a sincronização com o GitHub de exemplo voltou a cabeça para o sha original (o `sample-app` fake não anda com o push) e escondeu o preview do sha novo, como o contrato manda. Reenviei `preview-success` e o link voltou. Isso é artefato do GitHub fake; no GitHub real a cabeça lida bate com a do push.
4. **Tema claro, escuro e 375 px: confirmado.** Contraste medido do ponto contra o fundo do card (razão calculada pelas cores renderizadas):

   | Ponto | Escuro | Claro |
   |---|---|---|
   | pronto (`bg-success`) | 8,37 | 5,85 |
   | pendente (`bg-muted-foreground`) | 7,08 | 6,00 |
   | falhou (`bg-destructive`) | 6,28 | 6,36 |
   | texto do link | 7,08 | 6,00 |

   Nome de ambiente com 98 caracteres: no card, trunca (`max-w-32`) com reticências sem quebrar a linha da PR; no detalhe, trunca antes do rótulo de estado. Em 375 px o card mostra "PR #2147 / Preview – api / Preview – web / +3" em duas linhas, sem estourar a coluna.
5. **Arrastar segurando o link: confirmado.** Arrastei o link do preview até a coluna Testando: abriu o diálogo "Disparar a etapa Testando?", a URL não mudou e nenhuma aba nova apareceu. Cancelei e o card continuou em Aguardando PR.
6. **Entrega repetida: confirmado pela rota real.** Mesmo `X-GitHub-Delivery` duas vezes: primeira `{"handled":true}`, segunda `200 {"handled":false,"repeated":true}`. A lacuna "teste de rota" também fechou em unit (acima).
7. **Payload real de `deployment_status`: 🔒 não verificável.** Não havia GitHub App com Vercel no ambiente. Os campos usados vêm do schema REST do lockfile e do script do emulador. Fica pendente para o primeiro repositório real.

Item do handoff sem repro próprio: "link abre em nova aba ao clicar". Clique no link do card não listou aba nova no `agent-browser` (o destino é um domínio de exemplo sem rede). Só o DOM foi medido: `target="_blank"`, `rel="noopener noreferrer"`. 🔒 o gesto em si.

## Evidências e2e

Ambiente: pilha própria do `pnpm stack:up`, portas app 60815, API 60816, Auth 60817, Firestore 60818 (websocket 60819), Storage 60820, hub 60821, logging 60822. Para enviar webhooks reais, parei só a API da pilha (processo que o `stack:up` tinha subido) e a subi de novo na mesma porta com `GITHUB_WEBHOOK_SECRET` aleatório, porque a pilha sobe sem segredo e a rota responde 503. JDK 21 exportado (`/opt/homebrew/opt/openjdk@21`); sem isso o `stack:up` falha com a mensagem de Java.

Conta usada: `qa-pr-preview@example.com`, login pelo popup do GitHub do emulador; vive só no emulador e foi destruída com ele. Nenhuma credencial gravada. Board `agent-board-demo/sample-app` importado, card `search-cards` levado até Aguardando PR pelo executor fake (PR #2147).

Percurso, em ordem (prints em `test/e2e/`):

- **Pendente** (`02-*`): card mostra ponto cinza, "Preview" e, para leitor de tela, "preview em andamento". Detalhe: linha "Preview – github-actions" com "Em andamento", acima de "Checks".
- **Pronto** (`03-*`): ponto verde; link com `href` `https://github-actions-preview.example.com/`, `target="_blank"`, `rel="noopener noreferrer"`, `draggable=false`, `title` "Abrir Preview – github-actions em nova aba". Com um preview só, o card mostra o texto "Preview"; com mais, o nome do ambiente.
- **Dois ambientes** (`04-*`): `Preview – github-actions` pronto e `Preview – api` falhou (ponto vermelho, "Falhou").
- **Três ambientes** (`05-*`): o card mostra os dois primeiros e "+1"; o detalhe lista os três com "Pronto", "Falhou" e "Em andamento".
- **Nome longo, tema claro e 375 px** (`06-*`, `07-*`): descrito no item 4. Com cinco ambientes o card mostra dois e "+3".
- **Escuro em 375 px** (`08-*`): mesmo arranjo, legível.
- **Push** (`09-*`, `10-*`): depois de `synchronize` o card mostra "checks pendentes" e nenhum preview; depois de `preview-success`, "Preview" com ponto verde.
- **Lista** (`11-dark`): na visão Lista o texto da página não contém "Preview".

Webhooks enviados direto à rota assinada:

| Caso | Resposta | Efeito no card |
|---|---|---|
| `inactive` do sha da PR | 200 `handled: false` | previews intactos |
| Sha que nenhuma PR aberta tem | 200 `handled: false` | nada gravado |
| `environment_url: "javascript:alert(1)"` com `target_url` válido | 200 `handled: true` | link gravado é o `target_url`; `javascript:` nunca vai ao DOM |
| Mesma entrega duas vezes | 200 `handled`, depois 200 `repeated: true` | uma gravação |
| Sem `deployment` | 400 `GITHUB_WEBHOOK_PAYLOAD_INVALID` | nada |
| Assinatura inválida | 401 `GITHUB_WEBHOOK_SIGNATURE_INVALID` | nada |
| Estado `weird` | 200 `handled: false` | nada |

Seis prints foram enviados ao card com `agent-board-upload`: card claro, card escuro, detalhe claro, detalhe escuro, card em 375 px claro e escuro. Nos prints só aparece a conta de QA ("QA").

Papéis: só a visão do dono foi percorrida. Que `viewer`, `operator` e `maintainer` veem o mesmo está garantido por não haver ação nem guard novo (o componente não lê papel), mas não abri o app com esses papéis. 🔒 medição por papel.

## Qualidade visual (Impeccable)

Aplicada de forma enxuta sobre as telas tocadas, na mesma passada: medi contraste, truncamento e responsivo e li o DOM. Não rodei `impeccable detect` nem `sloplint`, e não abri os playbooks completos de `critique` e `audit`; as notas abaixo são minhas, a partir do que medi. Nenhum achado alto.

| Dimensão | Nota (0–4) | Base |
|---|---|---|
| Acessibilidade | 3 | contraste ≥ 5,8:1 nos dois temas; estado em texto (`sr-only` no card, visível no detalhe); foco visível do link do card não medido |
| Tema claro/escuro | 4 | três tons legíveis em ambos |
| Responsivo | 4 | 375 px sem quebra |
| Anti-padrões | 4 | reaproveita ponto e tokens dos vizinhos; sem animação nova além do pulso sob `motion-safe` |

Achados médios e baixos, não bloqueiam:

- **Médio.** Card, `BoardCardItem.tsx` (`PreviewLinks`): o estado do preview chega ao usuário que enxerga só pela cor do ponto (verde, vermelho, cinza); o texto está `sr-only`. Quem não distingue vermelho de verde precisa abrir o detalhe ou passar o mouse (o `title` traz só o nome do ambiente). O ponto dos checks ao lado tem o mesmo limite.
- **Baixo.** Card: com mais de dois ambientes, o "+N" esconde os deploys mais recentes, porque a lista guarda os ambientes mais antigos primeiro; no teste, o card mostrava um ambiente falho e um pendente e escondia três prontos. Ordenar por `at` descendente em `previews` ou no `slice` resolveria.
- **Baixo.** Detalhe, `CardPullRequest.tsx`: o ambiente que recebe status novo vai para o fim da lista (`withPreview` remove e reanexa), então as linhas trocam de ordem a cada atualização.
- **Baixo.** `BoardCardItem.tsx`: o link do preview não tem classe de foco própria, ao contrário do título do card (`focus-visible:ring-2`). Foco por teclado ficou 🔒 não medido.
- **Baixo.** `+N` sem rótulo de leitor de tela (já anotado na revisão).

## Ambiente do e2e

Portas da saída do `stack:up`: 60815, 60816, 60817, 60818, 60819 (websocket do Firestore), 60820, 60821, 60822. A API subida à mão em 60816 foi encerrada pelo grupo de processos que eu iniciei; depois `pnpm stack:down` respondeu "pilha derrubada; portas 60815, 60816, 60817, 60818, 60819, 60820, 60821, 60822 liberadas", e conferi com `nc` que 60815 a 60818 e 60820 não respondiam. O `stack:run` das suítes de emulador liberou suas próprias portas no fim. A porta 8080 estava ocupada por terceiro durante a etapa e continua assim.

## Lacunas herdadas

- Teste de rota com `deployment_status` pela assinatura e pela deduplicação: **fechada** (teste novo em `githubWebhookRoute.test.ts` e medição na rota real).
- `handlePullRequestWebhook` com `inactive` chegando a card que tem o preview: **fechada** (teste novo).
- Parser e handler com repositório em memória: **fechada** (já era, conferida).
- Payload real de `deployment_status`: **continua aberta**, depende de repositório com Vercel e do App com a permissão `Deployments: Read-only`.
- `inactive` real do GitHub com duas PRs no mesmo ambiente: **continua aberta**, mesma dependência.
- Papéis `viewer`, `operator`, `maintainer` na tela: **continua aberta** (sem código novo por papel).
- Foco por teclado no link do card: **continua aberta**.

## Estado de dev alterado

Só no emulador, que morreu com a pilha. Nenhum dado em projeto Firebase real. Nada novo para `docs/PRE-PRODUCTION.md`: a conta de QA é de emulador. Pendências de infra do plano seguem as mesmas: assinar o evento `Deployment status` e dar `Deployments: Read-only` ao GitHub App, e ter a integração do provedor de preview publicando deployments no GitHub.
