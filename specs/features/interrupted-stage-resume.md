---
id: interrupted-stage-resume
title: Etapa interrompida pelo limite de uso ou pelo prazo continua da mesma sessão
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [apps/runner, apps/api, packages/kanban-contract, packages/sdk, apps/app]
depends_on: []
contends_on: ["apps/runner/src/run-job.ts", "apps/api/(shared)/lib/orchestrator/decide.ts", "packages/kanban-contract/src/run.ts"]
feature: interrupted-stage-resume
updated: 2026-12-24
---

# Etapa interrompida pelo limite de uso ou pelo prazo continua da mesma sessão

> **Resumo**
> - **O quê:** o board retoma sozinho a sessão interrompida, na mesma pasta e na mesma máquina, em vez de recomeçar a etapa.
> - **Por quê:** hoje uma etapa cortada perto do fim joga fora tudo o que não subiu e gasta o limite de novo para refazer.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop`

## Problema

Uma etapa longa pode ser cortada por dois motivos que não são defeito dela: o limite de uso da assinatura acabou ou o prazo venceu. Nos dois casos o board sabe tentar de novo, mas a nova tentativa nasce do zero. O runner já apagou a pasta, e com ela foram os arquivos sem commit e os commits sem push. A nova sessão relê o repositório, refaz o raciocínio e gasta limite outra vez.

No prazo o efeito é pior: se a etapa precisa de mais tempo do que o prazo permite, repetir do começo leva ao mesmo corte. A repetição automática se esgota, e o card para esperando uma pessoa.

## O que já existe no repo

- `apps/runner/src/run-job.ts:753` — a pasta é guardada só quando a sessão bate no limite de turnos.
- `apps/api/(shared)/lib/orchestrator/continue-stage.ts:27` — o botão "continuar" põe uma execução na fila presa ao runner que guardou a sessão. Só depois do limite de turnos e só por clique.
- `apps/api/(shared)/lib/orchestrator/decide.ts:658` — a espera pelo limite de uso agenda uma execução nova.
- `packages/kanban-contract/src/run.ts:102` — uma continuação por etapa, com a pasta guardada por 72 horas.
- `apps/runner/src/session.ts:157` — o runner já sabe abrir a sessão com `--resume`.
- `apps/runner/src/report.ts:32` — no prazo o runner não fecha a etapa: quem fecha é o board, e o token da execução já não vale depois do vencimento (`apps/runner/src/run-job.ts:362`).
- **Lacuna:** as peças de retomada existem, mas não valem para limite de uso nem para prazo, e nenhuma retomada é automática.

## Referências

- [Claude Code em modo não interativo](https://code.claude.com/docs/en/headless), coletado em 2026-12-24: `--resume <session_id>` continua uma conversa anterior. Um processo encerrado por SIGTERM deixa o turno inacabado.
- Specs entregues: [`turn-limit-resume`](../../docs/features/turn-limit-resume/spec.md), que previu a extensão para o prazo, e [`usage-limit-pause`](../../docs/features/usage-limit-pause/spec.md).

## Proposta — corte de MVP

- [ ] Uma etapa de card cortada pelo limite de uso guarda a pasta e a sessão. Quando o limite volta, a execução agendada continua dessa sessão.
- [ ] Uma etapa cortada pelo prazo também guarda. A repetição automática que já existe passa a continuar em vez de recomeçar, com prazo novo.
- [ ] A retomada vai para o mesmo runner. Se ele não estiver disponível 15 minutos depois da hora marcada, a etapa recomeça do zero em qualquer runner da pessoa, como hoje.
- [ ] Se a sessão não abrir ou a pasta não existir mais, a mesma execução recomeça do zero, sem gastar outra repetição.
- [ ] Cada etapa tem no máximo uma retomada automática por prazo. A linha do tempo diz se a execução continuou ou recomeçou, e por quê.

### Fora do corte

- Queda do runner ou da máquina: a pasta pode ter ficado, mas o runner não chegou a informar que a guardou. Pede outra detecção.
- Etapas na nuvem: a pasta não está sob controle do board.
- Descoberta, auditoria e preparo de repositório: são curtas ou não deixam trabalho em arquivo.
- Mudar o prazo ou os turnos da etapa: já é configuração do board.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Motivos de saída que permitem retomar, limite de retomadas, tempo de espera pelo runner |
| `packages/sdk` | Tipo da execução com a origem da retomada |
| `apps/api` | Decisão de continuar ou recomeçar na espera do limite e na repetição; soltura do vínculo com o runner |
| `apps/app` | Texto da linha do tempo e do cartão em espera |
| `apps/runner` | Guardar a pasta em mais dois casos e recomeçar quando a sessão não abre |
| Infra/env | Nenhuma variável. Mais disco usado na máquina do runner enquanto a pasta espera |

## Riscos e trade-offs

- **Disco.** Cada pasta guardada tem as dependências instaladas. A limpeza de 72 horas já existe, e o runner já para de pegar trabalho sem espaço. Um limite semanal pode passar de 72 horas; nesse caso a etapa recomeça.
- **Sessão ruim que continua ruim.** Se a etapa bateu no prazo por estar em círculo, retomar repete o círculo. Por isso há uma retomada só.
- **Aviso no prazo.** Como o runner não fecha a etapa vencida, o board precisa de outro jeito de saber que a pasta foi guardada antes de agendar a retomada. O plano decide qual.
- A sessão retomada carrega a conversa anterior, e o consumo por turno pode ser maior que o de uma sessão nova. O saldo não foi medido. O plano deve comparar um caso real.
- `failure-diagnosis` e `run-steering`, ainda em branch, mexem nos mesmos arquivos do runner e precisam entrar antes.

## Sinais de pronto

- Com o agente de teste simulando o limite de uso, a segunda execução abre com a mesma sessão e encontra um arquivo sem commit deixado pela primeira.
- Uma etapa cortada pelo prazo continua e termina.
- Com o runner original desligado, a etapa recomeça em outro depois da espera.
- Com a pasta apagada à mão, a execução recomeça sozinha e o motivo aparece na linha do tempo.

## Perguntas em aberto

- A retomada por limite de uso conta no teto de uma? — **recomendação:** não; o limite da assinatura não é sinal de etapa ruim. O teto de uma vale para o prazo.
- Quanto esperar pelo runner original? — **recomendação:** 15 minutos, fixo no contrato.
