# Relatório de teste: Melhora na visualização dos cards

Branch `feat/melhora-na-visualizacao-dos-cards` (não protegida). A etapa rodou em modo board, dentro de um ciclo.
Nenhum defeito de código encontrado. Fechamos a lacuna de teste do seletor e medimos no navegador o que a
revisão não podia confirmar lendo código.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 216 arquivos, 1906 testes, passam |
| `pnpm --filter app exec vitest run __tests__/detailModeSwitch.test.tsx` (depois de criar 2 casos) | 5 testes passam |
| `pnpm --filter api test` | 178 arquivos, 2475 testes, passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passam |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erro |
| `pnpm stack:run pnpm --filter api test:emulator` (JDK 21 via `openjdk@21`) | 19 arquivos, 206 testes, passam, incluindo `cardCover.emulator.test.ts` |
| `pnpm test` (root, `turbo test test:emulator`) | 1ª corrida: `api#test` caiu com "Timeout starting forks runner" por carga das tarefas em paralelo (os 178 arquivos passaram, 4 erros de pool). 2ª corrida com `--concurrency=2`: todos os `test` passam; `api#test:emulator` falha |

Sobre o `pnpm test` do root: o `test:emulator` recusa rodar porque há um Firestore respondendo em 8080 (processo
`java` que não é meu, de outra sessão) sem o emulador de Storage. A mensagem é "The Firestore and Storage
emulators must be either both running or both stopped". É ambiente da máquina, não defeito: a mesma suíte passa
na pilha própria (`stack:run`), linha acima. Não toquei no processo. `apiErrors` não foi rodado em separado:
nenhum `error.code` novo, e a suíte completa da API inclui `apiErrorCodes`. Sem `--force`.

JDK: o handoff dizia JDK 17 só. Existe `openjdk@21` do Homebrew (keg-only); exportando `JAVA_HOME` o emulador
sobe, então o item 8 do review foi medido.

### Teste criado

`apps/app/__tests__/detailModeSwitch.test.tsx` ganhou dois casos (lacuna "clique no modo já selecionado" do
review): clicar em Janela com Janela salva e `reopen` chama `openOverPage`; sem `reopen` não chama.

### Decisões de nível de teste

- Seletor, setas, capa, provider, `useOpenDetail`, mapper: teste de componente/hook/função pura (faixa barata),
  que já existia do `/develop`. O caso novo é de componente.
- `cardCover.emulator.test.ts` (faixa cara, escrito no `/develop`): justifica-se porque prova a transação de
  leitura-e-gravação da capa contra o Firestore real, o que mock não prova. Rodou e passou.
- Rota `POST /agent/artifacts`: não mudou, os testes de rota existentes seguem passando. Sem teste novo.
- Fluxo com histórico do navegador e foco: só o navegador mede, vira passo 5 (abaixo), não um `.test.ts`.

## Verificar no `/test`: veredito

1. **Seletor na página com modo salvo diferente de página**: confirmado. Página de card aberta por URL direta com
   Janela salva e marcada: clicar em Janela leva ao board com `role=dialog` aberto na mesma URL; Voltar cai no
   board sem diálogo. Painel lateral a partir da página: abre o painel sobre o board (print `04`/`07`). Ciclo e
   descoberta: 🔒 não percorridos no navegador (o seed não traz ciclo nem descoberta); só teste de componente.
2. **Histórico ao trocar o modo**: confirmado para card em página→Janela e página→Painel (Voltar e Esc e o X
   voltam ao board, a pilha não prende). Painel→Página inteira: URL do card, sem diálogo, modo salvo `page`.
3. **Ordem das setas**: confirmado. Em Tarefas a ordem foi search-cards, keyboard-shortcuts, dark-theme, igual ao
   Kanban. Em "Não prontas" as sete setas percorreram slack-alerts, cycle-alerts, ghost-dependent,
   broken-frontmatter, yaml-broken, legacy-sync, offline-mode, exatamente a ordem dos links do Kanban, com os
   grupos achatados. Voltar depois de duas setas (janela) leva ao board sem janela. Descartados: 🔒 não medido
   (sem card descartado no seed). Voltar depois de duas setas em modo página: 🔒 não medido.
4. **Foco ao chegar na ponta**: derrubado em parte. O plano dizia que o foco fica no botão clicado. Medido: depois
   de clicar a seta (com vizinho), `document.activeElement` é o `DIV` do diálogo, não o botão; no último card, onde
   o `Link` vira `Button disabled`, também é o `role=dialog`. O foco não vai para o `body`, que era o risco
   levantado, mas o usuário de teclado perde a posição na barra de setas. Efeito baixo; ver "Qualidade visual".
5. **Capa**: confirmado. 1280 px: capas de 246×120 px (imagem paisagem 640×360 e retrato 300×700, as duas com
   altura 120). 375 px: 282×120. Card sem imagem fica sem caixa (card "Atalhos de teclado no quadro", cujo objeto
   no Storage não existe, mostra só o título; só 2 `img` no DOM). Lista: 0 `img` na página inteira. O teste com
   dois `POST /agent/artifacts` reais: 🔒 não feito no navegador (precisa de `runToken`); a regra da primeira
   imagem está em teste unitário do mapper e no teste de emulador (passou).
6. **Celular**: confirmado. A 375 px, com modo Painel salvo, clicar no card abre a página (`dlg` ausente), o
   seletor existe no DOM com `display: none`, as duas setas aparecem. `localStorage` continua `panel`; a 1280 px
   o clique abriu o painel de novo.
7. **Recarga direta**: confirmado em parte. Setas habilitadas depois que a lista chega (card do meio) e
   desabilitadas quando a coluna tem um só card. O instante "desabilitadas até a lista chegar" e a cadência de 15 s
   do GET: 🔒 não medidos (a pilha de teste força refetch a cada 1 s e a janela de carga é curta demais para o
   `agent-browser`).
8. **`test:emulator` com JDK 21**: confirmado, `cardCover.emulator.test.ts` passa.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Capa no Kanban com altura fixa | PASS | e2e (medido 120 px, 1280 e 375, escuro e claro) + teste de componente |
| Card sem imagem não reserva espaço | PASS | e2e (Tarefas) + componente. Rascunhos, "Não prontas", Descartados: não coberto no navegador |
| Imagem quebrada some sem buraco | PASS | e2e (objeto inexistente: sem `img`, sem caixa) + componente |
| Lista sem miniatura | PASS | e2e (0 `img`) + componente |
| A capa é a primeira imagem do card | PASS | unit (mapper) + emulador. Corrida de dois uploads simultâneos: não coberto |
| Setas ↑/↓ levam ao vizinho | PASS | e2e (Tarefas e "Não prontas", janela). Página e painel: setas presentes, navegação percorrida só na janela |
| Setas desabilitadas nas pontas e sem lista | PASS | e2e (pontas, coluna de 1 card) + componente. Estado "até a lista chegar": 🔒 |
| Foco do teclado ao trocar de card | PASS com ressalva | e2e (foco no diálogo, não no `body`; não fica no botão) |
| Celular abre em página, sem seletor, com setas | PASS | e2e (375 px) + hook |
| Seletor reabre o detalhe no modo escolhido | PASS | e2e (card: página→Janela, página→Painel, Painel→Página, clique no modo marcado) + componente. Ciclo e descoberta: 🔒 |
| Seletor dentro do overlay | PASS | componente (clicar no modo marcado sem `reopen` não faz nada); e2e Painel→Página |
| Autorização e ownership inalteradas | PASS | testes de rota existentes passam; o diff não toca guard |
| Tema e responsivo | PASS | e2e (claro, escuro, 375 e 1280) |
| Texto só do dicionário | PASS | teste do dicionário + leitura; `alt` medido "Capa de Busca por texto nos cards" |

## Evidências e2e

Pilha própria: `STACK_APP_URL=http://localhost:57860`, API 57861, Auth 57862, Firestore 57863, Storage 57865
(além de 57864, 57866 e 57867). Login pelo popup do GitHub do emulador, com contas de QA do emulador
(`qa-owner`, `qa-cover`), que morrem com o processo. Os prints estão em `test/e2e/` (descartados pelo
`.gitignore`) e foram enviados ao card com `agent-board-upload`; o texto acima é a prova.

- `01` Kanban escuro, `02` Kanban claro, `03` Lista clara, `04` janela clara com setas, `05` página clara com
  setas e seletor, `07` painel escuro, `08` Kanban no celular escuro, `09` detalhe no celular escuro. O print `06`
  foi enviado com o rótulo "painel lateral, tema escuro" mas mostra a página em tema claro (a troca de tema
  recarregou a tela); o `07` é o correto.
- Dados de teste: gravei `coverImage` nos documentos dos cards por script admin e subi PNGs gerados no emulador de
  Storage. Nenhum dado de pessoa real nos prints.

### Achados do ambiente

- **A pilha de teste bloqueia toda imagem do Storage pela CSP** (achado de infra, não do diff). `stack:up`
  monta o ambiente do app a partir do `.env.example`, que fixa `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST` em
  `127.0.0.1:9199`, e o `img-src` da CSP só libera essa origem; o emulador da pilha usa 57865. Resultado: a capa
  e as imagens da aba Artefatos nunca carregam nessa pilha. Para medir, derrubei só o processo do app (pids que
  o `stack:up` registrou) e o subi de novo na mesma porta com a variável apontando para 57865, e o encerrei antes
  do `stack:down`. Correção sugerida: `apps/e2e/support/stackEnv.ts` incluir `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST`
  no bloco `emulatorBlock`. Fica como follow-up; não mexi no arquivo.
- **Trocar o tema com o detalhe aberto recarrega a página** e o usuário cai na página inteira do card (URL do
  card, sem diálogo). Aconteceu também com a janela aberta pelo caminho normal do board (clique no card), então
  não nasce deste diff. Registro porque encosta no histórico dos modos; não bloqueia.

## Qualidade visual (Impeccable)

Não rodei `impeccable detect` nem `sloplint`; critique e audit foram feitos sobre o que o `agent-browser` mostrou.

| Dimensão | Nota (0–4) | Observação |
|----------|-----------|------------|
| Acessibilidade | 3 | Botões das setas com nome acessível e foco visível; seletor sem rótulo visível mas com `aria-label` e `Tooltip`. Não medi contraste em número. O foco sai da barra ao usar seta (médio/baixo). |
| Tema claro/escuro | 4 | Capas com borda `border-border` e fundo `bg-muted` legíveis nos dois temas; setas e seletor sem ajuste. |
| Responsivo | 4 | 375 px: capa de 282 px de largura, sem estouro; seletor some; setas ficam sob o título, em linha própria. |
| Anti-padrões | 3 | Sem cor ou fonte nova. |
| Densidade e estados | 3 | Setas desabilitadas ficam apagadas e legíveis; capa quebrada some. |

Achados médios e baixos, nenhum bloqueante:

- Baixo, detalhe no celular escuro: as setas ficam sozinhas numa linha entre o título e o cartão "Detalhes",
  com pouco peso (ícones de 16 px). Provável `CardColumnNav.tsx` (cabeçalho da página, `CardDetailClient.tsx`).
- Baixo, janela clara: no overlay, as setas estão ao lado do seletor e distantes do título que mudam; aceitável.
- Baixo: o foco vai para o diálogo ao trocar de card (veredito 4).

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Corrida real de dois uploads simultâneos | Continua aberta. Teste de emulador com `Promise.all` não foi escrito; a transação cobre por leitura. |
| Cruzamento do breakpoint com overlay aberto | Continua aberta (decisão: manter aberto). Não percorri. |
| Conteúdo do `Tooltip` das setas | Continua aberta, baixo risco (o `aria-label` é testado). |
| Clique no modo já selecionado com `reopen` | Fechada: dois casos novos em `detailModeSwitch.test.tsx` e medição no navegador. |
| `cardCover.emulator.test.ts` nunca rodou | Fechada: passou com JDK 21 na pilha própria. |
| Ciclo e descoberta no navegador, Descartados, Voltar em modo página | Abertas: o seed não tem os dados. |

## Ambiente

Pilha subida com `pnpm stack:up` (portas acima) e derrubada com `pnpm stack:down`: "pilha derrubada; portas
57860 a 57867 liberadas". Conferi com `lsof` que 57860, 57861, 57862, 57863 e 57865 não respondem. O app que
reiniciei à mão também foi encerrado. O `stack:run` do teste de emulador liberou as suas portas no fim (saída 0).
Nenhum `pkill`/`killall`. O Firestore em 8080 e outros processos de outras sessões ficaram intactos.

Estado de dev alterado: só emuladores descartáveis (contas e dados morreram com a pilha). Nenhuma conta foi
criada em projeto Firebase real, então `docs/PRE-PRODUCTION.md` não muda. Nenhuma senha neste arquivo; a conta
do seed e a senha estão em `docs/SETUP.md`.

## Resultado

Sem defeito de código: `needs_rework` não se aplica. Os critérios sem medição estão marcados 🔒 na tabela e o
que fica para depois está nos follow-ups: correção do `stackEnv.ts`, seed com ciclo e descoberta, e teste de
corrida de uploads.
