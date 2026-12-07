# Handoff: sessões do runner respeitam as regras `deny` do repositório

## O que foi feito

- `apps/runner/src/session.ts`: `readRuleList` (helper privado) alimenta `readAllowList` e a nova `readDenyList`, com o
  mesmo filtro de regra que começa com `-`. `AgentPermissions` ganhou `deny?: string[]` nos dois modos. `buildAgentArgs`
  junta `deniedTools(job, runnerHome)` e o `deny` do repositório sem repetição no `--disallowedTools`, e tira do
  `--allowedTools` toda regra que esteja negada.
- `apps/runner/src/run-job.ts`: `resolvePermissions` é exportada, lê o `deny` nos dois modos e loga "permissions.deny do
  repositório: nenhuma regra" ou "N regra(s) aplicada(s) (…)".
- `apps/runner/src/cli.ts`: o aviso do `--dangerously-skip-permissions` cita as regras `deny`.
- `docs/board/CONTRACT.md`: parágrafo "Permissões da sessão" diz o que o runner copia e o que não copia.

## Verificação (instrumento)

- `pnpm check`: sem correções pendentes.
- `pnpm --filter runner typecheck`: sem erros.
- `pnpm --filter runner test`: 357 testes passando, incluindo os novos (leitura do `deny`, filtro de `-`, `argv` nos dois
  modos, junção sem repetição com a descoberta, regra negada fora do `--allowedTools`, `resolvePermissions` e o log).

## Divergência do plano

O plano citava `deniedTools(job)`; no código atual a função recebe também a home do runner
(`deniedTools(job, runnerHome)`). A junção usa a assinatura atual.

## A verificar no `/test`

- M1 a M5 do plano (seção 8): o `claude` real recusa com o `argv` montado, com e sem o `deny` do arquivo, nos dois modos.
  Nada disso foi executado aqui; os testes unitários provam só o `argv`.
- `pnpm --filter runner install-bin` depois do merge para a instalação local levar a mudança.
