---
id: run-steering
title: Comentário no card chega à sessão que está rodando
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/runner, apps/api, apps/app, packages/kanban-contract, packages/sdk]
depends_on: []
contends_on: [apps/runner/src/session.ts, apps/runner/src/supervisor.ts, "apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts"]
feature: run-steering
updated: 2026-12-23
---

# Comentário no card chega à sessão que está rodando

> **Resumo**
> - **O quê:** no runner local, um comentário escrito no card enquanto a etapa roda entra na sessão do `claude -p` como nova mensagem, sem parar a execução.
> - **Por quê:** hoje o comentário só chega na próxima execução. Para corrigir um rumo errado, a pessoa para a etapa e dispara de novo, e perde o trabalho e os turnos já gastos.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum; entregue na branch `feat/run-steering`

## Problema

Quem acompanha uma etapa pelo registro da sessão vê o agente tomar um caminho errado: ler o arquivo errado,
ignorar uma restrição da spec, rodar a suíte inteira quando só um pacote importa. O board aceita comentário a
qualquer momento, mas guarda o texto até a próxima execução da etapa. Sobram duas saídas: esperar a etapa
terminar errada e pedir retrabalho, ou clicar em Parar e disparar de novo com o pedido. As duas gastam turnos,
e a segunda descarta o que a sessão já tinha feito.

## O que já existe no repo

- `apps/runner/src/session.ts:147-195`: `buildAgentArgs` monta `claude -p <prompt> --output-format stream-json`.
  O prompt vai como argumento, sem `--input-format stream-json`.
- `apps/runner/src/supervisor.ts:99-103`: o processo do agente nasce com `stdio: ["ignore", "pipe", "pipe"]`.
  Não há canal para mandar mensagem à sessão depois que ela começa.
- `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:36`: o heartbeat devolve só `active` e
  `sessionSeq`. É por ele que o board avisa o runner de uma parada (`docs/board/CONTRACT.md:220`).
- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:174` e `:215`: `steerersOf` define quem pode orientar
  a execução por comentário (membro ativo com papel que dispara etapa). `feedback.comments` entrega os
  comentários desde o fim da última execução, no `get_card` da execução seguinte.
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/comments/route.ts:12`: o comentário é gravado na etapa em que
  o card está.
- **Lacuna:** nada leva um comentário a uma sessão que já começou.

## Referências

- Claude Code, CLI: `--input-format stream-json` aceita mensagens pela entrada padrão em modo `-p`. Com
  `--max-turns`, uma mensagem que ainda está na fila quando o limite encerra um turno começa outro turno, com
  limite próprio. `--replay-user-messages` devolve na saída cada mensagem recebida.
  https://code.claude.com/docs/en/cli-reference (coletado em 2026-12-18)
- Claude Code, modo headless: com entrada em stream-json, fechar a entrada e a saída pode interromper comandos em
  segundo plano. O programa deve ler a saída até a sessão terminar.
  https://code.claude.com/docs/en/headless (2026-12-18)
- GitHub Copilot coding agent: a pessoa escreve no painel de agentes sem parar a execução, e o Copilot aplica a
  mensagem depois da ferramenta em curso.
  https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/track-copilot-sessions (2026-12-18)
- Cursor cloud agents: mensagem de acompanhamento durante a execução, entregue na próxima chamada de ferramenta,
  e endpoint `add-followup` na API. https://docs.cursor.com/en/background-agent/api/add-followup e
  https://cursor.com/changelog/08-19-26 (2026-12-18)
- Linear e Devin: orientação da sessão pelo fio da issue. https://linear.app/docs/coding-sessions e
  https://docs.devin.ai/integrations/linear.md (2026-12-18)
- Prevalência: 4 das 5 ferramentas consultadas oferecem isso. Não confirmado para o OpenAI Codex cloud.

## Proposta — corte de MVP

- [ ] Na tela do card, com execução ativa no runner local, o campo de comentário oferece "Enviar ao agente
      agora". O comentário entra na linha do tempo como hoje, marcado como enviado à sessão.
- [ ] O runner recebe os comentários pendentes no ciclo do heartbeat e os escreve na sessão como mensagem de
      usuário. O formato deixa claro que é comentário de quem acompanha, tratado como dado (regra 16).
- [ ] O registro da sessão mostra quando a mensagem entrou. A linha do tempo marca o comentário como entregue
      ou não entregue (a sessão terminou antes).
- [ ] Só quem está em `steerersOf` envia ao vivo, e a API confere isso. O `viewer` continua comentando como hoje.
- [ ] Comentário não entregue chega pelo `feedback.comments` na próxima execução, como hoje.

### Fora do corte

- Nuvem (tarefas agendadas): o disparo é um `POST /fire` e o board não tem canal com a sessão.
- Interromper o turno em curso: a mensagem entra quando a sessão aceita a próxima entrada.
- Mensagem ao vivo a partir de comentário da PR no GitHub: o `/mediate` continua cuidando disso.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de entrega do comentário e lote de mensagens devolvido pelo heartbeat |
| `packages/sdk` | Opção de envio ao vivo na action de comentário |
| `apps/api` | Heartbeat devolve os comentários pendentes do `run` e marca a entrega; guard por `steerersOf` |
| `apps/app` | Ação no campo de comentário e selo de entregue na linha do tempo |
| `apps/runner` | Sessão com entrada em stream-json; escreve na entrada e a fecha ao fim da etapa |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Enquanto a entrada estiver aberta, a sessão não termina sozinha ao fim do turno. O runner passa a decidir quando
  fechá-la (depois do `result`, sem mensagem pendente). Um erro aqui deixa a etapa pendurada até o
  `stageTimeoutMinutes`.
- A entrega depende do intervalo do heartbeat. O MVP aceita alguns segundos de atraso.
- Um comentário que contradiz a spec muda o rumo sem passar pelo plano. O relatório da etapa deve dizer o que fez
  com cada mensagem, como já faz com `feedback`.
- Segundo a documentação, cada mensagem pode abrir um turno com limite próprio, o que pode passar do teto da
  etapa. Medir no `/analyze`.

## Sinais de pronto

- Com uma etapa rodando no runner local, um comentário enviado ao vivo aparece no registro da sessão em menos de
  um minuto, e a sessão responde a ele sem reiniciar.
- Um `viewer` que tenta o envio ao vivo recebe recusa da API.
- Um comentário enviado depois do fim da sessão aparece como não entregue e chega no `feedback` da execução
  seguinte.

## Perguntas em aberto

- O envio ao vivo é o padrão do campo durante a execução, ou uma ação separada? — **recomendação:** ação separada,
  para não mudar o que um comentário comum significa.
- O que a sessão recebe junto do texto? — **recomendação:** autor e texto, no formato do `feedback.comments`.
