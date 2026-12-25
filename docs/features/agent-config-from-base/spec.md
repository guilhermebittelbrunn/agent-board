---
id: agent-config-from-base
title: Permissões do agente vêm da base, e mudança nelas aparece antes do merge
status: done
value: médio
effort: M
audience: confianca
phase: 3
area: [apps/runner, apps/api, apps/app, packages/kanban-contract, packages/sdk]
depends_on: []
contends_on: ["apps/runner/src/run-job.ts", "apps/runner/src/session.ts", "apps/api/(shared)/lib/branch-changes/branch-changes-read.ts"]
feature: agent-config-from-base
updated: 2026-12-24
---

# Permissões do agente vêm da base, e mudança nelas aparece antes do merge

> **Resumo**
> - **O quê:** a sessão usa permissões, hooks e servidores MCP da branch base, e o card avisa quando a branch os altera.
> - **Por quê:** hoje uma etapa pode ampliar as permissões da etapa seguinte com um commit, sem ninguém aprovar.
> - **Status:** `done` · valor médio · esforço M · confianca
> - **Próximo passo:** entregue na branch `feat/agent-config-from-base`

## Problema

O arquivo `.claude/settings.json` do repositório diz o que o agente pode rodar. O runner lê esse arquivo na branch do
card, que é a mesma onde o agente faz commit. Se uma etapa edita a lista, por engano ou por causa de um texto plantado,
a etapa seguinte já roda com a lista nova, na máquina da pessoa. O mesmo vale para hooks e para o `.mcp.json`, que a
CLI carrega sozinha.

O merge também não chama atenção para isso. A tela lista os arquivos mudados, mas uma alteração nas regras do agente ou
num workflow de CI tem o mesmo peso visual de uma troca de texto.

Não há registro de abuso. Das 76 PRs mergeadas em `main` entre 2026-12-01 e 2026-12-24, nenhuma mexeu em
`.claude/settings.json`. Mudar outros arquivos que orientam o agente é comum: 23 das 76 tocaram regras, comandos,
skills, workflows, `.kanban/`, `CLAUDE.md` ou `kit/`.

## O que já existe no repo

- `apps/runner/src/run-job.ts:407`: `resolvePermissions` lê `allow` e `deny` do worktree.
- `apps/runner/src/session.ts:387`: leitura de `<worktree>/.claude/settings.json`.
- `apps/runner/src/session.ts:154`: argumentos da sessão, com o MCP do board e as configurações do runner, sem
  restringir as do projeto.
- [`runner-repo-deny-rules`](../runner-repo-deny-rules/spec.md), já entregue: o repositório pode proibir
  comandos. A proibição também vem da branch, então um commit pode retirá-la.
- `apps/api/(shared)/lib/branch-changes/branch-changes-read.ts:148`: o board já lê e guarda a lista de arquivos mudados
  na branch, e marca quando ela veio cortada (`truncated`).
- `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:298`: ponto em que o board decide se aceita uma ação na PR.
- **Lacuna:** a configuração que governa o agente não tem origem confiável, e a mudança nela não é destacada.

## Referências

- [Claude Code em modo não interativo](https://code.claude.com/docs/en/headless), coletado em 2026-12-24: sem `--bare`,
  os hooks e o `.mcp.json` do projeto carregam mesmo em pasta nunca confiada.
- [Permissões do Claude Code](https://code.claude.com/docs/en/permissions), coletado em 2026-12-24:
  `--setting-sources user` deixa de fora as configurações do projeto e o `.mcp.json`.
- [Segurança da claude-code-action](https://github.com/anthropics/claude-code-action/blob/main/docs/security.md), coletado
  em 2026-12-24: a action restaura os arquivos de configuração a partir da base antes de iniciar.

## Proposta — corte de MVP

- [x] A lista de comandos permitidos vem do `.claude/settings.json` da branch base.
- [x] A lista de proibidos soma a da base e a da branch: a branch pode restringir mais, nunca menos.
- [x] Hooks e servidores MCP do projeto usados na sessão são os da base.
- [x] Quando a branch difere da base nesses arquivos, o log da execução diz que a versão da base foi usada.
- [x] O card mostra um aviso quando a branch muda arquivos que governam o agente ou o CI: configurações e hooks do
      Claude, `.mcp.json`, `.kanban/` e workflows. O aviso lista os arquivos.
- [x] A confirmação do merge repete o aviso. O merge continua permitido.

### Fora do corte

- Trazer da base também `CLAUDE.md`, regras, comandos e skills: são conteúdo de trabalho em quase um terço das PRs deste
  repositório, e o agente precisa vê-los para editá-los.
- Incluir `CLAUDE.md` e regras no aviso do merge: apareceriam em muitas PRs, e o aviso perderia o efeito.
- Exigir uma segunda pessoa para aprovar: CODEOWNERS e regras de branch do GitHub já fazem isso.
- Isolar a máquina: esta spec não mexe em sandbox. As brechas da `runner-sandbox` estão em
  [A59](../../../specs/reference/AUDIT.md#achados-e-pendências).
- Etapas na nuvem: ali o runner não monta a sessão.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Lista de caminhos sensíveis, compartilhada pela API e pela tela |
| `packages/sdk` | Marca de arquivo sensível nas mudanças da branch |
| `apps/api` | Classifica os arquivos já lidos |
| `apps/app` | Aviso no card e na confirmação do merge |
| `apps/runner` | Leitura das configurações pela base e montagem da sessão com elas |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Um card que acrescenta um comando permitido não consegue usá-lo nas próprias etapas. Só vale depois do merge. É o
  efeito desejado, e o log precisa explicar a recusa.
- Restringir as fontes de configuração pode esconder outras coisas do projeto, como comandos e skills. O efeito exato não
  foi confirmado. O plano precisa testar com a CLI antes de escolher o caminho.
- A leitura de arquivos mudados tem teto, tanto no board quanto na API do GitHub. Numa PR muito grande, o aviso deve
  dizer que a lista está incompleta.
- A proteção cobre a configuração, não o código. Um script do repositório alterado pela branch continua rodando quando o
  agente o chama.

## Sinais de pronto

- Uma branch que amplia `permissions.allow` não muda o que a etapa seguinte pode rodar.
- Uma branch que apaga uma proibição continua proibida.
- O card de uma branch que altera um workflow mostra o aviso, e a confirmação do merge o repete.
- Uma branch sem mudança nesses arquivos se comporta como hoje.

## Perguntas em aberto

Nenhuma.
