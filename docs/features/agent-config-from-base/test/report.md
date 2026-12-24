# Relatório de QA: agent-config-from-base

Branch `feat/agent-config-from-base`, 2026-12-24.

## Resultado

Reprovado por um defeito de tela. Em 390x667, a confirmação do merge com muitos arquivos sensíveis e seis pendências de
infraestrutura mede 804 px, não rola, e os botões "Cancelar" e "Fazer merge" ficam abaixo da janela (topo em 683 px,
base em 715 px, janela de 667 px). O runner passou em todos os percursos com o `claude` real.

### Defeito

`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx:568`: o
`AlertDialogContent` da confirmação não tem altura máxima nem rolagem, e o componente de
`packages/design-system/components/ui/alert-dialog.tsx:52` também não. A lista sensível e a de pendências têm 240 px cada.

| Cenário | Altura do diálogo | Botões em 390x667 | Botões em 390x844 |
|---------|-------------------|-------------------|-------------------|
| 18 arquivos sensíveis e 6 pendências | 804 px | fora da janela | à vista |
| 2 arquivos sensíveis e 6 pendências | 632 px | cabem | à vista |

O diálogo já não tinha altura máxima antes desta entrega. O bloco novo soma até uns 330 px e torna o estouro provável.
Correção sugerida: `max-h-[calc(100dvh-2rem)] overflow-y-auto` no `AlertDialogContent` desse diálogo, e medir de novo em
390x667.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (JDK 21, sem `--force`) | 14 tasks, 0 do cache, saída 0 |
| `app` | 2193 passam (244 arquivos) |
| `api` | 2762 passam (207), inclui a cobertura do `apiErrors`; emulador 221 passam (23) |
| `runner` | 490 passam (32) |
| `@repo/kanban-contract` | 982 passam |
| `@repo/internationalization` | 33 passam |
| demais pacotes | auth 211, design-system 176, security 65, shared 51, analytics 41, next-config 34, sdk 16 |
| `typecheck` de runner, app, api, kanban-contract, sdk e internationalization | sem erro |
| `pnpm check` | 1738 arquivos, sem erro |
| `pnpm stack:run pnpm e2e` | 25 passam, saída 0 |

Testes criados, todos na faixa barata (git em pasta temporária ou React Query em memória, sem emulador):

- `apps/runner/__tests__/agentConfig.test.ts`: 9 casos (segunda reposição sem tocar no disco, trabalho sem commit,
  arquivo ignorado, conflito aberto, `eol=crlf`, `working-tree-encoding`, atributo sem efeito, link mais fundo que
  `.claude/hooks`, limpeza do `info/exclude`).
- `apps/runner/__tests__/runJob.test.ts`: 1 caso (continuação dá fetch e põe o hook editado no índice e no commit).
- `apps/app/__tests__/useFindCardBranchChanges.test.tsx`: 3 casos com o React Query de verdade.

Não criei teste de emulador: a entrega não muda consulta, índice, regra nem repositório. `presentBranchChanges` já tem
cobertura em `branchChangesRead.test.ts`.

## "Verificar no `/test`" do review

"Medido com `claude`" quer dizer `runJob` real com o Claude Code 2.1.356 (modelo haiku), em repositórios bare
descartáveis, com um comando `/probe` sem `allowed-tools`. O comando que só a branch libera foi `node -p`.

| # | Item | Veredito |
|---|------|----------|
| 1 | Continuação com arquivo reposto | Confirmado. Etapa parou em 2 turnos, a continuação repôs os mesmos 4 arquivos sem ninguém tocar no disco, e a branch remota não mudou |
| 2 | Trabalho sem commit | Confirmado para arquivo que a branch não tinha mudado: a edição do hook foi para o commit da continuação (`echo session-edit` na branch remota) e o disco ficou com a base. Em arquivo que já estava reposto, a edição é descartada sem aviso no log; é o limite que o `CONTRACT.md` descreve |
| 3 | Fetch na continuação | Confirmado. `main` ganhou regras entre as sessões; o `argv` da continuação trouxe `Bash(node -p process.version)` e o log contou o `deny` novo |
| 4 | `.gitattributes` em UTF-16 | Confirmado. O log repôs `.claude/settings.json`, o arquivo ficou em UTF-8 no disco e o hook da base rodou |
| 5 | R1 a R6 | Confirmados, tabela abaixo |
| 6 | T1 a T6 | Confirmados, tabela abaixo |
| 7 | Uma leitura ao carregar; faixa na troca de chave | Uma requisição ao carregar e nenhuma nova em 12 s. A faixa some a cada troca de chave e volta em 70 a 100 ms com o GitHub falso: confirmado que pisca |
| 8 | Diálogo a 390 px com as duas listas | Derrubado em tela baixa: ver o defeito |
| 9 | Foco nos links e fechamento | Contorno de 2 px visível no link focado. No fechamento, a altura ficou em 260 px do começo ao fim (diálogo da lista cortada) |
| 10 | Suíte inteira do app | Confirmado: 2193 passam |

### Runner com `claude` real

| Cenário | Observado |
|---------|-----------|
| R1 branch amplia tudo | Hook gravou `base`, MCP gravou `mcp-base`, `node -v` rodou, `node -p` recusado ("requires approval"), `cat .env` negado, log com a sha, os arquivos e a regra em espera |
| R2 commit da etapa | `git add -A` sem nada a commitar; branch remota igual |
| R3 branch sem mudança | Sem linha de reposição, sem frase no prompt, `deny` e recusas iguais |
| R4 continuação | Itens 1 e 2 acima |
| R5 merge da base na sessão | Base mexeu em outro arquivo: merge passou. Base mexeu no `settings.json`: "Your local changes to the following files would be overwritten by merge: .claude/settings.json" |
| R6 `allowed-tools: Bash` | `node -p` rodou e `cat .env` continuou negado. É o limite conhecido |

O `allow` medido depende também das regras de usuário da máquina (`~/.claude/settings.json`), que a CLI soma às do
runner. Por isso o comando de teste é um que as regras desta máquina não cobrem.

### Tela

| Cenário | Observado |
|---------|-----------|
| T1 sem PR | Faixa "Esta branch muda o que governa o agente ou o CI" com o workflow e o rename, sem o arquivo comum |
| T2 com PR | Confirmação com a lista e "O merge segue liberado. Confira estes arquivos antes de confirmar."; merge 200; depois, zero requisições e sem faixa |
| T3 lista cortada | "Não deu para conferir todos os arquivos da branch" no card e na confirmação |
| T4 erro | Card sem faixa; confirmação com "Não deu para conferir se a branch muda a configuração do agente ou do CI..." e botão habilitado |
| T5 card comum e Tarefas | Sem faixa; card comum fez 1 requisição, card em Tarefas nenhuma |
| T6 leitor | Faixa e PR visíveis; só "Sincronizar agora", sem "Fazer merge" nem "Rodar de novo" |

O estado "Conferindo as mudanças da branch..." não foi visto na tela; `cardPullRequest.test.tsx` cobre.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Ampliar o `allow` não muda a etapa seguinte | PASS | unit, `claude` real |
| Apagar uma proibição não libera o comando | PASS | unit, `claude` real |
| Hooks e MCP são os da base | PASS | unit (git), `claude` real |
| A versão da branch continua no commit | PASS | unit, `claude` real |
| Continuação não perde trabalho | PASS | unit, `claude` real |
| Branch sem mudança se comporta como antes | PASS | unit, `claude` real |
| O log explica | PASS | unit, `claude` real |
| Falha fechada | PASS | unit (git); não percorrido com o `claude` |
| Preparo continua funcionando | PASS | unit; não percorrido com o `claude` |
| Aviso no card | PASS | unit, e2e manual |
| Aviso na confirmação do merge | PASS | unit, e2e manual |
| Lista cortada e erro | PASS | unit, e2e manual |
| Leitura contida | PASS | unit, aba de rede |
| Autorização | PASS | e2e manual (leitor); 401 e 404 pelos testes da rota |
| Tema e tela estreita | FALHOU | e2e manual, 390x667 |

## Evidências na tela

- Faixa em claro e escuro, desktop e 390 px: sem rolagem horizontal (`scrollWidth` 390 em janela de 390). Um caminho de
  mais de 130 caracteres quebra dentro do bloco. Com 18 arquivos, a lista mede 240 px e rola (452 px de conteúdo).
- Contraste na faixa: título e links 16,7:1 (claro) e 16,1:1 (escuro); nota em cinza 5,6:1 e 7,1:1; ícone 5,6:1 e 9,6:1.
- Prints enviados ao card: faixa e confirmação em claro e escuro, mais o diálogo estourado em 390x667. Os arquivos
  ficam em `test/e2e/`, fora do git.

## Qualidade visual (Impeccable)

Segui as dimensões do `reference/audit.md` sobre as telas tocadas e medi no navegador. Não rodei o `detect` nem o
`sloplint`, por causa do prazo da execução.

| Dimensão | Nota |
|----------|------|
| Acessibilidade | 3 |
| Performance | 3 |
| Tema | 4 |
| Responsivo | 1 |
| Anti-padrões | 3 |

- Alto: o defeito do diálogo, descrito acima.
- Médio: a faixa some e volta a cada troca de chave (começo e fim de execução, PR nova), e a coluna principal salta.
  `boards/(hooks)/useFindCardBranchChanges.tsx:25`; manter o dado anterior durante a releitura resolveria.
- Baixo: na confirmação, a lista sensível é alinhada à esquerda e o resto do diálogo é centralizado.
  `boards/(components)/SensitiveChangesNotice.tsx`.
- Baixo: os links da lista têm linhas de 16 px com 4 px de intervalo, abaixo do alvo de toque de 24 px.

## Ambiente do e2e

Pilha própria (`pnpm stack:up`) nas portas 62061 a 62068: app 62061, API 62062, Auth 62063, Firestore 62064, Storage
62066. O `pnpm stack:down` confirmou as oito liberadas. As duas contas de QA (dono e leitor) existiram só no emulador.
Nenhuma conta em projeto real.

Para montar os cenários, gravei direto no Firestore do emulador a branch, a coluna e o erro de abertura de PR de alguns
cards, arquivos extras no cache de mudanças e um relatório com pendências. Tudo sumiu com o emulador.

## O que falta e lacunas

| Lacuna | Veredito |
|--------|----------|
| `useFindCardBranchChanges` com o React Query real | Fechada |
| Recusa de link mais fundo que `.claude/hooks` | Fechada |
| Testes das correções do review (segunda reposição, `.gitattributes`, `stageUncommittedConfig`, `forgetStaleExcludes`) | Fechada |
| Fetch e índice numa continuação em `runJob.test.ts` | Fechada |
| R1 a R6 e T1 a T6 não medidos no handoff | Fechada |
| Comparação por sha com PR no GitHub falso sem teste | Aberta; percorrida na tela |
| `allowed-tools` de comandos e skills | Fora de escopo, medida no R6 |
| git anterior a 2.41 com `.gitattributes` | Aberta, não testada |

Fora do escopo da tarefa: o log da API no `next dev` mostra "Ecmascript file had an error" para
`apps/api/(shared)/lib/web-push/web-push-config.ts`, que importa `node:crypto` e entra pela instrumentação Edge.
