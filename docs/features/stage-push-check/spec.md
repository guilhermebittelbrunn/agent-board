---
id: stage-push-check
title: Etapa só fecha com sucesso se o trabalho subiu para a branch
status: done
value: alto
effort: P
audience: confianca
phase: 3
area: [apps/runner, apps/api, apps/app, packages/kanban-contract, packages/sdk, packages/internationalization]
depends_on: []
contends_on: ["apps/runner/src/session.ts", "apps/runner/src/run-job.ts"]
feature: stage-push-check
updated: 2026-12-25
---

# Etapa só fecha com sucesso se o trabalho subiu para a branch

> **Resumo**
> - **O quê:** o runner confere, antes de o agente fechar a etapa com sucesso, se tudo foi commitado e enviado.
> - **Por quê:** o worktree é apagado no fim da etapa, e o que não subiu se perde com o card marcado como pronto.
> - **Status:** `done` · valor alto · esforço P · confianca
> - **Próximo passo:** entregue; falta o merge de `feat/stage-push-check`

## Problema

A regra do modo board diz que toda etapa termina com commit e push. Quem cumpre a regra é o agente, e ninguém
confere. Se ele esquece um arquivo, ou se o push é recusado e ele informa sucesso mesmo assim, o board aceita e
avança o card.

Logo depois, o runner apaga o worktree. A etapa seguinte parte da branch remota, sem o trabalho perdido, e revisa
ou testa outra coisa. A pessoa descobre na PR, quando descobre. Dentro de um ciclo não há ninguém para notar.

Não há medição de quantas vezes isso já aconteceu neste repositório. O que o código mostra é que o caminho existe e
que ele falha em silêncio.

## O que já existe no repo

- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:116`: na escrita de spec, o board recusa o sucesso quando o
  rascunho não está na branch ou está inválido, enquanto o agente ainda pode corrigir. É o mesmo princípio, só para
  essa etapa.
- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:150`: nas demais etapas, o sucesso é aceito direto.
- `apps/runner/src/git.ts:65`: o worktree é removido com `--force`. Ele só fica na máquina quando a etapa para no
  limite de turnos (`apps/runner/src/run-job.ts:753`), para a continuação usar.
- `apps/runner/src/git.ts:48`: a próxima etapa recria a branch local a partir da remota.
- `apps/runner/src/session.ts:363`: o runner já injeta um hook na sessão, só para `Bash`, que nega comandos com um
  motivo legível para o agente.
- `apps/runner/src/run-job.ts:855`: quando a sessão acaba sem `complete_stage`, o runner já fecha a etapa como
  `failed`. Esse caso não passa por sucesso.
- `apps/api/(shared)/lib/runner/runner-finish.ts:55`: a nota de fim que o runner manda ao card já leva a contagem de
  permissões negadas. É montada só com números e enums conferidos, sem texto livre do runner.
- [`board-mode.md`](../../../.claude/rules/board-mode.md), seção 3: a regra que hoje depende só do agente.
- **Lacuna:** nada compara o worktree com a branch remota antes de aceitar o sucesso.

## Referências

- [Hooks do Claude Code](https://code.claude.com/docs/en/hooks), coletado em 2026-12-24: um hook `PreToolUse` pode
  casar com ferramentas de um servidor MCP, recebe os argumentos da chamada e pode negá-la com um motivo mostrado ao
  agente.

## Proposta — corte de MVP

- [x] No runner local, fechar a etapa com `success` é negado enquanto houver commit que não está na branch remota ou
      arquivo versionado com mudança sem commit.
- [x] A negativa diz ao agente o que falta: quantos commits não subiram e quais arquivos estão modificados.
- [x] Arquivo novo que não está no `.gitignore` também bloqueia. A mensagem oferece as duas saídas: commitar ou
      apagar.
- [x] Os outros resultados (`needs_input`, `needs_rework`, `failed`) não são bloqueados, mas o relatório do card
      ganha uma linha quando havia trabalho não enviado.
- [x] Fora de um ciclo, depois de três negativas na mesma execução o fechamento passa, e o card mostra um aviso de
      que parte do trabalho não subiu, com a lista de arquivos.
- [x] Dentro de um ciclo, depois de três negativas a etapa termina como `failed`, com a mesma lista no relatório. A
      próxima etapa não começa sem o trabalho.
- [x] Descoberta, auditoria e preparo de repositório ficam de fora: vale só para execução de card.

### Fora do corte

- Dar o push no lugar do agente: o runner não sabe se o que sobrou é trabalho ou lixo de teste.
- Etapas na nuvem: ali não há runner. O board poderia comparar o sha informado com o da branch no GitHub, numa
  extensão posterior.
- Rodar lint e testes antes de aceitar o sucesso: é outra garantia, com outro custo, e cabe numa spec própria.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Campo opcional de trabalho não enviado no fim da execução, com limite de itens e de tamanho |
| `packages/sdk` | Tipo do aviso no relatório |
| `apps/api` | Guarda e devolve o aviso junto do relatório |
| `apps/app` | Linha de aviso no relatório da etapa |
| `packages/internationalization` | Texto do aviso |
| `apps/runner` | Conferência antes do fechamento e contagem de negativas |
| Infra/env | Nenhuma. Quem usa o runner precisa atualizá-lo |

## Riscos e trade-offs

- Arquivo gerado pela instalação de dependências pode aparecer como modificado e bloquear uma etapa correta. O teto
  de três negativas evita que a execução fique presa, e a mensagem deixa o agente decidir. Dentro de um ciclo, o
  custo é maior: a etapa falha se o agente não limpar o arquivo.
- A comparação com a branch remota usa o que o git local sabe. Quando a conferência não consegue responder, por falta
  de rede ou erro do git, ela deixa passar com aviso em vez de travar, inclusive dentro de um ciclo.
- Etapa sem commit nenhum numa branch que ainda não existe no remoto não tem trabalho pendente e precisa fechar
  normalmente.
- Nome de arquivo é texto vindo da máquina do runner. O aviso precisa tratá-lo como dado, sem interpretar markdown.
- As branches `feat/failure-diagnosis` e `feat/run-steering`, ainda não mergeadas em 2026-12-24, mexem no
  `run-job.ts`, e a segunda também no `session.ts`. Vale esperar uma delas entrar antes do `/develop`.

## Sinais de pronto

- Com o agente de teste, uma etapa que commita e não dá push recebe a negativa, envia o commit e fecha com sucesso.
- Fora de um ciclo, uma etapa que insiste três vezes fecha, e o card mostra o aviso com os arquivos.
- Dentro de um ciclo, a mesma etapa termina como `failed`, e a etapa seguinte não começa.
- Uma etapa limpa fecha sem chamada extra ao agente.

## Perguntas em aberto

Nenhuma. A proposta perguntava se, depois do teto de negativas, a etapa passa com aviso ou falha. Ficou a recomendação
que veio com ela: passa com aviso fora do ciclo e falha dentro dele, onde ninguém lê o aviso antes da próxima etapa.
Está no corte acima.
