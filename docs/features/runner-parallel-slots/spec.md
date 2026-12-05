---
id: runner-parallel-slots
title: Um runner roda mais de uma etapa ao mesmo tempo
status: done
value: médio
effort: M
audience: time
phase: 3
area: [apps/runner, packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [apps/runner/src/poll.ts]
feature: runner-parallel-slots
updated: 2026-12-04
---

# Um runner roda mais de uma etapa ao mesmo tempo

> **Resumo**
> - **O quê:** o runner ganha um número de vagas, e cada vaga roda uma etapa no próprio worktree.
> - **Por quê:** um ciclo com três specs na mesma máquina roda uma etapa por vez, e o WIP das colunas não muda nada.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** nenhum. Entregue pela PR #49, mergeada em `main` em 2026-12-04; a conferência está na seção "Entrega".

## Problema

O runner pega uma etapa, espera terminar e só então pede a próxima. Num ciclo com várias specs, ou com cards
em colunas diferentes, tudo vira uma fila única na máquina, mesmo que ela aguente duas ou três sessões. Hoje a
saída é registrar vários runners e manter vários processos ou serviços, cada um com token, log e atualização
próprios. Para G4, uma noite de fila única comporta poucas etapas.

## O que já existe no repo

- `apps/runner/src/poll.ts:51-91`: laço sequencial de claim e execução; o `runJob` é aguardado antes do
  próximo claim.
- `apps/runner/src/lock.ts:20-40`: trava de um processo por runner na máquina. Com vagas, o runner continua
  sendo um processo só.
- `apps/runner/src/repo-lock.ts:30-40` e `apps/runner/src/git.ts:60-73`: trava por repositório e worktree
  por run, com limpeza.
- `apps/runner/src/supervisor.ts`: heartbeat e encerramento da sessão por run.
- `packages/kanban-contract/src/runner.ts:129`: payload que o runner recebe no claim.
- **Lacuna:** nenhuma noção de vagas; o board trata o runner como uma execução por vez.

## Referências

- Execução paralela de etapas em [`cycle-runs`](../cycle-runs/spec.md) (entregue, até duas specs por ciclo).
- `runner-service` (entregue, `docs/features/runner-service/spec.md`) para o serviço que sobe o runner.

## Proposta — corte de MVP

- [x] Opção `--slots <n>` no runner e no `service install`, padrão 1 e teto baixo (4).
- [x] Cada vaga faz claim e roda a etapa de forma independente, com heartbeat próprio. Uma etapa que falha
  não derruba as outras.
- [x] Duas etapas do mesmo card nunca rodam juntas. Etapas de cards diferentes do mesmo repositório rodam em
  worktrees separados, e a trava de repositório cobre só o clone e o fetch.
- [x] O poll informa as vagas livres, e o board entrega ao runner no máximo esse número de runs.
- [x] A página de credenciais mostra a ocupação por runner (ex.: "2 de 3 vagas ocupadas").
- [x] Ctrl+C e `SIGTERM` interrompem todas as vagas e reportam cada etapa como interrompida.
- [x] O log do runner identifica a run de cada linha, para que as vagas não se misturem.

### Fora do corte

- Balancear entre runners de máquinas diferentes: o board já entrega a quem pede.
- Limite por consumo de CPU ou memória.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Vagas livres no schema do poll |
| `apps/api` | Claim respeita as vagas; contagem de runs ativas por runner |
| `apps/app` | Ocupação por runner na página de credenciais |
| `apps/runner` | Laço com várias vagas, log separado por run |

## Riscos e trade-offs

- Duas sessões dividem o limite da mesma assinatura e chegam a ele mais cedo. O repositório ainda não tem
  pausa por limite de uso; sem ela, as vagas extras terminam em `failed` quando o limite chega.
- Portas do app e do emulador podem conflitar num `/test` paralelo. A busca por porta livre já existe, mas
  precisa ser medida com duas vagas.
- Lockfile e `node_modules` em cada worktree aumentam o uso de disco.

## Sinais de pronto

- Com `--slots 2`, duas etapas de cards diferentes rodam ao mesmo tempo e terminam com commits nas branches
  certas.
- Parar o runner deixa as duas etapas como interrompidas, sem processo órfão.

## Decisões

A spec veio de uma proposta aceita sem pedido de refinamento; as duas perguntas da proposta foram fechadas
pela recomendação dela:

- **Padrão de vagas no `service install`:** 1, para não mudar o comportamento de quem já usa.
- **`/test` em paralelo na mesma máquina:** permitido, apoiado na busca de porta livre. A medição com duas
  vagas vem antes de qualquer mudança de padrão.

## Perguntas em aberto

Nenhuma.

## Entrega

Entregue pela PR #49 (`feat/runner-parallel-slots`), mergeada em `main` em 2026-12-04. Os sete itens do corte foram
conferidos no código de `main` em 2026-12-04; a evidência por item está na seção "Entregues" do
[`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` aprovou sem defeito de código e deixou três
pontos sem medição ao vivo: a instalação real do serviço com `--slots 2`, o segundo Ctrl+C com várias vagas e duas
pilhas de teste em worktrees diferentes.

O que saiu diferente do texto acima:

- O runner informa o total de vagas no `claim`, e a API calcula as livres a partir das runs ativas que ela mesma
  registra. O efeito é o pedido: o runner recebe no máximo as vagas que tem.
- Duas etapas do mesmo card não são recusadas: a segunda espera a primeira terminar na mesma branch e só então
  começa.
- A linha de ocupação só aparece para runner online com mais de uma vaga, por decisão tomada no board durante o plano.
- Fora do corte, o Novo ciclo passou a contar vagas online, não runners, no aviso da opção "Até 2".
- O risco sobre o limite de uso ficou menor: a pausa por limite chegou antes, pela `usage-limit-pause` (PR #36).
