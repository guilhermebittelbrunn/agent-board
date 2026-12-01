---
id: protected-branch-guard
title: Bloqueio de branch protegida aplicado pelo runner em todo repositório
status: approved
value: médio
effort: P
audience: confianca
phase: 2
area: [apps/runner, apps/api, packages/kanban-contract]
depends_on: []
contends_on: [apps/runner/src/session.ts]
feature: null
updated: 2026-12-01
---

# Bloqueio de branch protegida aplicado pelo runner em todo repositório

> **Resumo**
> - **O quê:** o runner aplica a cada sessão um hook que recusa commit em branch protegida, envio para branch protegida e envio forçado, lendo a lista `protectedBranches` do `board.yml`, sem depender do que o repositório importado tem em `.claude/`.
> - **Por quê:** a rede de segurança de branch protegida existe só neste repositório. Um repositório importado pelo kit não recebe o hook, e a lista do hook é fixa em `main`, `master`, `production` e `production-backup`, mesmo quando o `board.yml` declara outras.
> - **Status:** `approved` · valor médio · esforço P · confianca
> - **Próximo passo:** `/analyze protected-branch-guard` (aprovada pelo usuário em 2026-12-01)

## Problema

O [`DECISIONS.md`](../../docs/board/DECISIONS.md#riscos-e-mitigações) cita o hook `PreToolUse` de branch
protegida como mitigação do risco de um agente commitar onde não deve. Esse hook mora em `.claude/hooks/` deste
repositório e o kit não o instala. Num repositório importado, a proteção depende da lista de ferramentas que o
runner libera e do ruleset do GitHub, que ninguém confere na importação.

A lista do runner já é estreita no modo padrão (só o envio da branch do card), mas o runner soma a ela o
`permissions.allow` do repositório, e um repositório que libera o envio ou a troca de branch de forma ampla abre
a porta. Com a opção do runner que pula as permissões, nenhuma lista vale.

## O que já existe no repo

- `.claude/hooks/block-protected-branch-write.sh:9`: lista fixa `^(main|master|production|production-backup)$`;
  ligado em `.claude/settings.json:45-56`.
- `kit/apply.mjs:13-18`: o kit instala `board.yml`, `setup.sh`, a regra do modo board e o `/resolve-conflicts`;
  nenhum hook.
- `packages/kanban-contract/src/boardConfig.ts:118` e `:227-230`: `protectedBranches` existe e precisa conter a
  `baseBranch`; `:264` já recusa `branchPattern` que caia numa branch protegida.
- `apps/runner/src/session.ts:46-64` e `:135-147`: envio só da branch do card, somado à lista do repositório;
  `:132-133`: o modo `skip` desliga as permissões.
- `docs/SETUP.md:270` admite que, sem ruleset, a regra de não commitar em `main` depende do hook local.
- **Lacuna:** proteção que valha em qualquer repositório e com a lista do próprio board.

## Referências

- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (Claude Code Docs, coletado em
  2026-12-01): sem `--bare`, uma sessão `-p` roda os hooks do `.claude/settings.json` do projeto, e `--settings`
  aceita arquivo ou JSON. Hooks passados por `--settings` não rodam em modo `--bare`; o runner não usa esse modo.
- Não confirmado nesta rodada: como hooks vindos de `--settings` se combinam com os do projeto (se somam ou
  substituem). O `/analyze` precisa conferir na referência de configurações antes de escolher o mecanismo.

## Proposta — corte de MVP

- [ ] O job do claim leva `protectedBranches` do board; o runner gera a configuração do hook para a sessão e a
  passa em todos os modos de permissão, inclusive `skip`.
- [ ] O hook recusa commit com HEAD numa branch protegida, envio cujo destino é protegido e qualquer envio
  forçado, com motivo que o agente lê.
- [ ] Uma recusa vira `post_update` no card, para quem acompanha ver que o agente tentou.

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

## Perguntas em aberto

- Recusar também `git reset --hard` e `git rebase` em branch já enviada? — **recomendação:** não no MVP; a regra
  do modo board já proíbe, e o hook fica com os três casos do hook atual.
