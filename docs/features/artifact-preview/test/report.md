# Relatório de teste: artifact-preview

Branch `feat/artifact-preview`. Resultado: sem defeito bloqueante. Dois achados médios de qualidade visual ficam como follow-up.

## Verificar no /test (herdado do review e do handoff)

| # | Item | Veredito |
|---|------|----------|
| 1 | Esc e foco nos três modos (página, janela, painel) | Confirmado. Esc fecha só a prévia; no painel, clicar dentro dela não fecha o detalhe. |
| 2 | 390, 700 e 1280 px, claro e escuro | Confirmado. A 700 px o diálogo ocupa 700×900 sem raio (a correção `sm:max-w-none` funciona). A 390 px não há rolagem horizontal da página; a tabela rola por dentro. |
| 3 | Copiar link, `?artifact=` e `Suspense` | Confirmado no `next dev`: o botão vira "Copiado", abrir o endereço à mão abre a prévia e fechar remove o parâmetro. O conteúdo do clipboard não foi lido (permissão negada). Build de produção não rodado. |
| 4 | Cmd/Ctrl+clique em link relativo | 🔒 Só o `href` e o handler foram checados, no jsdom. |
| 5 | Trocar de arquivo durante o carregamento; "Voltar" em cadeia | Voltar em cadeia confirmado. Troca durante o carregamento 🔒: o cliente falso responde na hora. |
| 6 | Cinco artefatos da fixture | Confirmado: aviso de versão nova no `plan.md` antigo; CSV com 200 de 250 linhas e `case 2, with a comma` íntegro; `handoff.json` monoespaçado; `trace.large.log` com o aviso de 1 MB e o link; `screens.zip` só como link. |
| 7 | Não membro e `viewer` | Não membro confirmado (404 `BOARD_NOT_FOUND`; sem sessão, 401). `viewer` pela interface 🔒: exige segunda conta do GitHub. |
| 8 | Console | Confirmado limpo, sem aviso de hidratação nem de aninhamento. |
| 9 | `?artifact=inexistente` | O erro aparece, mas o `<h2>` fica vazio e o diálogo sem nome acessível (achado M1). |

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 199 arquivos, 1705 testes, verde |
| `pnpm --filter api test` | 170 arquivos, 2258 testes, verde |
| `pnpm --filter @repo/internationalization test` | 33 testes, verde |
| `pnpm --filter api test apiErrorCodes` | 2 testes, verde |
| typecheck `app` e `api`, `pnpm check` | limpos (1479 arquivos) |
| `pnpm test` na raiz (JDK 21) | `test` verde nos 12 pacotes; `api#test:emulator` falhou por ambiente: "emulators must be either both running or both stopped" (emulador de outro processo nas portas fixas) |
| `pnpm stack:run pnpm test` (portas próprias) | 14 de 14 tarefas verdes, `test:emulator` com 197 testes |

Não usei `--force`. O `java` do PATH era o 17; exportei o `JAVA_HOME` do `openjdk@21`.

### Testes criados (24)

- `apps/app/__tests__/cardArtifactsPreview.test.tsx` (6): botão e link em `CardArtifacts` e no chip do `CardEventItem`.
- `apps/app/__tests__/artifactPreviewLink.test.ts` (8).
- `apps/app/__tests__/artifactPreviewProvider.test.tsx` (6): trilha, Voltar, `replaceState`.
- `apps/api/__tests__/guardCache.test.ts` (4): `createTtlCache` com `maxEntries`.

Decisão de custo: a rota já tinha cobertura de 404 (outro card, imagem, não artefato), arquivo grande, tipo sem prévia, caminho fora do repositório e cache em `cardArtifactRoute.test.ts`. Não somei cenário de emulador, porque a feature não muda índice, regra nem serialização.

## Lacunas herdadas

- **Fechadas:** ramo botão/link de `CardArtifacts` e `CardEventItem`, `ArtifactPreviewProvider`, `artifactPreviewLink`, `maxEntries` do cache.
- **Abertas (🔒):** leitura real da Contents API acima de 1 MB, Cmd+clique no app, carregamento lento, `viewer` pela interface, build de produção.
- **Fora de escopo:** os nits do review.

## Critérios de aceite

Detalhe em `criterios-aceite.md`. Todos ✅, com estas ressalvas: autorização parcial (`viewer` pela interface 🔒); erro com id inválido ✅ com ressalva (M1); Cmd+clique no app real, latência real e leitura real acima de 1 MB 🔒.

## Qualidade visual (impeccable: critique + audit)

Nenhum achado alto. Notas: acessibilidade 3, tema 4, responsivo 4, performance 4, anti-padrões 4.

- **M1 (média):** o diálogo abre sem nome acessível e com "Copiar link" para um id inválido. `ArtifactPreviewDialog.tsx`, por volta da linha 235.
- **M2 (média):** na aba Artefatos, o SHA das linhas com botão de GitHub fica 49 px à esquerda do SHA da linha só com link (`screens.zip`). `CardArtifacts.tsx`, linhas 98 a 125.
- **B1 (baixa):** o título do diálogo fica centralizado no celular e à esquerda no desktop.
- **B2 (baixa):** o anel de foco já aparece em "Copiar link" ao abrir.
- Observação: "Abrir no GitHub" para `?path=../x.md` monta um link com `../x.md`. É inofensivo (a leitura da API recusa o caminho), mas vale validar o caminho antes de montar o link.

## Evidências e ambiente

- Screenshots em `test/e2e/01..15` (gitignored). Oito foram enviados ao card com `agent-board-upload` (claro, escuro, mobile, painel).
- Pilha própria via `pnpm stack:up`: app 58447, API 58448, Auth 58449, Firestore 58450, Storage 58452 (mais 58451, 58453 e 58454 do emulador). `pnpm stack:down` saiu com 0 e liberou as oito portas; `lsof` confirmou que as cinco principais pararam de escutar.
- O login do GitHub no popup do emulador só enviou com `requestSubmit()`: o clique do `agent-browser` no botão não submete o formulário.
- Conta de QA existe só no emulador e morre com ele.
- A API sobe com um aviso de `node:crypto` na instrumentação (`web-push-config.ts`), que não vem desta feature.
