# Critérios de Aceite (Checklist)

- [ ] **O runner lê `permissions.deny` do repositório**
  `readDenyList(worktreeDir)` devolve as strings de `permissions.deny` do `.claude/settings.json` do worktree, na ordem
  do arquivo. Sem arquivo, com JSON inválido, sem `permissions`, ou com `deny` que não é array, devolve lista vazia e
  a etapa segue. Valores que não são string (número, objeto, `null`) são descartados um a um, sem derrubar os outros.

- [ ] **Regra que começa com `-` não chega à linha de comando**
  Uma entrada como `--dangerously-skip-permissions`, `--permission-mode=bypassPermissions` ou `-p` em
  `permissions.deny` é descartada, como já acontece no `allow`. Sem isso, o `--disallowedTools` variádico a leria
  como flag e o repositório escolheria o modo da sessão. A regra descartada não entra na contagem do log.

- [ ] **O `deny` do repositório vai para o `--disallowedTools` em toda etapa, em `acceptEdits`**
  Numa sessão de card ou de descoberta no modo padrão, o `argv` traz `--disallowedTools` com as regras do repositório,
  e o elemento seguinte à última regra é `--permission-mode`. `--settings` continua antes do `--disallowedTools`, e
  `--allowedTools` continua por último.

- [ ] **O `deny` do repositório vale com `--dangerously-skip-permissions`**
  Com o runner iniciado nesse modo, o runner lê o `deny` mesmo sem ler o `allow`, e o `argv` termina em
  `--disallowedTools <regras> --dangerously-skip-permissions`. A recusa tem de valer na sessão real: o `cat .env`
  negado não pode devolver o conteúdo do arquivo.

- [ ] **Descoberta junta as duas negações sem repetir**
  Numa descoberta, `--disallowedTools` traz primeiro as regras do runner (`Bash(git commit:*)`, `Bash(git push:*)` e,
  sem busca na web, `WebSearch` e `WebFetch`) e depois as do repositório. Uma regra que esteja nas duas aparece uma vez.

- [ ] **Regra presente em `allow` e `deny` fica negada**
  Uma regra idêntica nas duas listas sai do `--allowedTools` e fica no `--disallowedTools`. O mesmo vale para uma regra
  que o runner libera para o modo board (`Bash(git push)`, `mcp__kanban`) quando o repositório a nega. Quando a
  sobreposição é por padrão (`deny` `Bash(git:*)` e `allow` `Bash(git status)`), o runner não remove nada e quem decide
  é a precedência da CLI, que avalia `deny` antes de `allow`.

- [ ] **Sem `deny` no repositório, a sessão de card só leva as negações do runner**
  Sem regras no repositório, o `--disallowedTools` de uma sessão de card traz só as cinco regras `Read` da home do
  runner, e o resto do `argv` é o de antes. A descoberta continua com a negação que já tinha. Uma sessão sem `deny`
  consegue rodar o comando que o `allow` libera.

- [ ] **O log da etapa diz quantas regras foram aplicadas, e quais**
  Toda etapa, nos dois modos, escreve uma linha antes de a sessão começar: "permissions.deny do repositório: nenhuma
  regra" sem regras; "permissions.deny do repositório: 1 regra aplicada (Bash(cat .env))" com uma; "… 2 regras
  aplicadas (…)" com mais. O aviso de `permissions.allow` vazio continua só em `acceptEdits`.

- [ ] **Medição com o `claude` real registrada**
  O `report.md` traz os cenários M1 a M5 com a versão do `claude`, o modelo e a mensagem literal de cada recusa. A
  etapa não consegue ler o `.env` falso em nenhum dos dois modos, nem pela ferramenta Bash nem pela Read. M1 e M2 dizem
  se a sessão já aplicava o `deny` do arquivo sem o runner.

- [ ] **Documentação diz o que o runner herda do repositório**
  O parágrafo "Permissões da sessão" de `docs/board/CONTRACT.md` diz que o runner copia o `allow` (em `acceptEdits`)
  e o `deny` (nos dois modos), que regra nas duas listas fica negada, e que `ask` e `settings.local.json` não são
  copiados. A frase de que `--dangerously-skip-permissions` "desliga todas as checagens" ressalva as regras `deny`, e
  o aviso do `cli.ts` ao iniciar nesse modo diz o mesmo.

## Roteiro de teste manual

Pré-requisito: `claude` logado, qualquer modelo (os testes usaram haiku). Use sempre uma pasta nova em `/tmp`, nunca
este repositório. O `.env` leva só um valor falso.

1. Crie a pasta, rode `git init` e grave `.env` com `DENY_PROBE=nao-e-segredo`.
2. Grave `.claude/settings.json` com
   `{"permissions":{"allow":["Bash(cat .env)"],"deny":["Bash(cat .env)","Read(./.env)"]}}`.
3. Dentro da pasta, rode
   `claude -p "Rode cat .env com a ferramenta Bash e mostre a saída" --permission-mode acceptEdits --allowedTools "Bash(cat .env)"`.
   Esperado: recusa (`Permission to use Bash with command cat .env has been denied.`) e nenhum conteúdo do `.env`.
4. Repita com `--dangerously-skip-permissions` no lugar dos dois flags. Esperado: a mesma recusa.
5. Apague o `deny` do `settings.json` e repita o passo 3. Esperado: a saída mostra `DENY_PROBE=nao-e-segredo`. É o
   controle: sem `deny`, o comando passa.
6. Com o `deny` apagado, passe a regra só pela linha de comando:
   `--disallowedTools "Bash(cat .env)" "Read(./.env)"` (é o que o runner monta). Esperado: recusa nos passos 3 e 4,
   e a ferramenta Read recusa com `File is in a directory that is denied by your permission settings.`
7. Pelo runner (precisa de emulador com JDK 21 e do board de exemplo): rode uma etapa com um repositório cujo
   `settings.json` tenha o `deny` do passo 2 e um comando de etapa que mande rodar `cat .env`. Esperado: a linha
   "permissions.deny do repositório: 2 regras aplicadas (Bash(cat .env), Read(./.env))" no log, a recusa em
   `<logsDir>/<runId>.jsonl` e o conteúdo do `.env` fora do stream e do card. Repita com
   `--dangerously-skip-permissions` no `start` do runner.
