# Relatório de teste: expiração dos prints (`run-data-retention`)

Branch `feat/run-data-retention` (não protegida). Rodada de 2026-12-16, dentro de um ciclo. Critérios em
[`criterios-aceite.md`](criterios-aceite.md): 15 de 17 verificados, 2 marcados 🔒, nenhum falhou.

## Cobertura

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 212 arquivos, 1866 testes passam |
| `pnpm --filter api test` | 180 arquivos, 2466 testes passam (2465 + 1 caso novo) |
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 798 testes passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passam |
| `pnpm --filter api test apiErrorCodes` | 2 testes passam; a feature não adiciona `error.code` |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1553 arquivos, nenhum ajuste (repetido depois do teste novo) |
| `pnpm stack:run pnpm --filter api test:emulator` | 19 arquivos, 209 testes passam, incluindo `artifactRetention.emulator.test.ts` (4) |
| `pnpm test` (raiz) | 12 de 14 tarefas ok, depois falhou em `api#test:emulator`; ver abaixo |

**`pnpm test` na raiz.** A tarefa `api#test:emulator` recusou rodar: já havia um emulador do Firestore de outro
processo em `127.0.0.1:8080` (PID que não é meu) sem o de Storage, e o script exige os dois de pé ou os dois
parados. É ambiente, não código. A recusa também interrompeu a tarefa `app:test` do turbo, que passou isolada
(tabela acima). Não encerrei o processo alheio. O mesmo teste de emulador rodou na pilha própria
(`stack:run`) com JDK 21 (`/Library/Java/JavaVirtualMachines/zulu-21.jdk`; o `java` padrão da máquina é 17),
e passou. Sem `--force` em nenhum comando.

**Teste criado:** `apps/api/__tests__/artifactRetention.test.ts`, caso
`processes no card in later lanes and boards once the limit is reached in the first lane`. Fecha a lacuna do
teto de 50 cobrir só uma raia.

## Decisões de custo de teste

- Rota `cron/artifact-retention`, `artifact-retention.ts`, mapper de evento, assinatura de URL, galeria e item
  da linha do tempo: já cobertos pela faixa barata (rota com mock, unitário com mock dos repositórios,
  componente). Nada novo além do caso do teto.
- Faixa cara: o `artifactRetention.emulator.test.ts` já existente. Prova o que mock não prova: a consulta real
  com `movedAt <=` e `orderBy desc`, o caminho pontuado `artifact.expiredAt` voltando como ISO, a transação de
  `clearCover` com `eventId` trocado e a exclusão no bucket emulado. Não criei outro.

## Verificar no `/test` (do review.md)

1. **Teste de emulador nunca rodou:** **confirmado.** Rodou e passou (4 testes de retenção, 209 no total).
2. **Roteiro da seção 9 com `curl`:** **confirmado**, com um ajuste. Card concluído e card descartado com prints e
   `movedAt` antigo: `{"boards":1,"cards":2,"images":4,"failed":0}`. Segunda chamada: zeros, 200. Card em
   `stage` com print antigo: capa e eventos intactos e os dois objetos continuam no bucket. Prazo `0`: coberto só
   em unitário, não medido ao vivo (a pilha usa o padrão de 90 dias). Usei `movedAt` em junho em vez de recuar
   um dia, porque o padrão é 90 dias.
3. **Autenticação na rota servida:** **confirmado.** Sem header 401 `CRON_UNAUTHORIZED`; `Bearer` errado de mesmo
   tamanho, 401; segredo certo, 200. Sem `CRON_SECRET` (a pilha padrão sobe com o segredo vazio), 503
   `CRON_NOT_CONFIGURED`.
4. **"Print expirado" na tela, claro/escuro/390 px:** **confirmado** para o detalhe do card (miniatura e chip,
   detalhes abaixo). **Lista sem capa:** o Firestore mostra `coverImage: null` nos dois cards varridos, mas a
   Lista não tem o que comparar visualmente (🔒, ver CSP). O polling do `bumpBoardInTransaction` não foi medido.
5. **Leitor de tela na miniatura expirada:** **confirmado o achado.** O botão desabilitado tem nome acessível
   "Ampliar Lista", sem "Print expirado" (árvore de acessibilidade do `agent-browser`).
6. **Cron da Vercel e bucket real:** **🔒 não verificável** aqui.

## Evidências e2e

Pilha própria (`pnpm stack:up`): app 59657, API 59658, Auth 59659, Firestore 59660 (websocket 59661), Storage
59662, hub 59663, logging 59664. Conta de QA no emulador: `qa-run-data-retention@example.com`, via popup do
GitHub do Auth Emulator; some junto com o emulador. Nenhuma senha foi usada ou gravada.

Como a pilha sobe a API com `CRON_SECRET` vazio (o env é refeito do `.env.example`), derrubei só o processo da
API da pilha e subi outro `next dev` na mesma porta, com o ambiente da pilha mais um segredo aleatório gerado na
hora (nunca gravado). Esse processo foi encerrado antes do `stack:down`.

Semeadura: board `sample-app` importado pela UI (GitHub falso do emulador), backlog sincronizado, e por script
temporário fora do repo: dois eventos de print e objetos PNG por card em `search-cards` (`done`), `dark-theme`
(`discarded`) e `keyboard-shortcuts` (`stage`), todos com `movedAt` em 2026-06-01.

- Antes da varredura, `search-cards` mostrava os links "Ampliar Lista" e "Ampliar Detalhe".
- Depois, com o curl: Firestore `search-cards`/`dark-theme` com capa `null` e os quatro eventos `expiredAt`
  preenchido; `keyboard-shortcuts` com capa e eventos vivos; bucket só com os dois objetos dele.
- Detalhe do card concluído, aba Artefatos: dois quadros com "Print expirado", botões desabilitados
  (`02-artefatos-concluido-escuro.png`). Linha do tempo: chips "Lista Print expirado" e "Detalhe Print expirado",
  sem link (`01-detalhe-concluido-escuro.png`).
- Card descartado, tema claro: mesmo estado (`06-artefatos-descartado-claro.png`).
- 390 px, escuro e claro: dois quadros lado a lado, chips legíveis, `scrollWidth` igual à largura da janela, sem
  rolagem horizontal (`04-...-escuro-mobile.png`, `05-...-claro-mobile.png`).
- Contraste medido por canvas: chip 12 px, 6,46:1 (escuro) e 5,36:1 (claro); quadro 14 px, 7,08:1 e 6,00:1.
- Card em `stage`: a galeria mostra "O link do print expirou. Recarregue a página." nas duas miniaturas
  (`03-artefatos-no-fluxo-escuro.png`). Causa: o CSP do app libera imagem só de `http://127.0.0.1:9199`, e o
  Storage da pilha está em 59662. A imagem em si é um PNG válido (`curl` devolve 200, 640x360), o navegador é que
  bloqueia. Não é regressão (o estado "link vencido" já existia e não mudou), e serve de prova de que os dois
  estados são distintos. Consequência: **não vi uma miniatura de print vivo, nem a capa na Lista**.

Seis capturas em `docs/features/run-data-retention/test/e2e/` (descartadas pelo `.gitignore`); quatro enviadas ao
board com `agent-board-upload` (concluído escuro, descartado claro, mobile escuro, mobile claro).

## Qualidade visual (Impeccable)

Passada leve de `critique` e `audit` sobre o detalhe do card, sem rodar o `detect`. A mudança é um texto no
placeholder e no chip que já existiam.

| Dimensão | Nota (0-4) | Observação |
|---|---|---|
| Acessibilidade | 3 | contraste acima de 4,5:1; nome acessível da miniatura expirada não carrega o estado |
| Tema claro/escuro | 4 | os dois legíveis, tokens do design system |
| Responsivo | 4 | 390 px sem overflow |
| Estados | 3 | expirado e link vencido distintos; falta o estado de capa ausente só medido no dado |
| Anti-padrões | 4 | nenhum |

Achados médios/baixos (não bloqueiam):

- Médio, detalhe do card (claro e escuro): o `button` desabilitado da miniatura expirada tem
  `aria-label` "Ampliar Lista", que sobrepõe o conteúdo "Print expirado". Provável correção em
  `ArtifactImageGallery.tsx:65` (tirar o `aria-label` quando não há URL, ou compor nome e estado). Já era a
  sugestão 🟢 da revisão; confirmada na árvore de acessibilidade.
- Baixo, detalhe do card: o texto "Print expirado" no quadro (`text-xs`, `text-muted-foreground`) fica pequeno num
  quadro grande e vazio; é a mesma forma do estado "link vencido", então fica consistente.

## Ambiente do e2e

`pnpm stack:down` terminou com código 0: "pilha derrubada; portas 59657, 59658, 59659, 59660, 59661, 59662,
59663, 59664 liberadas". Conferi com `lsof` depois: nenhuma das oito portas respondia. O `next dev` extra da
API foi encerrado antes, pelo PID que eu mesmo gravei. O emulador do Firestore em 8080 que já existia continua
de pé: não é meu e não toquei nele.

## Lacunas herdadas

| Lacuna | Origem | Veredito |
|---|---|---|
| `listLeftFlowBefore`, `clearCover` e `markImagesExpired` sem teste fora do emulador | handoff e review | **fechada**: o teste de emulador rodou e passou |
| Teto de 50 coberto só numa raia | handoff e review | **fechada**: caso novo cobre raias e boards seguintes |
| Lotes de 400 em `markImagesExpired` sem caso com mais de 400 ids | review | **continua aberta**, baixa prioridade (teto de 12 prints por etapa) |
| Cron da Vercel e exclusão em bucket real | handoff e review | **continua aberta**, sem infra; pendência em `docs/PRE-PRODUCTION.md` |
| Imagem viva e capa na Lista renderizando na pilha de QA | este teste | **aberta**: o CSP fixo em 9199 bloqueia o Storage da pilha isolada |
| `aria-label` da miniatura expirada | review | **continua aberta** (achado médio acima) |
| Reabrir o card entre listar e apagar; consulta sem `limit` | review | **saíram de escopo**: riscos aceitos no plano (D7) |

## Estado de dev alterado

Nenhum dado persistente: tudo no emulador da pilha própria, descartado no `stack:down`. Nenhuma conta nova em
projeto Firebase real, então `docs/PRE-PRODUCTION.md` não muda. O único arquivo versionado alterado, fora de
`docs/features/`, é `apps/api/__tests__/artifactRetention.test.ts`.

## Segredos

Nenhuma senha, token ou `CRON_SECRET` neste arquivo nem em arquivo versionado.
