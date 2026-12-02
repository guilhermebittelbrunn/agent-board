# Critérios de Aceite (Checklist)

Feature sem superfície visual: nada muda em `apps/app`. Os critérios de tema (claro e escuro) e de
responsivo não se aplicam, e a passada não abriu browser.

- [x] **O job do claim leva a lista de branches protegidas do board**
  `toRunnerJob` copia `board.config.protectedBranches` para `RunnerJob.protectedBranches`. O `board.yml`
  garante que a lista nunca chega vazia e que a `baseBranch` está nela. Um runner antigo ignora o campo; um
  runner novo diante de uma API antiga usa `[baseBranch]` como lista. Não há `error.code` novo nem entrada
  nova em `apiErrors`.

- [x] **O runner recusa um job com lista de branches protegidas fora do formato**
  `isSafeJob` aceita a ausência do campo e recusa lista vazia, item que não é string e nome que não passa
  em `isGitRef` (`-x`, `..`, `a b`). Um job recusado não abre sessão.

- [x] **Toda sessão do runner recebe o hook pelo `--settings`, nos dois modos de permissão**
  `buildAgentArgs` põe `--settings <runDir>/settings.json` antes de `--disallowedTools` e de
  `--allowedTools`, em `acceptEdits` e em `--dangerously-skip-permissions`. O `settings.json` traz
  `disableAllHooks: false`, porque um `disableAllHooks: true` do repositório desligaria o hook. O
  `protected-branch.json` com o token da execução e o `settings.json` ficam no `runDir` com modo `0600`, e o
  `runDir` é apagado no fim.

- [x] **Commit com HEAD numa branch protegida é recusado**
  `git commit` num diretório cujo HEAD está na lista do board recebe `deny`, com um motivo que cita a branch
  atual e a branch do card. Com HEAD na branch do card, com HEAD destacado ou fora de um repositório (HEAD
  desconhecido), o commit passa. `git -C <dir>` e um `cd <dir>` anterior na mesma linha mudam o diretório em
  que o HEAD é lido.

- [x] **Envio cujo destino é uma branch protegida é recusado**
  `git push origin main`, `HEAD:main`, `feat/x:refs/heads/main`, `:production` (apagar), `-d origin master`,
  `--all` e `--mirror` são recusados. `git push` sem refspec, ou com `HEAD`, vale como envio da branch atual.
  O envio da branch do card (`git push -u origin feat/x`) passa. Uma branch fora da lista do board (`master`
  num board que protege só `develop`) também passa.

- [x] **Qualquer envio forçado é recusado, mesmo da branch do card**
  `--force`, `--force-with-lease` (com ou sem valor), `--force-if-includes`, grupo curto com `f` (`-f`,
  `-fu`) e refspec com `+` são recusados como `force_push`. O motivo que o agente lê não cita o destino.

- [x] **O comando é encontrado mesmo envolvido por sintaxe de shell**
  Separadores `; && || | &`, quebra de linha, `( )`, `$( )`, crase, `{ ...; }`, `!`, `if/then/else`,
  `while/until/do`, atribuição de ambiente, `env`/`sudo`/`command` antes do git, caminho absoluto do
  programa e `GIT` em outra caixa (que roda o mesmo binário no disco do Mac) chegam ao git. Texto entre aspas
  continua sendo argumento: `echo "git push origin main"` passa.

- [x] **Cada recusa vira uma nota no card, sem o comando**
  Com `kind: card`, o hook chama `POST <apiUrl>/agent/tools/post_update` com `Bearer` do token da execução,
  `cardId`, `stage` e uma nota que cita só o tipo e a branch. Uma credencial dentro do comando
  (`https://x:<token>@github.com/...`) não chega ao card. Em envio forçado, o destino só aparece se for um
  nome simples de branch; `'x;y'`, `$(whoami)`, crase ou URL saem sem destino. Numa descoberta não há
  `post_update`.

- [x] **A recusa vale mesmo quando o board não responde**
  Se o `post_update` falhar ou estourar os 3 s, o `deny` continua. A recusa não depende da rede.

- [x] **Falha do próprio hook deixa o comando passar**
  Stdin que não é JSON, entrada sem `tool_input.command` e arquivo de configuração ilegível terminam com
  código 0 e sem saída. Um defeito do hook não vira recusa de todo `Bash`. A proteção do lado do servidor
  continua sendo o ruleset do GitHub.

- [x] **O hook do repositório continua rodando na sessão do runner**
  O `--settings` soma ao `.claude/settings.json` do repositório em vez de substituir: o `PostToolUse` do
  próprio repositório dispara nas ferramentas que terminam bem, dentro de uma sessão aberta pelo `runJob`.

- [x] **O hook lê o diretório para onde a sessão foi com `cd`**
  Quando um `cd` numa chamada de `Bash` muda o diretório das chamadas seguintes, o `cwd` que chega ao hook
  acompanha. Um `cd` para fora do projeto não persiste (o Claude Code volta ao diretório inicial), então o
  git roda no mesmo lugar que o hook leu.

- [x] **O runner instalado leva o hook**
  `install-bin` copia `src/` inteiro; a cópia tem `protected-branch-hook.ts` ao lado de `run-job.ts`, que
  monta o caminho do hook a partir da própria pasta. O hook instalado roda e recusa.

- [x] **O custo do hook por chamada de `Bash` é pequeno**
  Sem `git` no comando, o hook sai sem ler o HEAD. O custo fica perto do tempo de partida do Node, abaixo de
  0,1 s por chamada.
