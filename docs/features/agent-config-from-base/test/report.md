# Relatório de QA: agent-config-from-base

Branch `feat/agent-config-from-base`, 2026-12-24, rodada 2.

## Resultado

Aprovado. O defeito da rodada 1 não se repete: em 390x667 a confirmação do merge mede 635 px, rola, e "Cancelar" e
"Fazer merge" ficam alcançáveis. Os dois contornos do runner que o review fechou foram medidos com git e com o `claude`
real.

Ficam dois achados de foco por teclado, que não bloqueiam (médio e baixo), e um item do review que não se sustentou: o
contorno de foco dos links sensíveis aparece cortado.

## Rodada 1, em resumo

Reprovada por um defeito de tela: a confirmação do merge media 804 px em 390x667, não rolava, e os botões ficavam abaixo
da janela. O runner passou com o Claude Code 2.1.356 nos cenários R1 a R6 do plano (permissões, hooks e MCP da base,
commit sem a reposição, continuação, merge da base, `.gitattributes` em UTF-16), e a tela passou em T1 a T6 fora do caso
da altura. As suítes somavam 2193 testes no app, 2762 na API, 221 no emulador, 490 no runner e 25 no e2e.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (JDK 21, sem `--force`) | 14 tasks, 0 do cache, saída 0 |
| `app` | 2197 passam (244 arquivos) |
| `api` | 2762 passam (207), com a cobertura do `apiErrors`; emulador 221 passam (23) |
| `runner` | 493 passam (32) |
| `@repo/kanban-contract` | 982 passam |
| `@repo/internationalization` | 33 passam |
| demais | auth 211, design-system 176, security 65, shared 51, analytics 41, e2e (unitários) 40, next-config 34, sdk 16 |
| `typecheck` de runner, app, api, kanban-contract, sdk e internationalization | sem erro |
| `pnpm check` | 1738 arquivos, sem erro |
| `pnpm stack:run pnpm e2e` | 25 passam, saída 0 |

Testes acrescentados, todos na faixa barata:

- `apps/runner/__tests__/agentConfig.test.ts`: `.gitattributes` sem commit na raiz e em `.claude/` com o hook em CRLF, e
  `.claude` como repositório próprio quando a base não tem a pasta. Os três falham contra o `agent-config.ts` de antes da
  correção (`a5bbad77`).
- `apps/app/__tests__/cardSensitiveChanges.test.tsx`: dado no cache com a PR mergeada não desenha a faixa. Falha contra o
  componente de antes da correção.
- `apps/app/__tests__/cardPullRequest.test.tsx`: a confirmação do merge tem altura máxima e rolagem, nos cinco estados.

Não criei teste de emulador. A entrega não muda consulta, índice, regra nem repositório.

## "Verificar no `/test`" do review, rodada 2

| # | Item | Veredito |
|---|------|----------|
| 1 | Diálogo em 390x667, 18 arquivos e 6 pendências | Confirmado em claro e escuro: 635 px, abre no topo com o foco em "Cancelar". Os botões aparecem depois de rolar (roda) e por Tab. Em 390x844 mede 812 px; com 2 arquivos, 342 px sem rolagem. Toque não foi emulado |
| 2 | Pendência com `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Confirmado: `scrollWidth` e `clientWidth` de 318 px, o nome quebra em duas linhas |
| 3 | Merge sem recarregar, depois abrir "Mudanças" | Confirmado: a faixa saiu quando o card passou a mergeado, a lista abriu com os 3 arquivos, a faixa não voltou e não houve nova requisição |
| 4 | Faixa no começo e no fim da execução e na abertura da PR | Confirmado num card sem PR: um observador no DOM não viu a faixa sair ao rodar a etapa nem quando o card adotou a PR, com 5 leituras de 200 a 420 ms |
| 5 | Altura dos links e contorno de foco | Altura confirmada (24 px ou mais). Contorno inteiro derrubado: ver o achado baixo abaixo |
| 6 | Runner, `.gitattributes` sem commit na continuação | Confirmado com o `claude` real: a primeira sessão parou no limite, a continuação citou `.claude/hooks/check.sh` no log, o arquivo voltou sem CR e o hook da base rodou |
| 7 | Runner, `environment.install` com `git init .claude` | Confirmado pelo `runJob`, com o `claude` configurado: a etapa fecha como falha com o motivo da pasta trocada, 0 turnos e sem id de sessão |
| 8 | Suítes do runner e do app inteiras | Confirmado: 493 e 2197 |

Nos itens 6 e 7, "`claude` real" é o Claude Code 2.1.356 com o modelo haiku, em repositório bare descartável. O custo
informado pelas sessões foi de poucos centavos de dólar. O script de medição era um teste temporário, apagado depois.

## Critérios de aceite

A lista com o status de cada item está em [`criterios-aceite.md`](criterios-aceite.md): 20 aprovados, 0 reprovados, 1 não
verificado (rolagem por toque).

Um ponto de redação precisa ficar explícito. O plano pede que a lista longa role dentro do bloco "com os botões do diálogo
à vista". Isso vale quando só há a lista sensível (18 arquivos em 390x667: diálogo de 510 px, botões visíveis). Com as 6
pendências de infraestrutura juntas, os botões só aparecem depois de rolar o diálogo. O review registrou essa escolha
("os botões rolam com o conteúdo, sem rodapé fixo"), que é a correção sugerida na rodada 1.

## Evidências na tela

- Faixa em 1280x800 e 390x844, claro e escuro: 18 links, o menor com 24 px, lista de 240 px que rola (520 px de
  conteúdo no desktop, 552 no celular), sem rolagem horizontal (`scrollWidth` 390 em janela de 390). O caminho de mais de
  130 caracteres quebra dentro do bloco.
- Confirmação do merge em 1280x800, claro e escuro: 768 px, rola 56 px.
- Lista cortada (`feat/qa-changes-many`): o card e a confirmação dizem "Não deu para conferir todos os arquivos da
  branch".
- Erro de leitura (`feat/qa-changes-error`): nada no card; a confirmação diz "Não deu para conferir se a branch muda a
  configuração do agente ou do CI. Veja os arquivos no GitHub antes de confirmar.", com "Fazer merge" presente.
- Card em Tarefas com a branch sensível: sem faixa e sem requisição.
- Leitor (papel trocado no emulador): faixa visível, sem "Fazer merge" e sem "Rodar de novo". A primeira leitura depois da
  troca ainda mostrou os botões; as duas seguintes, após recarregar, não. Não determinei a causa da primeira, e esta
  entrega não mexe em papel.
- O contraste não foi medido de novo: as cores são as mesmas da rodada 1 (título e links 16,7:1 no claro e 16,1:1 no
  escuro; nota em cinza 5,6:1 e 7,1:1).

## Qualidade visual (Impeccable)

Segui as dimensões do `reference/audit.md` medindo no navegador. Não rodei o `detect` nem o `sloplint`.

| Dimensão | Nota |
|----------|------|
| Acessibilidade | 2 |
| Performance | 3 |
| Tema | 4 |
| Responsivo | 3 |
| Anti-padrões | 3 |

- Médio: com o diálogo rolado até os botões, o Tab depois de "Fazer merge" volta ao primeiro link e o diálogo não rola
  junto. O link focado fica fora da área visível (topo em -8 px, ou -334 px com a lista rolada); o Tab seguinte já mostra
  o foco. Só acontece na volta do ciclo e em tela baixa. A causa provável é o laço de foco do Radix, que foca sem rolar,
  então outros diálogos com rolagem teriam o mesmo comportamento. `boards/(components)/CardPullRequest.tsx:572`.
- Baixo: o contorno de foco dos links sensíveis é cortado pela lista. O contorno ocupa 4 px (2 de afastamento e 2 de
  largura) e a lista reserva 2 px (`p-0.5`). Somem os lados, o topo do primeiro item e a base do último. O foco continua
  visível pela linha de cima ou de baixo. `boards/(components)/SensitiveChangesNotice.tsx:41`; `p-1 -mx-1` resolveria.
- Baixo: no diálogo, as duas listas rolam dentro de um diálogo que também rola, e no macOS não há barra visível que avise
  que os botões estão mais abaixo.
- Baixo: a lista sensível é alinhada à esquerda e o resto do diálogo é centralizado.

## Ambiente

`pnpm stack:up` usou as portas 53225 a 53232 (app 53225, API 53226, Auth 53227, Firestore 53228, Storage 53230), e o
`pnpm stack:down` confirmou as oito liberadas. O e2e rodou depois, em pilha própria que o comando derruba sozinho. A
conta `qa-agent-config@example.com` existiu só no emulador. Nenhuma conta em projeto real.

Para montar os cenários, gravei direto no Firestore do emulador a branch, a coluna, o erro de abertura de PR, o papel do
membro, arquivos extras no cache de mudanças e um relatório com pendências. Tudo sumiu com o emulador.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| `.gitattributes` sem commit em `agentConfig.test.ts` | Fechada |
| `.claude` como repositório aninhado em `agentConfig.test.ts` | Fechada |
| `CardSensitiveChanges` com cache e PR mergeada | Fechada |
| Classe de altura máxima no diálogo de merge | Fechada |
| Comparação por sha com PR no GitHub falso sem teste | Aberta; percorrida na tela |
| git anterior a 2.41 com `.gitattributes` | Aberta, não testada |
| `allowed-tools` de comandos e skills | Fora de escopo, medida na rodada 1 |
| Fetch que falha numa continuação apaga o que ficou sem commit (achado 16 do review) | Aberta, não medida |
| Resultado da releitura não é anunciado por leitor de tela (achado 17 do review) | Aberta, não medida |
| Rolagem por toque | Aberta, o ambiente não emula toque |

Fora do escopo: a API no `next dev` avisa "Ecmascript file had an error" para
`apps/api/(shared)/lib/web-push/web-push-config.ts`, que importa `node:crypto` e entra pela instrumentação Edge. Na
página do card, o overlay do Next também acusou erro de hidratação duas vezes; cinco cargas seguintes não repetiram. O
diff não toca os componentes citados no aviso, e não reproduzi em `main`.
