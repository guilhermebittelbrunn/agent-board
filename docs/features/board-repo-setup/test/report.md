# Relatório de teste: board-repo-setup

Branch `feat/board-repo-setup` (não protegida). Etapa `review` fechada como `done`; `develop` está `partial`.

## Resultado

**Bloqueado (`needs_rework`).** Dois defeitos de código e uma parte do plano que o `develop` não entregou:

1. **O botão "Seguir sem adaptar" e o aviso de runner ausente não aparecem sozinhos.**
   `RepoSetupProgress.tsx:36-38` decide por `Date.now() - Date.parse(queuedAt) >= 120_000` durante o render e
   não há timer. O polling de 3 s devolve dados idênticos, o React Query mantém a referência e o componente não
   renderiza de novo. No e2e, com a adaptação ligada e sem runner, a tela ficou em "Adaptando o pipeline ao
   repositório" por 2 min 30 s sem o botão. Depois de recarregar a página o aviso e o botão apareceram. O teste
   de unidade passa porque monta o componente com `queuedAt` já vencido. Correção sugerida: um estado com
   `setTimeout` até `queuedAt + 120 s` (ou um `useNow` com tick) que force o render.
2. **Maintain termina num erro, não no aviso do plano.** Com `qa-maintainer` num repositório com `board.yml`
   (`sample-app`), a tela mostra o título "Ler o board.yml", o subtítulo "As colunas do board saem deste
   arquivo. Corrija o que estiver errado no repositório e leia de novo." e a mensagem "Só quem é admin no
   repositório do GitHub pode criar ou recarregar o board. (Código do erro: &lt;uuid&gt;)". Falta o aviso com
   link para repassar a um admin e falta o passo 3 rotulado (o indicador diz "Passo 2 de 2"). É o que o
   handoff e a revisão já apontavam; o `/test` confirma e mede.
3. **Parte do plano fora da entrega** (registrada, não é regressão): passo 3 do wizard e a tela de admin/maintain
   (item 2), e a varredura por relógio para fechar run de setup que ninguém lê.

Corrigido nesta etapa, em arquivo de teste: o `vitest.emulator.config.mts` da API não tinha o alias de
`@repo/kanban-contract/board-config-yaml` que o `vitest.config.mts` tem. Sem ele, `agentContract.emulator.test.ts` e
`runnerClaim.emulator.test.ts` falhavam com `Unknown file extension ".ts"` (a cadeia `agent-guard` → código do
setup importa o subpath). O `test:emulator` rodava no CI e teria falhado.

## Testes executados

JDK: o `java` do PATH é o 17; usei `JAVA_HOME=/opt/homebrew/opt/openjdk@21` e o emulador subiu.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 225 arquivos, 2005 testes, passou (antes dos testes novos) |
| `pnpm --filter api test` | 196 arquivos, 2651 testes, passou (antes dos testes novos) |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou |
| `pnpm --filter app\|api\|runner\|@repo/sdk\|@repo/kanban-contract\|@repo/internationalization typecheck` | sem erro (após corrigir tipos dos meus testes) |
| `pnpm check` | 1662 arquivos, sem achados |
| `pnpm test` (root) | 1ª execução: 12 de 14 tarefas, `api#test:emulator` falhou por motivo de ambiente (ver abaixo) |
| `pnpm turbo run test` | 13 tarefas, 13 passaram (11 em cache), sem emulador |
| `pnpm stack:run pnpm test` | app 226 arquivos/2007; api 198/2695; runner 437; kanban-contract 900; sdk 16; design-system 171; auth 211; e2e (unit) 40; `test:emulator` 2 arquivos falharam (alias, acima) |
| `pnpm stack:run pnpm --filter api test:emulator` (após o alias) | 22 arquivos, 215 testes, passou |

O primeiro `pnpm test` falhou porque o emulador do Firestore do usuário (PID de outro processo, porta 8080)
estava de pé sem o de Storage; não encerrei esse processo. O `stack:run` reserva portas próprias e contornou isso.

Sem `--force`; cache do turbo usado onde havia.

## Testes criados

- `apps/api/__tests__/repoSetupRoutes.test.ts`: 38 testes. Rotas `verify`, `detection`, `POST /boards/setup`,
  `[id]` (GET), `retry`, `merge` e `skip-adaptation`, com `vi.mock` do guard, do repositório, do client do
  GitHub e do writer.
- `apps/api/__tests__/setupWebhook.test.ts`: 6 testes. Merge, close sem merge, evento que não é close,
  repositório sem preparo, instalação diferente, PR diferente.
- `apps/app/__tests__/repoSetupStepResume.test.tsx`: 2 testes. O passo abre o andamento com `detection.setupId` e
  mostra o formulário sem ele.

Rodando tudo: app 226 arquivos/2007 testes; api 198/2695.

## Decisões de custo de teste

Nenhum teste da faixa cara foi criado. Cada rota nova está coberta em `repoSetupRoutes.test.ts` com
repositório e guard mockados, que já prova validação, `error.code`, status, papel (maintain, write, none) e
ownership do preparo. O `test:emulator` existente cobre a infra e passou sem teste novo: a coleção `repoSetup` não
adiciona consulta com índice nem mexe nas rules.

| Módulo tocado | Decisão |
|---------------|---------|
| Rotas `boards/setup/**` | Teste de rota com mocks (`repoSetupRoutes.test.ts`) |
| `repo-setup-open.ts` | Coberto pelo `POST` (503, 403, 409, 422, 202), com `preset-source` e `repo-detection` mockados |
| `repo-setup-access.ts` | Já tinha `repoSetupAccess.test.ts`; as rotas exercitam o módulo real |
| `setup-webhook.ts` | `setupWebhook.test.ts` |
| `RepoSetupStep` | `repoSetupStepResume.test.tsx` (retomada) |
| `setup-writer.ts`, `setup-sources.ts` | Sem teste novo: o writer já tem `setupWriterAdaptation.test.ts` contra o fake; retomada, binário em blob, pausa e 403/429 seguem sem teste |
| `NewBoardClient`, `RepoSetupFileList` | Sem teste novo (ver lacunas) |

## Verificar no `/test`

1. **Fluxo inteiro no emulador com preset de fixture.** Confirmado até o passo "Fazer merge". Passo 2 com a
   checklist, formulário e prévia válida; `Abrir PR de preparo` levou a "Preparando o repositório" e a "A PR está
   pronta para o merge" em menos de 15 s; "Fazer merge" trocou o botão para "Continuar para criar o board".
   Derrubado no que vem depois: o clique em "Continuar" não saiu da tela, porque o fake do GitHub só marca a PR
   como mesclada e não copia a árvore da branch para a base (`mergePullRequest` em `github-fake-client.ts`). A
   detecção continua `needs_setup` e o `RepoSetupStep` mantém o andamento. Prévia com colunas e "Criar board"
   depois do merge: 🔒 não verificável sem GitHub real ou um fake que aplique o merge. Observação de produto:
   se a detecção voltar `needs_setup` depois de um merge (atraso de propagação no GitHub real), a tela não diz
   nada e o usuário clica sem efeito.
2. **Recarregar o andamento.** Confirmado em `ready` (voltou a "A PR está pronta para o merge"), em `adapting`
   (voltou ao andamento, com o botão depois do reload) e em `merged` (voltou ao formulário, `setupId` nulo).
   `writing` com retomada de `skillsDone`: 🔒 (a escrita no fake leva segundos).
3. **Conta maintain.** Confirmado: prepara a PR (andamento chegou a `adapting` e `ready` com `qa-maintainer`) e,
   num repositório com `board.yml`, vê exatamente: "Só quem é admin no repositório do GitHub pode criar ou
   recarregar o board. (Código do erro: &lt;uuid&gt;)". O critério 9 do plano falha em parte (sem link, sem aviso
   de admin, sem passo 3).
4. **`BOARD_PRESET_REF` vazia.** API confirmada por teste (`REPO_SETUP_PRESET_NOT_CONFIGURED`, 503, na detecção e no
   `POST`). O aviso `unavailable` só com `board.yml` ausente: 🔒, não percorri o wizard sem a variável e
   `NewBoardClient` não tem teste.
5. **Preparo repetido e branch existente.** Confirmado: `REPO_SETUP_IN_PROGRESS` (409) em teste de rota;
   reabrir depois do merge mostra "A branch chore/agent-board-setup já existe no repositório. Apague-a ou use a
   PR que ela já tem. Detalhe: chore/agent-board-setup" com "Tentar de novo" e "Voltar ao formulário". O nome
   aparece duas vezes na mensagem.
6. **Webhook `closed`.** Confirmado em unidade (merge → `merged`, sem merge → `closed`, instalação e PR
   conferidas). Com assinatura do GitHub: 🔒.
7. **Adaptação com runner.** Sem runner: o run entra em `adapting` e o aviso/botão **não** aparecem sozinhos
   (defeito 1); depois de recarregar, "Nenhum runner seu pegou a adaptação. Ligue o runner nesta máquina ou siga
   sem adaptar: o pipeline fica como veio do preset." e "Seguir sem adaptar"; o clique levou a "Fazer merge" em
   menos de 8 s. Com runner e o card "Ocupado com a adaptação de um repositório": 🔒 (nenhum runner de pé).
   Runner que some, 3 min: só em teste de unidade (`setupAdaptation.test.ts`).
8. **Adaptação real contra o GitHub** (`/adapt-pipeline` sem `get_card`, commit na branch, `headSha`): 🔒 exige
   repositório real e Claude Code no runner.
9. **GitHub real** (`getTree` com a branch codificada, listagem sem token, `truncated`, cota com polling de
   3 s): 🔒 só no GitHub real. O consumo da cota não foi medido.
10. **UI do passo 2 e do andamento.** Confirmado: 1440 px e 390 px, claro e escuro. Em 390 px a largura do
    documento é 375 px (sem rolagem horizontal); formulário e prévia empilham; a barra fixa quebra em duas
    linhas e não cobriu o último campo na tela inferior. "Ver PR no GitHub" é um `<a>` para
    `https://github.com/agent-board-demo/no-kanban/pull/8424`; `target` e `rel` não foram inspecionados.

## Evidências e2e

Pilha própria (`pnpm stack:up`), cliente fake do GitHub, emulador do Auth, preset de fixture. A API subiu com
`BOARD_PRESET_REF=generic/v1.0.0` e `GITHUB_APP_SLUG` preenchidos: apliquei os dois no `apps/api/.env.example`
só durante o teste e restaurei com `git checkout` (o arquivo está limpo). Contas de QA: só no emulador, e-mails
`qa-board-repo-setup@example.com` (admin) e `qa-board-repo-setup-maint@example.com` (maintain); o emulador as
descarta no `stack:down`. Nenhuma senha.

- `01-passo1-light.png` a `16-seguir-sem-adaptar-dark.png` em `docs/features/board-repo-setup/test/e2e/`
  (ignorados pelo git). Enviados ao card: passo 2 desktop escuro e claro, passo 2 em 390 px claro e escuro, andamento
  "pronta para o merge", maintain com erro, falha `REPO_SETUP_BRANCH_EXISTS` e "Seguir sem adaptar".
- Passo 1: com 3 repositórios na aba "Com o App", `owner/inexistente` mostra "O GitHub App ainda não está neste
  repositório" com o link "Instalar o App". Um repositório conhecido colado na aba "Colar link" levou a
  navegação para `github.com` (redirecionou para a instalação); não consegui ler a mensagem inline de `foo`.
- Passo 2 (`no-kanban`): oito itens "Não encontrado", "lido de main", "0 de 2 skills do pipeline", rodapé "6 novos ·
  0 com seção adicionada · 0 mantidos", "Arquivos (4)". "Adaptar à stack lendo o código" começa ligado.
- A tela de maintain com erro: a mensagem traz o texto "Código do erro:" seguido de um UUID, que não ajuda
  quem lê.

Ambiente: portas da primeira pilha 51196 a 51203; da segunda 51399 a 51406; da terceira 52172 a 52179 (app 52172,
API 52173). O `stack:down` liberou as portas das três (saída: "pilha derrubada; portas … liberadas") e
`firebase.test-stack.json` sumiu da raiz. O `stack:run` liberou as suas.

## Qualidade visual (Impeccable)

Percorri as telas pelo `agent-browser` com a régua do `critique` e do `audit` em modo Operate; o
`scripts/impeccable detect` e o `sloplint` não foram executados, nem o contraste foi medido por ferramenta. Notas
por observação, sem pontuação 0 a 4 (não medida por ferramenta):

- Achado alto: nenhum. O estado de erro, o vazio e o de carregamento existem; foco e contraste não mostraram
  falha visível, mas não medi.
- Médio: no andamento, o título fica "Preparando o repositório" também quando a PR já está pronta para o merge e
  quando está adaptando; a frase abaixo corrige, o título não. `RepoSetupProgress.tsx` (~linha 140).
- Médio: a tela de maintain usa o título e o subtítulo da leitura do `board.yml` para um erro de permissão
  ("Corrija o que estiver errado no repositório"), o que induz a ação errada. `NewBoardClient.tsx`.
- Baixo: no formulário, o switch "Adaptar à stack lendo o código" fica ao lado do rótulo, enquanto o de
  "Escrever specs pelo board" fica à direita da linha. Dois alinhamentos para o mesmo componente.
  `RepoSetupForm.tsx`.
- Baixo: em 390 px "Trocar repositório" aparece recuado, abaixo do nome do repositório, sem alinhar com o
  nome.
- Baixo: a mensagem de `REPO_SETUP_BRANCH_EXISTS` repete o nome da branch ("Detalhe: chore/agent-board-setup").

## Lacunas herdadas, com veredito

| Lacuna do review/handoff | Veredito |
|--------------------------|----------|
| Rotas `boards/setup` sem teste (incl. `detection` com `setupId`) | **Fechada** (`repoSetupRoutes.test.ts`) |
| `setup-webhook` sem teste | **Fechada** (`setupWebhook.test.ts`) |
| `repo-setup-open` sem teste | **Fechada** pelo `POST` (503, 403, 409, 422, 202) |
| `RepoSetupStep` abrindo no andamento com `setupId` | **Fechada** (`repoSetupStepResume.test.tsx`) |
| `setup-writer` (retomada, binário, pausa) e `setup-sources` (cache da árvore, 403/429) | **Continua aberta** |
| `NewBoardClient` (detecção × prévia, aviso `unavailable`) | **Continua aberta** |
| `RepoSetupFileList` com arquivos existentes | **Continua aberta** |
| `recheckRepoSetup` só com `checkRepoSetup` mockado; `tick` do runner com run `setup` real | **Continua aberta** |
| `RepoSetupProgress`: link "Ver PR no GitHub" | **Parcial**: confirmado como `<a>` com destino GitHub no e2e; sem teste de `target`/`rel` |
| Estado "Admin precisa criar" e passo 3 | **Continua aberta**, confirmada pelo e2e |
| Varredura por relógio para run `setup` sem leitor | **Continua aberta** (fora de escopo desta rodada) |
| `truncated` na checagem de referências; cota com polling; lista de árvores sem token | **Continua aberta** (só GitHub real) |
| `get_card` recusado no run de setup (`AGENT_TOOL_NOT_AVAILABLE`) | **Continua aberta** (só adaptação real) |

## Estado de dev alterado

- Contas de QA só no emulador da pilha, descartadas no `stack:down`. Nada em projeto Firebase real; nada a
  acrescentar em `docs/PRE-PRODUCTION.md`.
- `apps/api/vitest.emulator.config.mts` ganhou o alias descrito acima (já no working tree).
- Os três arquivos de teste novos estão no working tree, sem commit.
- O `.test-stack/` (ignorado) mantém os logs das pilhas.
