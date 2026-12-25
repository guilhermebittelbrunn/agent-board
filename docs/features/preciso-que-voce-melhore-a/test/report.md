# Relatório de QA

Resultado: nenhum critério falhou. Há dois achados de severidade média ou baixa e quatro critérios não verificados por inteiro (ver `criterios-aceite.md`).

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (sem `--force`, 0 em cache) | 14 tasks ok. `app` 245 arquivos / 2191 testes; `api` 2761; `api` no emulador 221; `internationalization` 33 |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1735 arquivos, sem erro |
| `pnpm e2e` | não rodado, por prazo. O que o teste novo do `boardFlow` afirma (altura do documento e colunas iguais) foi medido à mão |

Cobertura do `apiErrors`: não se aplica, o diff não traz código novo. Nenhum teste novo foi criado nesta etapa. Nenhum teste da faixa cara.

## Verificar no `/test`

| Item | Veredito | O que foi medido |
|------|----------|------------------|
| 1. Painel a 768 e 800 px | confirmado | Último nível termina em 544 e 576 px, controles começam em 554 e 586. "sample-app" sem reticências. Na tarefa sobram 45 px para o título com nome curto e 24 px com nome de 60 caracteres |
| 2. Kanban sem rolagem | confirmado em parte | 0 px nas quatro janelas pedidas, sem aviso, com pulados, com pausa; filtro em 360 e 1280. Não montados: "sem runner" (o executor de teste conta como executor) e board sem cards |
| 3. Trilho e colunas | confirmado | Trilho 0 px de excesso; coluna de 1856 px rola até 1586 com `scrollY` 0; 10 colunas com a mesma altura (340 px a 360x640 com um aviso, 392 sem) |
| 4. Trilha a 360 e 390 px | confirmado | Uma linha, `scrollWidth` igual à janela, links 40 px. No detalhe da descoberta a 360 px, "sample-app" perde 3 px e ganha reticências |
| 5. Sair do detalhe | confirmado | Kanban com `?q=`, Ciclos e Descobertas, clique duplo e passagem de página inteira para modal. Detalhe aberto pelo sino não foi testado |
| 6. Recarregar com o modal aberto | confirmado o defeito | Após F5, tocar no board e voltar abre o modal por cima da página inteira do mesmo card. Comparação com `main` só por leitura: o provider é o mesmo e outros `Link` do app já alcançavam o caso |
| 7. Folha de avisos | confirmado em parte | Ver achados. Diálogo da auditoria de dentro da folha não testado |
| 8. Anel de foco no desktop | confirmado | "Retomar" fica a 9 px da borda superior e inferior da área que rola; o anel usa 4 px |
| 9. Menu a 360x553 e nome do app | confirmado | Ver critérios |
| 10. Falha de carga | parcial | 404 confirmados; 500 não forçado (🔒, o prefetch no servidor não passa pelo navegador) |
| 11. Esqueletos | 🔒 não verificado | prazo |
| 12. Claro e escuro | confirmado em parte | Trilha, menu, painel e kanban. Avisos no escuro não |
| 13. Aparelho real | 🔒 não verificável | sem aparelho |

## Achados

| Sev. | Onde | O que acontece | Passos |
|------|------|----------------|--------|
| média | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardNotices.tsx:154` | Quando "Retomar" resolve o único aviso, a folha é desmontada e o foco vai para o `body`. O plano previa foco voltando ao quadro | 360 px, só a pausa, abrir a linha, "Retomar" |
| baixa | `BoardNotices.tsx:197` | A folha continua aberta se a janela passa de 768 px, repetindo os avisos que já aparecem no topo | abrir a folha a 360 px e alargar para 900 px |

Nenhum dos dois bloqueia.

## Fora do escopo desta tarefa

- **Modal reabre sobre a página inteira depois de recarregar.** `BoardDetailOverlayProvider.tsx:118`: o `boardDetail` fica no `history.state` após o F5 e o `popstate` o reabre.
- **404 de ciclo e descoberta diz "Board não encontrado".** `boards/(pages)/[id]/not-found.tsx`: o board existe e a trilha repete o texto errado.
- **Título da auditoria com zero suspeitas.** `BacklogAuditNotice.tsx:188`: visto só por leitura, não reproduzido.

## Qualidade visual

A passada foi por inspeção das capturas e das medidas; os playbooks do `impeccable` não foram carregados e não há notas 0 a 4, por prazo. Observado, severidade baixa: no painel a 768 px o título da tarefa quase some da trilha (`PageTrail.tsx`), embora continue no corpo do painel. Nada de severidade alta.

## Ambiente e evidência

Pilha própria: app 63303, API 63304, emuladores 63305, 63306 e 63308. `pnpm stack:down` informou 63303 a 63310 liberadas, e o `lsof` não achou processo nas portas usadas. O navegador de teste (porta 63999) foi encerrado pelo PID.

A navegação foi conduzida por script sobre um Chromium (Playwright já instalado, via CDP), porque o login por popup não completou no `agent-browser`. Capturas em `test/e2e/` (ignoradas pelo git). Oito foram enviadas ao board: ciclo, menu, painel e kanban, em claro e escuro. O indicador do Next.js aparece no canto das capturas por ser servidor de desenvolvimento.

Dados criados só no emulador, que já foi encerrado: conta `qa-trail@example.com`, 20 cards, um ciclo e uma descoberta.

## Lacunas herdadas

| Lacuna | Situação |
|--------|----------|
| Clique duplo no botão de fechar | aberta |
| `CardNotFoundHeader` e 404 do board sem teste | aberta; a tela foi conferida no navegador |
| Coluna com muitos cards | fechada no navegador, sem teste automatizado |
| Folha quando o último aviso some | fechada no navegador, sem teste; o foco vira achado |
| Trilha de Conta, Ajuda e Fila sem teste | aberta; conferida no navegador |
| Largura da trilha no painel | fechada |
