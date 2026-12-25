---
id: stage-verify-command
title: Runner roda os gates do repositório antes de aceitar o sucesso da etapa
status: done
value: alto
effort: M
audience: confianca
phase: 3
area: [packages/kanban-contract, apps/runner, apps/api, apps/app]
depends_on: [stage-push-check]
contends_on: ["packages/kanban-contract/src/boardConfig.ts", "apps/runner/src/run-job.ts", "apps/runner/src/session.ts"]
feature: stage-verify-command
updated: 2026-12-25
---

# Runner roda os gates do repositório antes de aceitar o sucesso da etapa

> **Resumo**
> - **O quê:** cada etapa pode ter um comando de verificação no `board.yml`, rodado pelo runner antes de o sucesso valer.
> - **Por quê:** o board só sabe que os testes passaram porque o agente disse. O CI desmente depois, com a PR aberta.
> - **Status:** `done` · valor alto · esforço M · confianca
> - **Próximo passo:** nenhum; entregue na branch `feat/stage-verify-command`. A dependência `stage-push-check` segue sem construção e não foi necessária.

## Problema

O relatório de cada etapa traz a seção "Verificação", escrita pelo agente. O board não mede nada. Quando o agente roda só parte dos gates, lê mal a saída ou resume com otimismo, a etapa fecha verde e o erro segue para a próxima.

A primeira medição independente é o CI, que só roda com a PR aberta, depois de desenvolver, revisar e testar. Aí o board dispara uma correção automática, que é outra sessão, com outra leitura do repositório e outra parte do limite de uso. Corrigir na sessão que causou o erro evita abrir essa segunda.

## O que já existe no repo

- `packages/kanban-contract/src/boardConfig.ts:125` — configuração da etapa, sem comando de verificação.
- `packages/kanban-contract/src/boardConfig.ts:257` — `environment` só tem instalação e preparo.
- `apps/runner/src/run-job.ts:554` — o runner já executa a instalação do repositório fora do agente e falha a etapa se ela falhar.
- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:150` — o fechamento aceita o relatório do agente.
- `pr-checks-autofix`, já entregue — corrige checks vermelhos, mas depois da PR.
- **Lacuna:** nenhum ponto entre o fim do trabalho do agente e a PR mede os gates de forma independente.

## Referências

- [Hooks do Claude Code](https://code.claude.com/docs/en/hooks), coletado em 2026-12-24: um hook pode negar uma ferramenta MCP com um motivo que o agente lê; o tempo padrão de um hook de comando é 600 segundos. A própria página usa "Test suite must pass before proceeding" como exemplo de bloqueio.
- Prevalência em outros boards de agentes: não confirmada nesta rodada.

## Proposta — corte de MVP

- [ ] O `board.yml` aceita, por etapa, um comando de verificação opcional. Sem ele, nada muda.
- [ ] Quando o agente tenta fechar com `success`, o runner roda o comando no worktree. Código de saída zero aceita o fechamento.
- [ ] Se falhar, o fechamento é negado, e o agente recebe o final da saída do comando, com tamanho limitado, para corrigir na mesma sessão.
- [ ] Depois de duas falhas, a etapa fecha como `needs_rework` nas etapas que têm retorno configurado e como `failed` nas demais.
- [ ] O relatório do card mostra o resultado medido pelo runner, separado do texto do agente: comando, passou ou falhou, duração e, na falha, o final da saída.
- [ ] O comando lido é o da branch base, para a branch do card não poder trocar o próprio gate.
- [ ] A verificação tem tempo máximo próprio e cabe dentro do prazo da etapa.

### Fora do corte

- Verificação na nuvem: não há runner para executar o comando.
- Vários comandos com nomes e resultados separados: um comando de shell já encadeia os gates.
- Editar o comando pela tela: o `board.yml` é a fonte. A tela de configuração mostra o valor, só para leitura.
- Cobertura mínima ou nota de qualidade: é decisão do repositório, dentro do comando dele.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Campo opcional na etapa, resultado da verificação no fim da execução, limites |
| `packages/sdk` | Tipo do resultado medido |
| `apps/api` | Envia o comando no trabalho do runner; grava e devolve o resultado |
| `apps/app` | Bloco do resultado medido no relatório; valor na tela de configuração |
| `apps/runner` | Execução do comando no fechamento, corte da saída, contagem de falhas |
| Infra/env | Documentar o campo no kit. Neste repositório, o valor seria a linha de gates do `CLAUDE.md` |

## Riscos e trade-offs

- **Tempo.** O gate roda uma segunda vez depois de o agente já ter rodado. Neste repositório o cache do turbo absorve lint, tipos e testes sem mudança, mas `test:emulator` nunca vem do cache. A duração não foi medida aqui; o plano precisa medir antes de sugerir um padrão.
- **Teste instável** trava etapa boa. O teto de duas falhas limita o prejuízo, e o card mostra a saída para a pessoa julgar.
- **Máquina ocupada.** Com várias vagas no mesmo runner, gates simultâneos disputam CPU e portas dos emuladores.
- A saída do comando pode conter segredo. Ela precisa passar pelo mesmo tratamento que o runner já dá aos textos que envia.
- Usa o mesmo ponto de fechamento de `stage-push-check`; fazer as duas em paralelo gera conflito.

## Sinais de pronto

- Com um comando que falha, o agente de teste recebe a saída, corrige e fecha com sucesso.
- Com um comando que sempre falha, a etapa fecha como retrabalho depois da segunda vez.
- O card mostra "verificação passou" com a duração, sem depender do texto do agente.
- Um `board.yml` sem o campo se comporta como hoje.

## Perguntas em aberto

- Em quais etapas ligar neste repositório? — **recomendação:** desenvolvimento e revisão. O teste já roda a suíte inteira por definição.
- O gate completo ou só lint e tipos? — **recomendação:** começar por lint, tipos e testes sem emulador, e ampliar depois de medir a duração.
