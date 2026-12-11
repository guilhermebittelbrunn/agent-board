# Relatório de teste — Resultado da etapa no card

Resultado: **aprovado, sem defeito de código bloqueante.** Há um desvio médio de layout na Lista e lacunas que ficaram sem medição.

## Testes

| Suíte | Arquivos | Testes | Resultado |
|-------|----------|--------|-----------|
| `apps/app` | 211 | 1824 | passou |
| `apps/api` | 174 | 2379 | passou |
| `@repo/kanban-contract` | 38 | 766 | passou |
| `@repo/internationalization` | 4 | 33 | passou |
| `apiErrorCodes` | 2 | 2 | passou |
| `test:emulator` (`apps/api`) | 17 | 203 | passou, inclui `orchestratorRuns.emulator.test.ts` |

- `pnpm test` na raiz: 14 tarefas, sem cache e sem `--force`. O `JAVA_HOME` apontou para o `openjdk@21` do Homebrew, que está instalado fora do `PATH`. O JDK 17 padrão não roda o emulador.
- Typecheck de `app`, `api`, `kanban-contract` e `sdk`: sem erro. `pnpm check`: 1529 arquivos, sem erro.
- A feature não adiciona `error.code`.
- Testes criados em `apps/app/__tests__/boardListView.test.tsx` (agora 18 testes): quadro sem resultado não reserva slot na Lista; com resultado, há um slot por linha. A contagem de 1824 do `app` é anterior a esses dois.

## Itens de "Verificar no /test"

1. **Gravação ponta a ponta: confirmada.** O fake executor gravou `analyze` ("Teste · 30/35", positivo) e `develop` ("Teste · 12/35", negativo). `search-cards` percorreu as cinco etapas até Aguardando PR. O desfecho `failed` só tem teste unitário.
2. **Teste de emulador: confirmado** com JDK 21.
3. **Chave de etapa com hífen: confirmada no emulador, não no Firestore real.** `transaction.update("stageResults.pr-check")` criou campo aninhado. Foi um script isolado: o `sample-app` não tem etapa com hífen.
4. **Limite do `label`: confirmado no HTTP real.** 41 caracteres, `tone` inválido e rótulo em branco voltaram 400 `VALIDATION_FAILED`. 40 caracteres com `neutral` voltou 200 e substituiu `develop`, sem tocar `analyze`.
5. **Lista após a correção do review: confirmada.** Em 390 px a linha sem resultado não ganha espaço.
6. **Quadro: confirmado.** Só o selo mais recente, texto acessível "Resultado de Análise:", selo em Concluído e em Descartados (este com "Motivo: …"). O `title` "Etapa: rótulo" só tem prova no teste do componente.
7. **Detalhe: confirmado na página.** Modal e Rascunhos não foram percorridos (🔒).
8. **Contraste AA: confirmado, medido por canvas.** Positivo 4,86–5,05 no claro e 7,18–7,71 no escuro; negativo 5,06–5,25 e 5,56–5,95; neutro 5,36 e 6,46. `caution` ficou 🔒: nenhum card a exibia no fim da passada.
9. **Papéis `viewer` e não membro: 🔒.** Só a conta dona foi usada. As rotas de card não mudaram de guard no diff.
10. **Aviso de kit 6 na Configuração: 🔒.** O seed não tem repositório com kit 6.

Rótulo em texto puro: um `<b>` no rótulo saiu literal, cortado em 40 caracteres pelo mapper e com reticências no card.
Tema e mobile: `scrollWidth` 375 contra `innerWidth` 390 (largura da barra de rolagem), sem rolagem horizontal da página.

## Lacunas herdadas do review

| Lacuna | Veredito |
|--------|----------|
| Chave com hífen no caminho do orquestrador | fechada em parte (emulador, script isolado) |
| Emulador para o caso novo | fechada |
| Cards antigos sem `stageResults` | fora de escopo: leitura com `[]`, sem migração |
| Slot da Lista sem resultado | fechada (2 testes novos + medição em 390 px) |

Ficam abertas, para follow-up: papel `viewer`, `caution` no quadro, ordenação por `tone` com vários cards na mesma seção no navegador (só há teste unitário), modal, Rascunhos, aviso de kit 6 e `failed` pelo executor real.

## Validação executável

Pilha própria via `pnpm stack:up`: app 65261, API 65262, Auth 65263, Firestore 65264, Storage 65266 (65265, 65267 e 65268 também reservadas). O `pnpm stack:down` saiu com 0 e liberou 65261–65268, conferido com `lsof`.

Percorridos em claro, escuro e 390 px: quadro, Lista ordenada por resultado e detalhe do card. Treze prints locais em `test/e2e/` (descartados pelo `.gitignore`); nove foram enviados ao card com `agent-board-upload`. A conta de QA era do emulador e sumiu com o `stack:down`. Os scripts temporários foram apagados.

## Qualidade visual

Feita por observação e contraste medido. O `impeccable detect` e o `sloplint` não rodaram. Notas de 0 a 4: acessibilidade 4, tema 4, responsivo 4, consistência com o design system 3, estados 4.

- **Médio — Lista no desktop:** o selo não alinha em coluna exata. Começou em x=1013 numa linha e x=1003 em outra. O slot `md:w-44` encosta no grupo de selos à direita (`Sua vez` contra `PR aberta`), que muda de largura. Ponto provável: `RowResult` / `ListCardRow` em `BoardListView.tsx`. Não bloqueia.
- **Baixo:** o selo neutro parece texto cinza comum e fica solto no meio da linha.

## Follow-ups

- Alinhar o slot do selo na Lista em desktop.
- Passada com papel `viewer` e com um repositório em kit 6.
- Dois `AGENTS.md` não rastreados (`apps/api`, `apps/app`) já existiam antes desta etapa e não entram no commit.
