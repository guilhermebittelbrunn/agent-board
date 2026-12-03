---
id: runner-sandbox
title: Sessões do runner dentro do sandbox do Claude Code
status: done
value: alto
effort: M
audience: confianca
phase: 3
area: [packages/kanban-contract, apps/runner, apps/api, apps/app, kit]
depends_on: []
contends_on: [apps/runner/src/session.ts, apps/runner/src/run-job.ts, apps/runner/src/cli.ts, packages/kanban-contract/src/boardConfig.ts, packages/kanban-contract/src/runner.ts, packages/kanban-contract/src/run.ts, "apps/api/(shared)/lib/runner/runner-job.ts", "apps/api/(shared)/mappers/run.mapper.ts", kit/.kanban/board.yml]
feature: runner-sandbox
updated: 2026-12-03
---

# Sessões do runner dentro do sandbox do Claude Code

> **Resumo**
> - **O quê:** o runner passa a abrir cada sessão do `claude -p` com o sandbox nativo do Claude Code ligado: comandos de shell só escrevem no worktree, não leem a pasta de credenciais do runner nem `~/.ssh`, e só acessam a rede pelos domínios que o board liberar.
> - **Por quê:** a sessão roda sem ninguém olhando, lê specs, comentários de PR e anexos que são conteúdo não confiável, e hoje tem acesso de leitura a toda a máquina, inclusive ao arquivo com o token do runner.
> - **Status:** `done` · valor alto · esforço M · confianca. Entregue na branch `feat/ui-ux-polish` em 2026-12-03; arquivada em `docs/features/runner-sandbox/spec.md`.
> - **Próximo passo:** nenhum nesta spec. Antes de ligar o sandbox num board real, os itens da seção "Sandbox das sessões do runner" do [`PRE-PRODUCTION.md`](../../PRE-PRODUCTION.md).

## Problema

O maior risco do board, segundo o [`DECISIONS.md`](../../board/DECISIONS.md#riscos-e-mitigações), é um
agente com permissão de escrita rodando sem supervisão; outro é injeção de prompt por spec, comentário de PR
ou anexo. As mitigações atuais são a lista de ferramentas permitidas e o modo `acceptEdits`. Elas controlam
quais comandos rodam sem pergunta, mas um comando permitido (`pnpm test`, um script do repositório) pode ler
qualquer arquivo do usuário e falar com qualquer host.

Um caso concreto: o runner tira os tokens `kbl_` do ambiente da sessão, mas o mesmo token está gravado em
`~/.agent-board-runner/runners/<runnerId>.json`, legível pelo mesmo usuário que roda a sessão. Uma sessão
induzida a ler esse arquivo e mandar o conteúdo para fora consegue pegar trabalho de qualquer board em que o
runner esteja registrado, até alguém revogar.

## O que já existe no repo

- `apps/runner/src/session.ts:109-152`: monta os argumentos do `claude -p`; desde a `protected-branch-guard` passa
  `--settings` com um `settings.json` por run (`run-job.ts:321-343`, `session.ts:308-326`), onde a chave `sandbox`
  pode entrar.
- `apps/runner/src/session.ts:49-68` (`boardModeTools`): libera só o push da branch do card e o merge da base;
  `:135-147` soma a lista `permissions.allow` do repositório.
- `apps/runner/src/session.ts:154-177` (`buildAgentEnv`): remove `kbl_` do ambiente; o comentário diz que "the
  agent gets the run's token, never the runner's".
- `apps/runner/src/credentials.ts:42-56`: grava o token do runner em arquivo com modo 0600, do mesmo usuário.
- `apps/runner/src/cli.ts:211-213`: a opção que pula as permissões desliga todas as checagens.
- `packages/kanban-contract/src/boardConfig.ts:116-247`: o `board.yml` não tem nada sobre sandbox ou rede.
- **Lacuna:** nenhum isolamento de sistema de arquivos ou de rede nas sessões do runner.

## Referências

- [Sandboxing](https://code.claude.com/docs/en/sandboxing) (Claude Code Docs, coletado em 2026-12-01): o
  sandbox vem desligado e liga com `sandbox.enabled`; comandos de shell só escrevem no diretório de trabalho e
  no temporário; a rede passa por um proxy que confere `network.allowedDomains`, que começa vazio;
  `sandbox.failIfUnavailable` recusa rodar sem sandbox; `filesystem.denyRead` bloqueia leitura. No macOS usa
  Seatbelt sem instalar nada; no Linux exige `bubblewrap` e `socat`.
- Mesma fonte, limites que pesam aqui: Read, Edit e WebFetch seguem as regras de permissão e não o sandbox;
  hooks e servidores MCP locais rodam fora dele; Chromium, `docker` e alguns CLIs em Go (`gh`) podem precisar de
  exclusão; arquivos de credencial continuam legíveis até alguém configurar `denyRead`.
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (2026-12-01): sem `--bare`, o
  `claude -p` lê os arquivos de configuração, e `--settings` aceita um arquivo ou JSON.

## Proposta — corte de MVP

- [x] O `board.yml` ganha um bloco opcional de sandbox: ligado ou não e domínios extras de rede. O sandbox é
  opt-in por board (decisão do usuário em 2026-12-01) até o `/test` ser medido, porque Chromium e `docker`
  quebram dentro dele. Quando está ligado, o runner passa as configurações do sandbox à sessão, com `failIfUnavailable`, e a etapa falha com um
  motivo claro se a máquina não tiver o necessário.
- [x] Sempre, com sandbox ligado ou não, a pasta do runner e `~/.ssh` ficam negadas para leitura: no sandbox e
  nas regras de permissão do Read, que o sandbox não cobre.
- [x] A lista de rede começa com o que uma etapa precisa (GitHub, registro do npm, o host da API do board) mais
  os domínios do `board.yml`.
- [x] A execução registra se rodou com sandbox, e o card mostra isso junto da execução.
- [x] O kit ganha o bloco comentado no `board.yml` de exemplo.

### Fora do corte

- Sandbox ligado por padrão: decidido que não, por ora. Antes, medir quantas etapas do `/test` (emulador com Java, `agent-browser` com
  Chromium) quebram.
- Isolamento por contêiner ou VM: o sandbox nativo cobre o MVP sem operar infraestrutura.
- Sessões na nuvem: rodam no ambiente da Anthropic, fora do runner.

### Entrega (conferida em 2026-12-03)

Os cinco itens do corte estão no código da branch `feat/ui-ux-polish`. O que saiu diferente do texto acima:

- A recusa de `--dangerously-skip-permissions` num board com sandbox acontece por etapa, não na partida do runner: um
  runner atende vários boards, e só o job diz se aquele board pede sandbox. A etapa fecha com `sandbox_unavailable`,
  sem nova tentativa.
- O card mostra o sandbox na linha do tempo (nota de início "com sandbox" e nota de fim "Sessão com sandbox." ou
  "Sessão sem sandbox."), e não num selo da execução. A run guarda `sandboxed`, então um selo depois não pede
  mudança de dados.
- A leitura negada cobre mais do que a pasta de credenciais: `runs/`, `logs/` e `config.json` do runner também. O
  bloco do sandbox liga `allowUnsandboxedCommands: false` e `network.strictAllowlist: true`, e deixa só leitura o
  `config` e os `hooks` do `.git` do clone, que o runner usa fora do sandbox.
- A Configuração ganhou a seção "Sandbox das sessões", e o assistente de criação, uma linha com o estado.

Ficaram sem medição (🔒): push para o GitHub com o `gh` como helper, `agent-board-upload` contra a API publicada,
uma etapa `/develop` inteira dentro do sandbox, home do runner atrás de link simbólico no macOS e Linux sem
`bwrap`/`socat` fora do teste unitário. Os dois primeiros e a etapa real estão no `PRE-PRODUCTION.md`.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Bloco de sandbox no schema do `board.yml`; motivo de falha por sandbox indisponível |
| `packages/sdk` | Campo "rodou com sandbox" na execução |
| `apps/api` | Repassar a configuração no job do claim; gravar o campo na run |
| `apps/runner` | Gerar as configurações da sessão e as regras de leitura negada |
| `apps/app` | Indicador na execução e na tabela de etapas da Configuração |
| `kit` | Exemplo no `board.yml` |
| Infra/env | `bubblewrap` e `socat` nas máquinas Linux que rodarem runner |

## Riscos e trade-offs

- Compatibilidade: a própria documentação lista Chromium e `docker` como problemas. O `/test` com
  `agent-browser` é o caso mais provável de quebrar; por isso o corte começa opcional.
- Falsa segurança: Read e WebFetch ficam fora do sandbox, e hooks do repositório também. A spec nega a leitura
  da pasta do runner também nas regras de permissão.
- A opção do runner que pula as permissões continua existindo; com ela, as regras de permissão não valem. O
  `/analyze` decide se um board com sandbox recusa esse modo.

## Sinais de pronto

- Com o sandbox ligado, uma sessão que tenta ler `~/.agent-board-runner/runners/*.json` ou acessar um host fora
  da lista recebe recusa, e a etapa segue.
- Uma etapa de `/develop` comum termina com sucesso dentro do sandbox neste repositório.

## Perguntas em aberto

- Negar a leitura da pasta do runner mesmo com sandbox desligado? — **recomendação:** sim. É regra de
  permissão, sem efeito de compatibilidade, e fecha o caso do token.
- O que fazer com a opção que pula as permissões num board com sandbox? — **recomendação:** recusar a
  combinação na partida do runner.
