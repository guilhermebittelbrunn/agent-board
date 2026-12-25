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

# Segunda passada: retrabalho do anel de foco

Resultado: aprovada para o `/test`, sem achado bloqueante e sem correção de código nesta passada.

Diff do retrabalho: `cef74913..HEAD`. O código mudou em uma linha, no commit `7c927d71`. O diff completo contra
`origin/main` foi relido no código de produção do runner, da API, do contrato e do app. Dos testes, só os títulos foram
conferidos, sem ler as asserções.

Branch: `feat/stage-verify-command`, definida pelo board e reutilizada. O nome passa no regex de `git-commits.md`.

## O retrabalho resolve o defeito

- Causa confirmada em `packages/design-system/components/ui/collapsible.tsx:30`: o `CollapsibleContent` tem
  `overflow-hidden`, sem padding, e a `section` ocupa a largura toda. O anel por fora caía na área recortada.
- `focus-visible:ring-inset` (`StageVerification.tsx:123`) desenha o mesmo anel de 2 px por dentro da borda. Com a
  saída rolada, o anel fica parado na caixa, e o texto pode passar por cima dele.
- O botão "Final da saída" é o único outro elemento focável do bloco. Ele fica fora do `CollapsibleContent`, e nenhum
  recorte aparece entre ele e `CardTimeline.tsx`. O anel dele segue por fora.

O resultado na tela só o `/test` confirma.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `.kanban/board.yml:36-38` e `47-49` | O gate deste repositório pode falhar por carga da máquina. O `/test` viu `sdk`, `design-system` e `runner` saírem com "Timeout starting forks runner", com os testes passando, numa rodada de 473 s. Dentro do gate isso conta como falha, e duas seguidas fecham a etapa sem sucesso. | Mantido, ver "Decisões". Vira sugestão de tarefa. |
| 🟢 | `apps/runner/src/run-job.ts:577`, `leftovers.ts:157-166` | `verify.pid` fica na pasta da execução depois que o comando termina. Se o runner morrer mais tarde e o sistema tiver dado o mesmo número a outro processo líder de grupo, a varredura mata esse processo. `agent.pid` já tem o mesmo risco. | Não corrigido. Vira sugestão de tarefa, para os dois arquivos. |

## Raio de impacto

O retrabalho só afeta a caixa de saída do relatório. O `CollapsibleContent` não mudou, então os outros consumidores
dele ficam como estavam.

## Segurança (`security-audit`, modo guidance, só leitura)

- Só o heartbeat grava a medição. Ele exige o token do runner e recusa uma execução de outro runner. O agente recebe
  apenas o token da execução.
- A API decide pelo `verifyGate` gravado no claim. Sem medição, `success` volta com `AGENT_VERIFICATION_PENDING`,
  mesmo que o hook não rode.
- O servidor do gate escuta em `127.0.0.1` e exige um token por execução, guardado em arquivo com modo `0600`. Token
  errado, runner fora do ar ou resposta inválida fazem o hook sair com 1, e a sessão nega a chamada.
- O comando vem da configuração do board. O runner valida o tamanho e o prazo antes de usar.
- A saída volta ao agente entre marcas e com o aviso de que é dado.

Nenhum achado novo. Continuam valendo os limites aceitos na primeira passada.

## Interface (`web-design-guidelines`, só leitura)

Sem achado em `StageVerification.tsx`: ícone com `aria-hidden`, região com nome, comando e saída com
`translate="no"`, foco visível, transição desligada com movimento reduzido e texto longo com quebra. O
`review-animations` não se aplica ao retrabalho, que não mexe em animação.

## Correções da primeira passada

As cinco continuam no código: máscara sem o prefixo livre nos dois pacotes, buffer de 65.536, relógio parado no fim do
comando, comentário do `redactHome` e `translate="no"` na tabela de etapas.

## Decisões

- `timeoutMinutes` fica em 10 (`least_impact`). A rodada mais lenta medida levou 473 s, e o plano manda aumentar só se
  o gate passar de 10 minutos. Alternativa descartada: subir para 20 agora, sem medida com duas vagas.
- `verify.pid` não foi alterado (`repo_pattern`). O runner já trata `agent.pid` assim, e a correção cobre os dois.

## Lacunas de teste

- Gravação de `verifyGate` e `verification` no Firestore sem teste de emulador: continua aberta. As execuções reais do
  `/test` provaram a gravação, mas nada impede uma regressão.
- Anel de foco: fora do alcance do Vitest, porque o jsdom não calcula layout. Fica para a passada de browser.

## Verificar no `/test` (segunda passada)

1. Anel de foco da caixa "Final da saída". Abra um card com verificação falha, expanda a caixa e chegue a ela com Tab.
   O anel de 2 px tem de aparecer nos quatro lados, em tema claro e em tema escuro. Repita em 390 px.
2. A mesma caixa com saída longa: role até o meio e até o fim, com o foco nela. O anel continua visível e parado, e as
   setas do teclado rolam o texto.
3. Botão "Final da saída": chegue a ele com Tab e confira o anel inteiro, com atenção ao lado esquerdo, onde o botão
   tem margem negativa. Claro e escuro.
4. Clique na caixa com o mouse: registre se o anel aparece. O esperado é não aparecer.

Do relatório anterior, não precisam repetir: itens 1 a 7 (runner e `claude -p` reais), 8 (cinco estados nas telas,
exceto o foco), 9 (comando de 500 caracteres e aviso de recarga) e 11 (`test:emulator`, 221 de 221). O retrabalho não
toca em nada disso.

O item 10 continua parcial: falta medir os gates com duas vagas ao mesmo tempo. Não bloqueia. O `pnpm e2e` e o contraste
das telas também seguem sem medição.

## Gates da segunda passada

- `pnpm check`: 1737 arquivos, sem correção pendente.
- `pnpm turbo run lint typecheck`: 14 de 14 tarefas, sem cache, em 1 min.
- `pnpm --filter api test apiErrorCodes`: 2 de 2.

## Commits da segunda passada

A revisão não mudou código. O retrabalho já estava em `7c927d71` fix(app): draw the verification output focus ring
inside the box.

Este arquivo e o `STATE.md` vão num commit próprio, `docs(features): stage-verify-command second review`, enviado para
`origin/feat/stage-verify-command`.
