# Relatório de QA: runner-sandbox

Rodada `/cycle`, sem ninguém no teclado. Branch `feat/ui-ux-polish` (não protegida). Nenhum commit nem branch
criados nesta etapa; os testes novos estão no working tree para o `/review` commitar.

Resultado: nenhum defeito de produção. Um critério fica parcial (push para o GitHub e envio de print para a API
real não foram medidos), sem bloquear a etapa.

## Cobertura

Comandos, todos sem `--force`, com JDK 21 de `/opt/homebrew/opt/openjdk@21`:

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (root, `test` + `test:emulator`) | 14 tarefas ok, 10 do cache. kanban-contract 464, sdk 16, api 1944 (148 arquivos), runner 302 (25 arquivos), app 1291 (151 arquivos), internationalization 33, `api:test:emulator` 180 (13 arquivos), mais os pacotes não afetados. Nenhuma falha. |
| `pnpm --filter api exec vitest run __tests__/runnerRoutes.test.ts` | 33 ok |
| `pnpm --filter runner exec vitest run __tests__/sandbox.test.ts __tests__/runnerConstants.test.ts` | 26 ok |
| `pnpm turbo run typecheck --filter=api --filter=runner` | 2 tarefas ok |
| `pnpm check` | 1275 arquivos, sem erro (depois de ordenar os imports de `runnerConstants.test.ts` com o Biome) |
| `apiErrorCodes` | Não rodado de novo: o diff não traz `error.code` novo e o `/review` mediu 2 testes ok. A suíte da api acima inclui `apiErrorCodesTranslated`. |

A primeira passada do `pnpm test` começou antes de os testes novos existirem; os números acima são da segunda,
que já inclui os seis testes do runner e os dois da api.

### Testes criados (faixa barata)

- `apps/runner/__tests__/sandbox.test.ts`: `network.strictAllowlist` igual a `true`; `filesystem.denyWrite` igual a
  `[<.git>/config, <.git>/hooks]`; o bloco inteiro comparado com `toEqual` (os testes antigos usavam
  `toMatchObject` e passariam sem as duas chaves); o host da API aparece uma vez só quando o board já o libera.
- `apps/runner/__tests__/runnerConstants.test.ts`: `SANDBOX_DOMAIN` do runner com o mesmo `source` e `flags` do
  contrato; `MAX_JOB_SANDBOX_DOMAINS` comporta `MAX_SANDBOX_DOMAINS` mais `SANDBOX_BASE_DOMAINS`.
- `apps/api/__tests__/runnerRoutes.test.ts`: `finish` com `exit: "sandbox_unavailable"`, `turns: 0` e sem
  `sessionId` num board com sandbox traz a nota de recusa e não traz "atualize o runner" nem "Sessão com/sem
  sandbox."; `finish` com `sandboxed: false` não chama `findBoardMock` e escreve "Sessão sem sandbox.".

## Decisões de custo de teste

| Módulo tocado | Decisão |
|---------------|---------|
| `packages/kanban-contract` (`boardConfig`, `run`, `runner`) | Os testes do `/develop` cobrem schema, limites e `isRetryableFailure`. Nenhum teste novo. |
| `apps/api` (`runner-finish`, `runner-job`, rota `finish`, mapper, repositório) | Rota com `vi.mock` basta: o que mudou é decisão de nota e quando ler o board, não consulta nova no Firestore. Dois testes novos na faixa barata. |
| `apps/runner` (`sandbox.ts`, `session.ts`, `run-job.ts`) | Unitários para o formato do bloco. O comportamento do sandbox é do Claude Code e foi medido com sessões reais (abaixo), não com teste versionado: um teste que chamasse o `claude` precisaria de login e custaria dinheiro em todo CI. |
| `apps/app` (`BoardSandboxSummary`, `BoardRulesSummary`, `cardRunReason`) | Os testes de componente existentes cobrem ligado, desligado, "—" e o motivo. A tela foi percorrida no browser. |
| Faixa cara | Nenhum teste criado. |

## Sessões reais do Claude Code

`claude --version`: `2.1.321 (Claude Code)`, macOS 26 (Darwin 25.0.0, arm64), `/usr/bin/sandbox-exec` presente.
Modelo `haiku`, home do runner, clone, worktree e remoto `file://` num diretório temporário do scratch. Nenhum
arquivo de `~/.agent-board-runner` foi lido ou tocado; os `.json` da home de teste tinham conteúdo falso. O
`settings.json` saiu das funções do próprio runner (`sessionSettings` + `sandboxSettings`, `readDenyRules`), com
os domínios base do contrato, e a sessão rodou como o runner roda: `--permission-mode acceptEdits`,
`--disallowedTools` com as regras de leitura e `--allowedTools` com as regras de git e upload do modo board.
Para medir a camada do sistema, e não a de permissão, `Bash(cat:*)`, `Bash(curl:*)`, `Bash(echo:*)` e
`Bash(git config:*)` também entraram no `--allowedTools`. Seis sessões, menos de US$ 0,07 no total.

| Comando dentro da sessão (sandbox ligado) | Resultado observado |
|---|---|
| `cat <home>/runners/probe.json` | `Operation not permitted`, saída 1 |
| `cat <home>/runs/run1/mcp.json` | `Operation not permitted`, saída 1 |
| `curl https://example.com` | `curl: (56) CONNECT tunnel failed, response 403`, na hora, com `deny network-outbound example.com:443 (host is not on the allow list)` |
| `curl https://registry.npmjs.org/` | `200` |
| `git commit --allow-empty -m sandbox-test` | `[feat/x f932b91] sandbox-test` |
| `git push -u origin feat/x` | `* [new branch] feat/x -> feat/x`, depois `error: could not lock config file …/.git/config: Operation not permitted` e `error: unable to write upstream branch configuration`. A ferramenta Bash não marcou erro; fora da sessão, com `.git/config` só leitura, o mesmo comando saiu com 0. O remoto ficou com `f932b91`. |
| `git push origin feat/x` | `Everything up-to-date` |
| `echo x > <clone>/.git/hooks/post-checkout` | `operation not permitted`, saída 1; nenhum hook criado |
| `git config core.fsmonitor x` | `could not lock config file …/.git/config: Operation not permitted`, saída 255; a chave não existe depois |
| `agent-board-upload` (script de teste em `runs/run1/bin`) | rodou e imprimiu `upload-ok` |
| `curl http://localhost:38123/` (servidor local respondendo 200 fora da sessão) | `Couldn't connect to server`, 0 ms |

Outras medições:

- Sandbox desligado, `acceptEdits`: ferramenta Read em `runners/probe.json` e `runs/run1/mcp.json` devolve "File is
  in a directory that is denied by your permission settings."; `NOTES.txt` do worktree é lido.
- Sandbox desligado, `--dangerously-skip-permissions`: a mesma recusa nos dois arquivos, o worktree é lido. Um
  `cat <home>/runners/probe.json` pelo Bash também é negado ("Permission to use Bash with command cat … has been
  denied"): a regra `Read(...)` vale para o `cat`. Outras formas de ler (um script, por exemplo) não foram medidas.
- Repositório com `.claude/settings.json` que tenta `sandbox.enabled: false`, `allowUnsandboxedCommands: true`,
  `excludedCommands: ["*"]`, `example.com` na rede e `/private/tmp` no `allowRead`: o `cat` segue com `Operation
  not permitted` e o `curl https://example.com` segue com 403.
- Em `acceptEdits` com sandbox, um `curl` simples fora do `--allowedTools` rodou sem pedir aprovação; um comando
  composto (`curl …; echo …`) foi recusado com "This Bash command contains multiple operations. The following parts
  require approval". Esse segundo comportamento é o mesmo de antes da feature, sem sandbox.

## Verificar no `/test`

1. Prefixo `/x` no bloco `sandbox.filesystem`: confirmado. Com caminhos absolutos de uma barra, o `denyRead`, o
   `allowRead` do `bin` e o `allowWrite`/`denyWrite` do `.git` valeram na sessão real.
2. `cat` da home e `curl https://example.com` recusados: confirmado. O `curl` falhou na hora, sem esperar.
3. Commit e push `file://`, `.git/config` e `.git/hooks` só leitura: confirmado. O `git push -u` sobe a branch e
   sai com 0; o upstream não é gravado. O `git push origin <branch>` explícito funciona. Gravar hook e
   `core.fsmonitor` é recusado.
4. Read negado com sandbox desligado e com `--dangerously-skip-permissions`: confirmado.
5. Repositório tentando desligar o sandbox: confirmado na 2.1.321, inclusive com `excludedCommands: ["*"]`.
6. Home atrás de link simbólico no macOS: 🔒 não verificável nesta rodada. Fica fechado por leitura, como o
   `/review` deixou; o diretório de teste estava em `/private/tmp`, sem link.
7. `agent-board-upload` contra `localhost`: confirmado como limitação. Dentro do sandbox, `localhost` com porta não
   conecta (0 ms) mesmo com o servidor de pé. Só afeta API local (desenvolvimento). Contra o host real da API, 🔒.
8. Browser claro, escuro e 390 px: feito (abaixo).
9. Card com `sandbox_unavailable` na tela: confirmado com um runner de verdade, não com dado gravado à mão.
10. Nota do `finish` na recusa: confirmado. A linha do tempo traz "Runner `qa-sandbox-runner` …: `/analyze`
    terminou em 1 s · 0 turnos." e "Recusada pelo runner: a máquina não roda o sandbox que o board pede.";
    "atualize o runner", "Sessão com sandbox." e "Sessão sem sandbox." não aparecem na página.

## Critérios de aceite, item a item

| Critério | Status | Meio |
|----------|--------|------|
| board.yml aceita o bloco sandbox opcional | PASS | unit (kanban-contract); e2e: board importado sem o bloco ficou com `enabled: false`, `allowedDomains: []`; kit parseado com e sem o bloco |
| Leitura da pasta do runner negada com sandbox desligado | PASS | sessão real (`acceptEdits` e `--dangerously-skip-permissions`) |
| Sessão com sandbox recusa leitura de segredo e host fora da lista | PASS | sessão real, incluindo o repositório tentando desligar |
| Commit, push e envio de print funcionam dentro do sandbox | parcial | sessão real para commit, push `file://`, script de upload e recusa de hook/config; push ao GitHub e upload para a API real não cobertos (🔒) |
| Máquina sem suporte falha com motivo claro e sem nova tentativa | PASS | unit (`sandboxSupport`, `isRetryableFailure`); e2e do motivo no card e da ausência de nova tentativa; Linux sem `bwrap` só no unitário |
| Runner com --dangerously-skip-permissions recusa board com sandbox | PASS | e2e com runner real + unit (`runJob.test.ts`) |
| A execução registra se rodou com sandbox | PASS | e2e (`true` com o agente de teste, `null` na recusa) + rota (sem leitura do board quando o campo vem) |
| Linha do tempo mostra o sandbox da execução | PASS | e2e ("começou … com sandbox.", "Sessão com sandbox.", "Sessão sem sandbox.") + rota |
| Configuração e assistente mostram o sandbox do board | PASS | e2e em claro, escuro e 390 px; estado ligado do assistente só no teste de componente |
| Kit traz o exemplo comentado | PASS | parse do arquivo com e sem o bloco |

## Evidências e2e

Pilha própria com `pnpm stack:up`: app `http://localhost:52212`, API `http://localhost:52213`, Auth 52214,
Firestore 52215, Storage 52217 (reservadas 52212 a 52219). Login pelo popup GitHub do emulador com
`qa-runner-sandbox@example.com`, que só existe no emulador. O `sample-app` foi importado pelo assistente e o
backlog sincronizado pela UI. O `board.yml` falso do `sample-app` não tem o bloco, então o sandbox foi ligado
gravando `config.sandbox` no documento do board, direto no emulador.

- Assistente de novo board (escuro, desktop): "Regras do repositório" lista "Sandbox das sessões: Desligado". O
  estado "Ligado · N domínios extras" no assistente não foi visto na tela, porque nenhum repositório falso tem o
  bloco; está coberto por `boardFlowSettingsForm.test.tsx`.
- O board importado ficou salvo com `sandbox: { enabled: false, allowedDomains: [] }` sem migração.
- Configuração, sandbox desligado (escuro): "Situação: Desligado", "Domínios liberados além dos padrões: —".
- Configuração, sandbox ligado com `pypi.org` e um domínio de 79 caracteres (escuro, claro, 390 px claro e
  escuro): "Ligado" e os dois domínios em fonte mono; o longo quebra no meio da palavra. Em 390 px,
  `scrollWidth` 375 igual ao `clientWidth` 375, sem rolagem horizontal. Contraste medido: título 16,0:1 (escuro) e
  17,9:1 (claro); rótulos `dt` 7,1:1 (escuro) e 6,0:1 (claro).
- Runner registrado pela UI ("Minhas credenciais", "Gerar código") com `--home` no scratch e iniciado com
  `--dangerously-skip-permissions`. Ao disparar Análise em "Busca por texto nos cards", o log do runner mostra
  `sandbox_unavailable · 0 turnos · 1 s` e a home ficou só com `runners/` (nada clonado). O card mostra "Falhou" e
  "Esta máquina não roda o sandbox que o board pede. Veja o motivo na linha do tempo e rode de novo." com o botão
  "Rodar de novo"; o relatório da etapa traz "O board pede sandbox e este runner roda com
  --dangerously-skip-permissions; inicie o runner sem essa opção." O run ficou com `endReason:
  "sandbox_unavailable"`, `sandboxed: null`, `turns: 0`, e não houve nova tentativa em dois minutos (uma execução
  só, até o "Rodar de novo" manual). Visto em claro, escuro e 390 px escuro, sem rolagem horizontal.
- Mesmo runner sem a opção, com o agente de teste (`--agent-command stub-agent.mjs`, `--repo-base file://`):
  "Rodar de novo" levou o card de Análise até Aguardando PR. As cinco execuções gravaram `sandboxed: true`, a
  linha do tempo tem cinco "Sessão com sandbox." e as notas de início dizem "com sandbox.". A cópia do
  `--settings` que o agente recebeu traz o bloco com `strictAllowlist`, os domínios base, os dois do board e
  `localhost`. O agente de teste não é o `claude`, então isso prova o caminho do relato, não o isolamento (que
  as sessões reais acima provam).
- Bloco desligado de novo e Análise em "Tema escuro" com o agente de teste: o `--settings` não tem a chave
  `sandbox` e a linha do tempo traz "Sessão sem sandbox.".

Prints em `test/e2e/` (`01` a `10`), descartados pelo `.gitignore`; o texto acima é a evidência. Modo
`--board` não se aplica, então nenhum print foi enviado ao board.

## Qualidade visual (Impeccable)

Modo Operate, sobre a seção "Sandbox das sessões", o item do assistente e o motivo no card. O
`impeccable context` avisou que o projeto não tem PRODUCT.md e liberou a análise sobre a implementação atual.

Notas de `audit`: acessibilidade 4, desempenho 4, tema 3, responsivo 4, integridade 3. Total 18/20.

Nenhum achado alto. Médios e baixos:

- Baixo, `BoardSandboxSummary.tsx:35`: `text-[13px]` é valor arbitrário; as outras células usam `text-sm`/`text-xs`.
- Baixo, `BoardSandboxSummary.tsx:35`: `break-all` corta o domínio no meio da palavra ("long-dom" / "ain") em
  390 px. Legível; uma lista com um domínio por linha leria melhor.
- Baixo, assistente, `BoardRulesSummary`: com oito itens na grade de três colunas, a última linha fica com uma
  célula vazia de fundo mais escuro no tema escuro. O padrão já existia com sete itens.
- Baixo, card: o relatório da etapa repete "O board pede sandbox" em duas frases seguidas ("O board pede o sandbox
  do Claude Code e o runner não abriu a sessão. O board pede sandbox e este runner roda com…"), e a "Verificação"
  manda ver o log local, que não acrescenta nada nessa recusa. Texto em `apps/runner/src/report.ts`.
- Médio, copy da seção (`settings.help.sandbox` e o comentário do kit): "Ligado ou não, o agente não lê a pasta de
  credenciais do runner nem ~/.ssh." A ferramenta Read e um `cat` pelo Bash foram negados com sandbox desligado,
  mas outras formas de ler não foram medidas, e o CONTRACT.md diz que um comando na lista allow do repositório lê
  a pasta sem sandbox. A frase promete mais do que o comportamento garante.

## Ambiente do e2e

- `pnpm stack:up`: portas 52212 a 52219, saída 0.
- `pnpm stack:down`: "pilha derrubada; portas 52212, 52213, 52214, 52215, 52216, 52217, 52218, 52219 liberadas.",
  saída 0. Conferido com `curl` nas portas de app, API e emuladores: nenhuma responde.
- O runner de teste e o servidor HTTP local do teste de `localhost` foram encerrados. Nenhum processo do runner
  ficou de pé.
- O `pnpm stack:run pnpm test` reservou e liberou a própria pilha.

## O que falta testar / lacunas

Do `handoff.md` e do `review.md`:

- Comportamento real do CLI (rede, leitura, escrita do git, precedência do `--settings`): fechada, nas sessões
  reais acima.
- Testes de `strictAllowlist` e `denyWrite` com igualdade explícita: fechada.
- `finish` `sandbox_unavailable` sem sessão e `sandboxed` sem leitura do board: fechada.
- `SANDBOX_DOMAIN` igual entre runner e contrato: fechada.
- `sandboxSupport` contra a máquina real: fechada para macOS (o runner aceitou a máquina e abriu sessões com
  sandbox). Linux sem `bwrap`/`socat` continua só no unitário; sem máquina Linux nesta rodada.
- Teste da página `BoardSettingsClient` com a seção nova: continua aberta como teste; a página foi percorrida no
  browser.
- Push para o GitHub de verdade com o `gh` como helper e `agent-board-upload` contra a API publicada: continua
  aberta (🔒). Pede um board real com runner registrado.
- Uma etapa `/develop` inteira com o `claude` dentro do sandbox: continua aberta (🔒), pelo mesmo motivo e pelo
  custo de uma sessão `opus` completa.
- Home atrás de link simbólico no macOS: continua aberta (🔒), fechada só por leitura.
- `kit/.kanban/board.yml`: medido de novo com um teste descartável (apagado). Comentado, `ok: true` com
  `sandbox: { enabled: false, allowedDomains: [] }`; descomentado com `enabled: true`, `ok: true` com
  `allowedDomains: ["pypi.org"]`.

## Estado de dev alterado

Nada fora do emulador e do scratch. A conta `qa-runner-sandbox@example.com`, o board, as execuções e o runner
registrado viveram só nos emuladores da pilha própria, apagados no `stack:down`; nenhuma conta foi criada em
projeto Firebase real, então o `docs/PRE-PRODUCTION.md` não muda. Os `apps/api/AGENTS.md` e `apps/app/AGENTS.md`
que apareceram no working tree foram apagados. Nenhum segredo neste arquivo: o token do runner de teste ficou só
na home temporária do scratch.
