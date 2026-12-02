---
id: protected-branch-guard
title: Bloqueio de branch protegida aplicado pelo runner em todo repositório
status: done
value: médio
effort: P
audience: confianca
phase: 2
area: [apps/runner, apps/api, packages/kanban-contract]
depends_on: []
contends_on: [apps/runner/src/session.ts, packages/kanban-contract/src/runner.ts, "apps/api/(shared)/lib/runner/runner-job.ts"]
feature: protected-branch-guard
updated: 2026-12-02
---

# Bloqueio de branch protegida aplicado pelo runner em todo repositório

> **Resumo**
> - **O quê:** o runner aplica a cada sessão um hook que recusa commit em branch protegida, envio para branch protegida e envio forçado, lendo a lista `protectedBranches` do `board.yml`, sem depender do que o repositório importado tem em `.claude/`.
> - **Por quê:** a rede de segurança de branch protegida existia só neste repositório. Um repositório importado pelo kit não recebia o hook, e a lista do hook era fixa em `main`, `master`, `production` e `production-backup`, mesmo quando o `board.yml` declarava outras.
> - **Status:** `done` em 2026-12-02 · valor médio · esforço P · confianca. Corte entregue; o `--settings` também fixa `disableAllHooks: false`, desvio do plano descrito em "Entrega".
> - **Próximo passo:** nenhum nesta spec. Os dois achados de fora do escopo vistos no `/test` viraram o A36 e o A37 do [`AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências).

## Problema

O [`DECISIONS.md`](../../board/DECISIONS.md#riscos-e-mitigações) cita o hook `PreToolUse` de branch
protegida como mitigação do risco de um agente commitar onde não deve. Esse hook mora em `.claude/hooks/` deste
repositório e o kit não o instala. Num repositório importado, a proteção depende da lista de ferramentas que o
runner libera e do ruleset do GitHub, que ninguém confere na importação.

A lista do runner já é estreita no modo padrão (só o envio da branch do card), mas o runner soma a ela o
`permissions.allow` do repositório, e um repositório que libera o envio ou a troca de branch de forma ampla abre
a porta. Com a opção do runner que pula as permissões, nenhuma lista vale.

## O que já existia no repo

- `.claude/hooks/block-protected-branch-write.sh:9`: lista fixa `^(main|master|production|production-backup)$`;
  ligado em `.claude/settings.json:45-56`.
- `kit/apply.mjs:13-18`: o kit instala `board.yml`, `setup.sh`, a regra do modo board e o `/resolve-conflicts`;
  nenhum hook.
- `packages/kanban-contract/src/boardConfig.ts:118` e `:227-230`: `protectedBranches` existe e precisa conter a
  `baseBranch`; `:264` já recusa `branchPattern` que caia numa branch protegida.
- `apps/runner/src/session.ts:47-65` e `:135-147`: envio só da branch do card, somado à lista do repositório;
  `:132-133`: o modo `skip` desliga as permissões.
- `apps/runner/src/session.ts:84-97` (`deniedTools`) e `:128-133`: o runner já passa `--disallowedTools`, que vale
  em todos os modos, inclusive `skip`; hoje só nega escrita no git e busca na web em descoberta.
- `packages/kanban-contract/src/runner.ts:132` (`RunnerJob`) e `apps/api/(shared)/lib/runner/runner-job.ts`: o job
  do claim, que ainda não leva `protectedBranches`.
- `docs/SETUP.md:270` admite que, sem ruleset, a regra de não commitar em `main` depende do hook local.
- **Lacuna:** proteção que valha em qualquer repositório e com a lista do próprio board.

## Referências

- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (Claude Code Docs, coletado em
  2026-12-01): sem `--bare`, uma sessão `-p` roda os hooks do `.claude/settings.json` do projeto, e `--settings`
  aceita arquivo ou JSON. Hooks passados por `--settings` não rodam em modo `--bare`; o runner não usa esse modo.
- Não confirmado nesta rodada: como hooks vindos de `--settings` se combinam com os do projeto (se somam ou
  substituem). O `/analyze` precisa conferir na referência de configurações antes de escolher o mecanismo.

## Proposta — corte de MVP

- [x] O job do claim leva `protectedBranches` do board; o runner gera a configuração do hook para a sessão e a
  passa em todos os modos de permissão, inclusive `skip`.
- [x] O hook recusa commit com HEAD numa branch protegida, envio cujo destino é protegido e qualquer envio
  forçado, com motivo que o agente lê.
- [x] Uma recusa vira `post_update` no card, para quem acompanha ver que o agente tentou.

### Fora do corte

- Instalar o hook no repositório pelo kit, para uso interativo: entra com a `kit-updates`, que resolve como o
  kit atualiza arquivos já instalados.
- Conferir pela API do GitHub, na importação, se a branch base tem ruleset: útil, mas exige permissão de
  administração no App.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `protectedBranches` no tipo do job do runner |
| `packages/sdk` | Nenhum |
| `apps/api` | Incluir a lista no job do claim |
| `apps/runner` | Gerar e passar o hook; testes de comando recusado e permitido |
| `apps/app` | Nenhum |
| Infra/env | Nenhum |

## Riscos e trade-offs

- Hook por análise de texto do comando deixa passar variações (`git -C .`, alias). É rede de segurança, não
  fronteira; o ruleset do GitHub continua sendo a proteção do lado do servidor.
- Se `--settings` substituir os hooks do projeto em vez de somar, o hook de formatação do repositório some nas
  sessões do runner. Por isso a pergunta acima precisa de resposta antes do plano.

## Sinais de pronto

- Num repositório de teste sem nenhum hook, uma sessão do runner que tenta enviar `HEAD` para `main` recebe
  recusa e o card mostra a tentativa.

## Entrega

Fechada em 2026-12-02 pelo `/spec --sync protected-branch-guard`, na branch
`guilhermebittelbrunn/chore-claude-run-cycle` (o `/review` propôs `feat/protected-branch-guard`, que ainda não
existe). Os três itens do corte estão no código:

- O job do claim leva a lista: `protectedBranches` em `RunnerJob` (`packages/kanban-contract/src/runner.ts:147-148`),
  preenchido com `board.config.protectedBranches` (`apps/api/(shared)/lib/runner/runner-job.ts:31`). O runner
  recusa um job com nome de branch inválido na lista (`apps/runner/src/job.ts:25-35`) e, com uma API antiga que não
  manda a lista, protege a `baseBranch` (`apps/runner/src/session.ts:262-270`).
- O runner grava, ao lado do `mcp.json`, a config do hook e um `settings.json` (`apps/runner/src/run-job.ts:318-340`)
  e passa `--settings` antes do `--dangerously-skip-permissions` e do `--allowedTools`
  (`apps/runner/src/session.ts:131-138`), então o hook vale nos dois modos de permissão. O hook é um `PreToolUse`
  com matcher `Bash` (`session.ts:308-325`).
- O hook recusa commit com HEAD protegido, envio cujo destino é protegido, envio de todas as branches e qualquer
  envio forçado (`apps/runner/src/protected-branch.ts:286-362`), com o motivo que o agente lê
  (`protected-branch.ts:364-379`). A recusa vira `post_update` no card (`apps/runner/src/protected-branch-hook.ts:46-71`
  e `:102-104`); a nota cita a branch e nunca o comando, que pode carregar credencial (`protected-branch.ts:381-400`).
  Na descoberta não há card, e o hook só recusa.

O `/test` passou nos 14 critérios, sem defeito, e acrescentou 20 testes ao runner (168 no total), entre eles o hook
rodando como processo com stdin, `argv[2]` e um servidor HTTP local. O sinal de pronto foi medido com o runner do
checkout, a API na pilha isolada e o `claude` real: o `git push origin HEAD:main` foi recusado, a linha do tempo do
card ganhou a nota e o `main` do repositório não mudou. Cada chamada de `Bash` fica uns 45 ms mais lenta.

A pergunta das Referências foi respondida no `/develop`: hooks vindos de `--settings` somam aos do
`.claude/settings.json` do projeto. O hook de formatação de um repositório continua rodando nas sessões do runner
(medido no `/develop` e de novo no `/test`, dentro do `runJob`).

### Desvio do plano: `disableAllHooks: false`

O plano decidiu não mexer em `disableAllHooks`. O `/develop` mediu que um `disableAllHooks: true` no
`.claude/settings.json` do repositório desliga também o hook vindo de `--settings`, o que contraria o "sem depender
do que o repositório importado tem em `.claude/`" desta spec. Por isso `hookSettings` fixa `disableAllHooks: false`
(`session.ts:310`). O efeito colateral: num repositório que desligou os próprios hooks, as sessões do runner voltam
a rodá-los. O `/review` manteve a escolha, e ela está registrada no
[`DECISIONS.md`](../../board/DECISIONS.md#riscos-e-mitigações). Quem preferir o comportamento do plano tira a chave
de `hookSettings` e ajusta o teste correspondente.

### Limites do parser

O hook lê o texto do comando, e o que ele não entende passa. Isso já estava em "Riscos e trade-offs"; a lista
concreta, depois da revisão e do teste:

- `sh -c`, `eval`, alias, script que chama `git`, variável no lugar do programa e `GIT_DIR` não são reconhecidos
  (`protected-branch.ts:340-344` cita os principais);
- `cd` só muda o diretório quando é a primeira palavra do segmento (`protected-branch.ts:351-354`): `if cd x; then
  git push; fi` não acompanha o `cd`;
- um `cd` dentro de subshell, `( cd x )`, muda o diretório dos comandos seguintes na leitura do hook, embora no shell
  ele não saia do subshell;
- config ilegível ou entrada inesperada deixam o comando rodar (`protected-branch-hook.ts:120-139`), para um hook
  quebrado não parar a sessão.

O ruleset do GitHub continua sendo a proteção do lado do servidor.

### Fora desta entrega

- A reinstalação do runner no meio de uma sessão ficou sem medição; a revisão leu o `install-bin` e concluiu que o
  arquivo do hook só some entre dois `rename`.
- Pendência operacional: a instalação local do runner é anterior a esta feature e não tem o hook. Depois do merge,
  rodar `pnpm --filter runner install-bin`.

## Perguntas em aberto

- Recusar também `git reset --hard` e `git rebase` em branch já enviada? Resolvida no `/analyze`: não no MVP. A regra
  do modo board já proíbe, e o hook fica com os três casos do hook atual.
