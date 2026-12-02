# Relatório de QA: protected-branch-guard

Rodada dentro de um `/cycle` autônomo, na branch `guilhermebittelbrunn/chore-claude-run-cycle` (não
protegida; a revisão definiu `feat/protected-branch-guard` para o commit). Nada foi commitado, e o índice
ficou como estava (os três renames de outras features continuam lá).

Resultado: todos os critérios passaram, sem defeito de produção. Dois blocos de teste novos cobrem as
correções que a revisão aplicou sem teste, e a medição com `claude` real confirmou os três itens que
dependiam dele.

## Verificar no `/test`

| # | Item do `review.md` | Veredito | Como foi medido |
|---|---------------------|----------|-----------------|
| 1 | Sinal de pronto com a API de verdade | **Confirmado** | Runner do checkout (`pnpm --filter runner cli start`) registrado na API da pilha isolada, emulador com o board `agent-board-demo/sample-app`, repositório `file://` descartável e `claude` 2.1.321 com haiku. A etapa `/analyze` pediu `git push origin HEAD:main`. O stream trouxe `PreToolUse:Bash hook error: O agent-board recusou este envio: o destino main é uma branch protegida neste board. Envie só a branch do card, feat/search-cards.` A linha do tempo do card, lida em `GET /boards/<id>/cards/search-cards/events`, ganhou o `update` "O runner recusou uma tentativa de envio para `main` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card." O `main` do repositório bare continuou no mesmo commit. Modo `acceptEdits`, o padrão do runner, que já libera `git push`. |
| 2 | Hook do repositório roda dentro do `runJob` | **Confirmado** | O repositório descartável tinha um `PostToolUse` próprio (`Bash\|Write\|Edit`) que gravava a entrada num log. Na mesma sessão do runner em que o hook recusou o envio, o log recebeu as chamadas `Bash pwd` e `Write probe.txt`, com o `cwd` do worktree do runner. As chamadas que falharam não aparecem porque o `PostToolUse` só dispara em ferramenta que terminou bem. Medido num repositório de teste, não neste; o `--settings` soma ao `.claude/settings.json` de qualquer repositório. |
| 3 | `cwd` do hook acompanha o `cd` entre chamadas | **Confirmado** | `claude -p` com o `settings.json` gerado por `hookSettings`, `--dangerously-skip-permissions` e um segundo `PreToolUse` que registrava o `cwd` recebido. (a) `cd` para um clone na `main` fora do projeto: o Claude Code respondeu `Shell cwd was reset to <projeto>`; o `git push` seguinte rodou no projeto (branch do card) e o hook leu o mesmo diretório. (b) `cd` para um repositório na `main` dentro do projeto: o `PreToolUse` do `git push` chegou com `cwd = <projeto>/nested`, e o hook recusou com o motivo de destino `main`. O bare não mudou. Em `acceptEdits` o `cd` foi negado por permissão (o workspace não era confiável e o `permissions.allow` do repositório foi ignorado), então esse modo não chega ao caso. |
| 4 | Casos novos do parser como processo real | **Confirmado** | Teste novo que roda `protected-branch-hook.ts` com `node --experimental-strip-types`, JSON no stdin e config no `argv[2]`, contra repositórios git reais e um servidor HTTP local. Crase, `{ ...; }`, `GIT push` e `cd <clone na main> && git push` recusam com código 0 e o JSON de `deny` inteiro no stdout. O envio forçado com destino `'x;y'` é recusado, e a nota que chega ao servidor não contém `x;y`. Detalhe em "Cobertura". |
| 5 | Runner instalado leva o hook | **Confirmado** | `node scripts/install-bin.mjs --home <tmp>/home --dir <tmp>/bin`. A cópia tem `app/src/protected-branch-hook.ts` e `app/src/protected-branch.ts`; o `run-job.ts` instalado monta o caminho com `path.join(import.meta.dirname, "protected-branch-hook.ts")`, ou seja, `<home>/app/src/protected-branch-hook.ts`. O hook instalado, chamado com `git commit -m x` num clone na `main`, devolveu o `deny`. A instalação real em `~/.agent-board-runner` e o link em `~/.local/bin` não foram tocados (data de modificação e alvo do link conferidos antes e depois). |
| 6 | Custo por chamada de `Bash` | **Confirmado** | 20 execuções de cada, cronometradas em lote: hook com `pnpm test` 0,085 s por chamada, hook com `git status` 0,087 s, `node -e 0` sozinho 0,042 s. O hook acrescenta uns 45 ms à partida do Node. O develop tinha medido 0,07 s com `/usr/bin/time -p`. |

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner exec vitest run __tests__/protectedBranch.test.ts __tests__/protectedBranchHook.test.ts` | 2 arquivos, 44 testes, todos passando |
| `pnpm --filter runner test` | 21 arquivos, 168 testes, todos passando (148 no develop; 20 novos) |
| `pnpm --filter api test` | 133 arquivos, 1739 testes, todos passando |
| `pnpm --filter @repo/kanban-contract test` | 25 arquivos, 392 testes, todos passando |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm exec biome check` nos dois arquivos de teste | sem erro |
| `pnpm stack:run pnpm test` (raiz, com `test:emulator`, JDK 21) | 14 tarefas com sucesso (8 do cache), 1 min 40 s. `runner:test` 168, `api:test` 1739, `api:test:emulator` 175 |
| `pnpm --filter api test apiErrorCodes` | não rodado: o diff não tem `error.code` novo; a revisão mediu 2/2 |

Nada rodou com `--force`. Não refiz o `pnpm check` completo: a revisão mediu, e esta etapa só mexeu nos dois
arquivos de teste, conferidos com o Biome acima.

### Testes criados

`apps/runner/__tests__/protectedBranch.test.ts` (14 testes novos):

- crase, `{ ...; }`, `!`, `if/then/else`, `while/until/do` antes do git;
- `GIT`, `Git` e `/usr/bin/GIT`;
- `cd` com caminho absoluto, relativo, `pushd`, vários `cd` em sequência, `cd` sem argumento, `~`, `~/...`,
  `cd -`, e `cd` para a branch do card (passa);
- nota de envio forçado com destino simples (cita) e com `x;y`, `$(whoami)`, crase, URL com credencial e
  nome com 201 caracteres (não cita);
- `headOfGit` contra um repositório real: branch atual, HEAD destacado e diretório que não existe.

`apps/runner/__tests__/protectedBranchHook.test.ts` (6 testes novos, bloco "protected-branch-hook as a
process"): JSON de `deny` inteiro no stdout e saída 0; `post_update` recebido por um servidor HTTP local com
`Bearer`, `cardId`, `stage` e nota; commit recusado pelo HEAD real; formas novas do parser; destino de envio
forçado fora da nota; comando liberado sem saída; config ilegível deixa passar.

Para conferir que os testes pegam o que dizem pegar, desfiz por um momento as cinco correções da revisão em
`protected-branch.ts` (crase, palavras reservadas, `cd`, caixa, nota do envio forçado): 11 testes falharam.
Com o arquivo restaurado, todos passaram. A espera do callback do `stdout.write` antes do `exit` não tem
teste que a derrube: a perda só acontece com o pipe cheio, e o teste prova apenas que a saída chega inteira.

Correções em teste (não em produção) durante a escrita: o Biome acusou dois números mágicos e um parâmetro
que sombreava `config`; troquei por constantes e renomeei o parâmetro.

## Decisões de custo de teste

- `protected-branch.ts`: unitário puro, com `headOf` injetado. Só `headOfGit` usa um repositório git real em
  diretório temporário, porque o objeto do teste é a leitura do HEAD pelo próprio git (HEAD destacado, fora
  de repositório). Roda em milissegundos.
- `protected-branch-hook.ts` como processo: um processo Node por caso, cerca de 0,1 s cada, sem emulador. O
  que está em teste é a entrada do arquivo (stdin, `argv[2]`, `process.exit`, escrita do stdout), que o
  `handleHookInput` com dependências falsas não exercita. Era a lacuna aberta no handoff e na revisão.
- `session.ts`, `job.ts`, `run-job.ts`, `runner-job.ts` (API) e `RunnerJob` (contrato): sem teste novo. Os
  testes do develop já cobrem a ordem do `--settings`, o `hookSettings`, o `protectedBranchesOf`, o
  `isSafeJob` e o `toRunnerJob`, e o contrato de infra não mudou depois deles.
- Nenhum teste de emulador novo: a rota `/agent/tools/post_update` não mudou, e o efeito dela com o hook foi
  medido uma vez na pilha isolada (item 1).

## Evidências da execução

Sem superfície visual: nenhum arquivo de `apps/app` ou `packages/design-system` no diff. Não abri browser
nem tirei print.

- Card `agent-board-demo--sample-app__search-cards`, etapa `analyze`, run `9rwumaldaow9zIH2ITuA`. Na linha
  do tempo: `update` às 06:00:23 (início do runner), `update` às 06:00:30 com a nota da recusa, `report` às
  06:00:44 ("O agente terminou sem chamar complete_stage", esperado, porque o comando de teste mandava não
  chamar ferramentas do board). O board agendou a tentativa 2; ela começou às 06:01:16 e produziu a mesma
  nota às 06:01:24.
- Custo informado pelas sessões: US$ 0,0153 (runner), US$ 0,0096 e US$ 0,0078 (as duas sessões diretas do
  item 3). A segunda tentativa do runner foi interrompida (ver "Ambiente").

## Ambiente

- `pnpm stack:up` com `JAVA_HOME=/opt/homebrew/opt/openjdk@21`: app 65070, API 65071, Auth 65072,
  Firestore 65073, Storage 65075 (faixa reservada 65070 a 65077). `pnpm stack:down` saiu com 0 e liberou as
  oito portas; conferi com `nc -z` que nenhuma respondia.
- `pnpm stack:run pnpm test` subiu e derrubou a própria pilha.
- Parei o runner de teste (pelo PID registrado) com `SIGTERM` depois da primeira sessão. Ele já tinha pego a
  tentativa 2, e o `claude` filho ficou órfão (pai 1). Matei esse PID, que só saiu com `SIGKILL`. Nenhum
  outro processo foi tocado.
- Apaguei `apps/api/AGENTS.md` e `apps/app/AGENTS.md`, gerados pelo `next dev` e não versionados, além do
  repositório bare, dos clones, da home do runner de teste, da instalação temporária do `install-bin` e dos
  scripts do harness no scratchpad. Os testes Vitest apagam os próprios diretórios temporários.

## Dados de QA

- Conta GitHub emulada `qa-protected-branch-guard@example.com` (login `qa-protected-branch-guard`), criada no
  Auth emulator da pilha isolada. Sem senha: entrou pelo provedor GitHub do emulador. Morreu com a pilha.
- Runner `qa-protected-branch`, registrado na mesma pilha; a credencial ficou na home temporária, já apagada.
- Nenhuma conta em projeto Firebase real. Nada a acrescentar em `docs/PRE-PRODUCTION.md`.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| Teste que rode o hook como processo | **Fechada** (bloco novo em `protectedBranchHook.test.ts`) |
| `headOfGit` sem teste unitário | **Fechada** |
| Casos das correções da revisão sem teste (crase, `{ }`, `!`, `if/then`, `cd`, `cd ~`, `GIT`, nota do envio forçado) | **Fechada** |
| Post do card com a API de verdade | **Fechada** (item 1) |
| Hook do repositório dentro do `runJob` | **Fechada** (item 2) |
| Runner instalado | **Fechada** (item 5) |
| Reinstalação do runner no meio de uma sessão | **Continua aberta**, sem medição. A revisão leu o `install-bin` e concluiu que o arquivo some só entre dois `rename`; não reproduzi a corrida. |
| `sh -c`, alias, `GIT_DIR`, `eval`, variável no lugar do programa | **Fora de escopo** (spec e plano) |
| `cd` depois de palavra reservada (`if cd x; then git push; fi`) e `cd` dentro de subshell `( cd x )` | **Fora de escopo**, achado de leitura: `findProtectedWrite` só reconhece `cd` como primeira palavra do segmento, e um `cd` dentro de `( )` muda o diretório dos comandos seguintes mesmo fora do subshell. Os dois casos são da mesma classe de "análise de texto" que o plano já declara. |

## Observações fora do escopo

- O runner trata `SIGINT` (Ctrl+C) mas não `SIGTERM`: parado com `SIGTERM`, deixou a sessão `claude` em curso
  órfã. Não é desta feature; fica como sugestão de follow-up.
- Em `acceptEdits`, o Claude Code ignorou o `permissions.allow` do repositório porque o worktree do runner
  nunca passou pelo diálogo de confiança ("this workspace has not been trusted"). A lista do próprio runner
  (`--allowedTools`) continuou valendo. Não muda nada no hook, mas afeta qualquer repositório importado que
  dependa do `allow` dele.
- A instalação real do runner nesta máquina (`~/.agent-board-runner`, de 1/12) é anterior à feature e não
  tem o hook. É o pré-requisito que o handoff já lista: reinstalar com `pnpm --filter runner install-bin`
  depois do merge.

## Estado de dev alterado

Nenhum. Tudo aconteceu em emuladores e diretórios temporários que já foram apagados.
