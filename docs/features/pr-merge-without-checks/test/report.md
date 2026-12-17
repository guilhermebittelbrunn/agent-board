# Relatório de teste: Merge pelo board em repositório sem CI

**Resultado:** sem defeito de código. Um teste novo, dois critérios 🔒 (não verificados). O fluxo com
`requireChecks: false` foi percorrido no browser até o merge, no emulador.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 732 passam |
| `pnpm --filter api test` | 2322 passam |
| `pnpm --filter app test` | 1726 passam antes do teste novo |
| `pnpm --filter app exec vitest run __tests__/cardPullRequest.test.tsx` | 34 passam com o teste novo |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| typecheck de `app` e `api`, `pnpm check` | sem erro |
| `pnpm test` na raiz (JDK 21) | 14 de 14 tarefas; `test:emulator` com 197 testes |

O diff não adiciona `error.code`, então o `apiErrorCodes` ficou como a revisão rodou.

**Teste criado:** `apps/app/__tests__/cardPullRequest.test.tsx`, "shows the no-checks text to a viewer without any
merge action". Cobre o papel `viewer`, que não teve sessão no browser.

**Decisões de custo:** nenhum teste que exija processo externo foi somado. `pullRequestActions.test.ts` e os testes do
contrato já cobrem a regra (padrão, omitido, `false`, lista vazia, falha, em andamento). A rota de recarga só repassa
o diff, que o `diffBoardStages` já prova.

## Itens "Verificar no /test" do review

1. **Fluxo completo com `false`: confirmado.** O card `qa-pr-no-checks` mostrou "Sem checks". Depois de "Marcar como
   pronta", "Fazer merge" habilitou, o diálogo abriu e o card foi para Concluído, "Mergeada por" o admin de teste.
2. **Padrão e omitido: confirmado.** O bloco diz "Nenhum check concluído ainda", o botão fica desabilitado com "Os
   checks da PR ainda não passaram." e não aparece "Sua vez". A rota de merge com o sha certo responde 409
   `PULL_REQUEST_CHECKS_NOT_PASSING` com o campo omitido e com `true`. Com `false` na branch
   `feat/qa-pr-checks-failing`, a rota também responde 409 e a tela mostra "Checks falhando".
3. **"Sua vez" no quadro e na Lista: confirmado.** Borda e selo aparecem no card sem checks; o card com checks
   falhando não mostra nenhum dos dois.
4. **`viewer`: confirmado só por teste de componente.** Não houve sessão de `viewer` no browser.
5. **Recarga da configuração com `requireChecks` trocado: 🔒.** A tela respondeu "Nada mudou desde a última leitura",
   porque o sha do GitHub falso é fixo e a rota não chega ao diff. O `diffBoardStages` está provado por teste.
6. **Claro, escuro e mobile (390 px): confirmado** no detalhe, no quadro, na Lista e no mobile.

## Lacunas herdadas do review

- Teste de rota HTTP para a recarga: **fora de escopo**, como decidido no plano.
- `BoardColumns` e `BoardListView` repassando a prop: **fechada**, pelo browser (selo no quadro e na Lista).
- Rota de recarga com troca de `requireChecks`: **aberta**, mesma razão do item 5. Só se fecha com um sha que mude.

## Critérios de aceite

10 de 12 aprovados, 2 🔒: a PR de registro de descarte (precisa de repositório real) e a troca registrada na
recarga. Detalhe em `criterios-aceite.md`.

## Validação executável

Pilha própria com `pnpm stack:up`. Portas usadas: app 56438, api 56439, Auth 56440, Firestore 56441, Storage 56443.
`pnpm stack:down` saiu com 0 e liberou 56438 a 56445; `lsof` confirmou as cinco portas. Para chegar ao estado de
teste, `requireChecks` foi gravado direto no documento do board no emulador, com um script temporário já removido.
Estado alterado só no emulador, já derrubado.

Os prints ficam em `test/e2e/` (descartados pelo `.gitignore`); sete foram enviados ao board com
`agent-board-upload`. A evidência é o texto:

- Detalhe do card com a opção desligada: bloco Checks com "Sem checks", "Fazer merge" ativo e "Sua vez".
- Quadro: borda âmbar e selo no card sem checks; no card com falha, "PR aberta" com ponto vermelho.
- Mobile sem corte horizontal.

## Qualidade visual

Passada por observação (`impeccable` sem o `detect`). Sem achado alto.

- Baixo: com `requireChecks: false` e sem checks, a linha da PR no card do quadro mostra o ponto cinza de pendente
  enquanto o detalhe diz "Sem checks". É a decisão D6 do plano (`BoardCardItem.tsx:63-71`).
- Baixo, anterior a esta feature: no mobile, "Sincronizar agora" fica cerca de 10 px mais à direita que o texto
  acima.

## Pendências

Nenhuma que bloqueie. Os dois critérios 🔒 pedem repositório real (descarte) ou um sha que mude (recarga).
