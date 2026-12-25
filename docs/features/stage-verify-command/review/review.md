# Revisão: stage-verify-command

Resultado: aprovada para o `/test`, sem achado bloqueante. Cinco correções pequenas aplicadas.

Diff revisado: `origin/main...HEAD` (78 arquivos). A branch `feat/stage-verify-command` já continha a base.

## Como a revisão foi feita

O subagent de revisão caiu por falha de rede depois de aplicar as correções e antes de escrever o relatório. O
orquestrador conferiu cada correção, leu o código de produção da API, do runner, do contrato e do app, e terminou a
etapa perto do prazo. Os testes novos do diff não foram lidos um a um. Também não há registro de que os roteiros
`security-audit`, `web-design-guidelines` e `review-animations` tenham sido concluídos.

## Achados corrigidos

| Sev. | Onde | Problema | Correção |
|------|------|----------|----------|
| 🔴 | `packages/kanban-contract/src/sessionLog.ts:118`, `apps/runner/src/secret-mask.ts:27` | A expressão que mascara atribuições (`token=...`) já existia, mas passou a receber a saída do comando. Num texto de 7.800 caracteres com `token-` repetido, levou 7,8 s e travaria o processo do runner e o da API. | O prefixo livre saiu da expressão. O mesmo texto leva 10 ms, e um de 65 mil caracteres, 557 ms. O nome antes da palavra-chave continua no texto, e só o valor é mascarado. |
| 🟡 | `apps/runner/src/stage-gate.ts:14` | O runner guardava 262.144 caracteres da saída para usar os 8.000 finais, e todo o texto passava pela máscara. | Teto de 65.536. |
| 🟡 | `apps/runner/src/stage-gate.ts:116` | Um comando que saía com código 0 e deixava um processo com a saída aberta podia ser dado como tempo esgotado. | O relógio para quando o comando termina. Teste novo em `stageGate.test.ts`. |
| 🟢 | `apps/runner/src/report.ts:132` | O comentário de `redactHome` ficou em cima de outra constante. | Voltou para a função. |
| 🟢 | `BoardStagesTable.tsx:59` | O tradutor do navegador podia alterar o comando mostrado. | `translate="no"`. |

`docs/board/CONTRACT.md` agora diz também que o comando roda fora do `permissions` da sessão e do hook de branch
protegida.

## O que foi conferido no código

- A medição só entra pelo heartbeat, com o token do runner. O token da execução, que o agente tem, não a grava.
- A API recusa com `AGENT_VERIFICATION_PENDING` um `success` sem medição, mesmo que o hook não rode.
- O comando é copiado da configuração do board quando a execução é criada. A branch do card não troca a linha.
- A saída passa pela máscara antes do corte no runner, e de novo na API.
- Parar a etapa encerra o comando. O grupo de processos fica registrado para o segundo Ctrl+C e para a limpeza de
  execuções abandonadas.
- Sem `verify`, `verifyGate` fica nulo e o fechamento segue o caminho anterior. Runner antigo, sandbox e nuvem
  aparecem como "Não medido".

## Limites aceitos

- O comando mede o worktree, não o commit enviado.
- O agente pode alterar os scripts que o comando chama. Sem sandbox, ele também alcança as credenciais do runner em
  disco.

Os dois estão descritos em `docs/board/CONTRACT.md`.

## Lacuna de teste

A gravação da medição no Firestore não tem teste contra o emulador. Os `*.emulator.test.ts` receberam ajuste de tipo e
não rodaram nesta etapa nem no desenvolvimento.

## Verificar no `/test`

1. Etapa que falha, corrige e passa, com runner e `claude -p` reais: `verify: test -f gate-fix.txt`.
2. Etapa que sempre falha (`verify: "false"`): `needs_rework` com `onRework`, `failed` sem.
3. Hook que sai com código 1: apague `gate.json` da pasta da execução durante a sessão e veja se a chamada é negada.
   Se passar, a API tem de responder `AGENT_VERIFICATION_PENDING`.
4. `complete_stage` chamado por um subagent da sessão.
5. Parar pelo board durante um `sleep 300`: nenhum processo pode sobrar em 40 s. Repetir com o segundo Ctrl+C.
6. Verificação de 200 s sem o board marcar `runner_lost`.
7. Contador de permissões negadas em zero depois de uma recusa do gate.
8. Relatório nos cinco estados (passou, passou após falha, falhou, tempo esgotado, não medido), em claro, escuro e
   390 px.
9. Tabela de etapas com um comando de 500 caracteres sem espaço, em 390 px, e o aviso "verificação" depois de
   recarregar a configuração.
10. Duração de `pnpm turbo run lint typecheck test` contra o limite de 10 minutos, com uma vaga e com duas.
11. `pnpm --filter api test:emulator`.

## Gates

- `pnpm check`: 1737 arquivos, sem correção pendente.
- `pnpm turbo run typecheck`: 13 de 13.
- `pnpm --filter api test apiErrorCodes`: 2 de 2.
- `pnpm turbo run lint typecheck test`, sem cache útil para os testes: api 2782, runner 494, kanban-contract 979, todos
  verdes; app 2178 passed (2178). A rodada passou de 3 minutos.

Não rodaram: `test:emulator`, aplicação, browser e E2E.

## Commits

- `e022a494` perf(kanban-contract): keep secret masking fast on long keyword runs
- `e3b9ea2d` perf(runner): keep secret masking fast on long keyword runs
- `e5ed3aef` fix(runner): stop the verification timeout once the command exits
- `dd10af73` style(runner): put the redactHome comment back on its function
- `27457160` fix(app): keep the verify command out of browser translation
- `cab6f3e8` docs(board): state that the verify command runs outside session permissions

Enviados para `origin/feat/stage-verify-command` junto com este arquivo.
