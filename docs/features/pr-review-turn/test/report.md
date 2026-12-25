# Relatório de QA: revisão da PR aparece no card e muda de quem é a vez

Data: 2026-12-24. Branch `feat/pr-review-turn`, 0 commits atrás de `origin/main`.

**Resultado:** aprovado. Nenhum defeito alto. Dos critérios em [`criterios-aceite.md`](criterios-aceite.md), 15 estão
verificados, nenhum falhou e 2 dependem de infraestrutura externa. Há dois achados médios de interface.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (root, sem `--force`) | 14 de 14 tasks, sem cache |
| dentro dele: `kanban-contract` | 978 testes |
| dentro dele: `api` | 2776 testes |
| dentro dele: `app` | 2193 testes |
| dentro dele: `test:emulator` da API (JDK 21) | 222 testes em 24 arquivos |
| dentro dele: demais pacotes | todos passaram (internationalization 33, runner 466, auth 211, design-system 176) |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 (o diff não cria `error.code`) |
| `pnpm --filter @repo/internationalization test` | 33 de 33 |
| typecheck de `app`, `api` e `kanban-contract` | sem erros |
| `pnpm check` | 1731 arquivos, sem erros |
| `pnpm stack:run pnpm e2e` | 25 de 25 |

### Testes criados

| Arquivo | Teste |
|---------|-------|
| `apps/api/__tests__/pullRequestWebhook.test.ts` | review já substituída entra na linha do tempo e não avisa |
| `apps/api/__tests__/pullRequestWebhook.test.ts` | falha na gravação da linha do tempo responde 503, e o reenvio completa sem duplicar |
| `packages/kanban-contract/__tests__/pullRequest.test.ts` | dispensa pelo id quando a pessoa trocou o login |

Os três são da faixa barata, com o repositório falso. Não criei teste de emulador: a única peça que depende do
Firestore real, o evento com id fixo sob concorrência, já está em `cardEventOnce.emulator.test.ts`.

### Decisões de custo por módulo

| Módulo tocado | Teste novo | O que já cobria |
|---------------|------------|-----------------|
| contrato (`run.ts`, `pullRequest.ts`) | um, da dispensa | `run.test.ts`, `cardFilter.test.ts`, `pullRequest.test.ts` |
| webhook e linha do tempo | dois, acima | `pullRequestWebhook.test.ts`, `cardEventOnce.emulator.test.ts` |
| aviso, mapper, script | nenhum | `boardNotifications`, `pushNotifications`, `cardMapper`, `githubWebhookScript` |
| telas do app | nenhum | `boardCardItem`, `boardListView`, `cardNextStep`, `cardPullRequest`, `notificationCopy`, `accountNotificationsForm` |

## Verificar no `/test`

| # | Item da revisão | Veredito | O que foi medido |
|---|-----------------|----------|------------------|
| 1 | Card e vez antes, durante e depois do `/mediate` | Confirmado | Antes: "Sua vez: a pull request está pronta". Durante: "Rodando", selo presente, card fora do filtro "Sua vez". Depois: "Sua vez: há mudanças pedidas na PR." |
| 2 | Repetição | Confirmado | Mesmo `--delivery` em sequência responde `repeated: true`; em paralelo, uma linha e um aviso por membro; mesma review em 2 entregas seguidas e em 5 paralelas, também uma linha e 3 avisos (3 membros) |
| 3 | Review atrasada (`submitted_at` de 1 h atrás) | Confirmado | Selo seguiu "Aprovada", a linha do tempo ganhou uma linha e o total de avisos não mudou |
| 4 | Dispensa com login trocado | Confirmado | `review-dismissed --login qa-ana2 --review-id 920` removeu a review de `qa-ana` |
| 5 | Avisos | Confirmado | Outros membros recebem e o clique abre o card; o autor membro não recebe; `--bot` e `[bot]` não avisam; interruptor desligado silencia só quem desligou; nenhuma linha `[push] sent` no log do percurso |
| 6 | Confirmação do merge | Confirmado | Textos com 1, 2 e 3 pessoas; botão ativo. O `aria-describedby` do diálogo traz só "O GitHub faz o merge de ... O card vai para Concluído.", sem os nomes (achado M2) |
| 7 | Prioridade e card antigo | Confirmado | Pergunta: "o agente fez perguntas". Falha: "Aguardando PR falhou". Parada: "a etapa parou esperando você". Escalada de checks com mudanças pedidas: texto da review. Review sem `reviewId` aceitou aprovação e dispensa |
| 8 | Layout | Confirmado | Selos de 22 px, sem corte nem estouro em 390 e 1440 px; contraste 5,15 e 5,05 no claro, 8,02 e 7,18 no escuro ("Mudanças pedidas" e "Aprovada") |

## Lacunas herdadas

| Lacuna | Situação |
|--------|----------|
| Concorrência de duas entregas na rota inteira | Fechada: 5 entregas paralelas na rota real |
| Formato real do payload do GitHub | Continua aberta; depende do evento assinado no App |
| Review já substituída grava a linha e não avisa | Fechada: teste novo e medição |
| Dispensa pelo id com login diferente | Fechada: teste novo e medição |
| 503 no evento e reenvio sem duplicar | Fechada: teste novo, só no nível unitário |

## Evidências e2e

Usuários do emulador: `qa-admin` (dono), `qa-writer` e `qa-maintainer` (Leitor), mais os logins externos `qa-ana`,
`qa-bia`, `qa-lint` e um de 39 caracteres. Três cards em Aguardando PR.

- O board limita o `/mediate` a 3 por hora. Passado o limite, a linha do tempo mostra o aviso, e o card fica em "Sua
  vez" com o texto da review, como o plano previa.
- PR fechada sem merge: o card voltou para Tarefas, sem selo, e uma aprovação posterior não gerou linha nem aviso.
- Aviso: "@qa-ana aprovou a PR #291 de Atalhos de teclado no quadro, no board sample-app." e a variante "pediu
  mudanças na".
- O card só muda na tela depois de recarregar quando nada está rodando (ver "Fora do escopo").

Os prints ficam em `test/e2e/` (descartados pelo `.gitignore`). Doze foram enviados ao card: quadro, Lista,
confirmação do merge, avisos e preferência em claro e escuro, mais o quadro a 390 px (claro) e a confirmação a 390 px
(escuro).

## Qualidade visual (Impeccable)

Critique e audit em modo Operate, feitos por leitura da tela na mesma passada. Não rodei o `impeccable detect`.

| Dimensão | Nota (0 a 4) | Observação |
|----------|--------------|------------|
| Acessibilidade | 3 | Selo com texto e prefixo para leitor de tela; diálogo não anuncia os nomes |
| Desempenho | 4 | Sem animação nem requisição nova |
| Tema | 4 | `Badge` com os tons existentes, legível nos dois temas |
| Responsivo | 3 | Menu do card quebra de linha na Lista a 390 px |
| Integridade | 3 | Dois rótulos iguais com sentidos diferentes na Lista |
| Total | 17/20 | |

| # | Sev. | Tela e tema | O que foi observado | Onde |
|---|------|-------------|---------------------|------|
| M1 | Média | Lista, claro e escuro | O selo da spec ("Aprovada", azul) fica ao lado do selo da review ("Aprovada", verde). Num card sem review a linha mostra "Aprovada" e "PR aberta", que dá para ler como PR aprovada. Só a cor e o ícone separam os dois. No quadro Kanban o selo da spec não aparece | `boards/(components)/BoardListView.tsx:129` e `:146` |
| M2 | Média | Confirmação do merge | Os nomes de quem pediu mudanças ficam fora da descrição do diálogo, então o leitor de tela pode não anunciá-los ao abrir. As pendências de infraestrutura do mesmo diálogo já faziam isso | `boards/(components)/CardPullRequest.tsx:559` |
| B1 | Baixa | Lista a 390 px | No card com três selos, o botão de ações desce para uma linha própria | `boards/(components)/BoardListView.tsx` |

`boards/(components)/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/`.

## Fora do escopo

- Board sem execução ativa não busca dados sozinho nem ao voltar o foco (`refetchOnWindowFocus` é `false` em
  `apps/app/shared/providers/QueryProvider.tsx:28`, e `hasActiveRun.ts:42` só liga o polling com execução). Uma review
  que chega com a tela aberta só aparece ao recarregar ou quando o `/mediate` passa a ser lido. O diff não toca isso,
  e vale para qualquer webhook.
- `pnpm stack:up` força `GITHUB_WEBHOOK_SECRET` vazio porque monta o ambiente a partir do `.env.example`
  (`apps/e2e/support/stackEnv.ts:142`), então o script `github-webhook` não funciona contra essa pilha. Para testar,
  coloquei um segredo descartável no `apps/api/.env.example` só durante a subida e reverti em seguida.
- A lista de reviews do painel da PR corta logins longos com reticências a 390 px.

## Ambiente do e2e

- Primeira pilha: portas 49483 a 49490, derrubada com `pnpm stack:down` (liberadas).
- Segunda pilha, usada no percurso: app 49570, API 49571, emuladores 49572 a 49577. `pnpm stack:down` confirmou as
  portas 49570 a 49577 liberadas.
- `pnpm stack:run pnpm test` e `pnpm stack:run pnpm e2e` reservam e liberam as próprias portas; os dois saíram com 0.

## Estado de dev alterado

Nenhum. Contas, boards e cards existiram só nos emuladores, que morreram com a pilha. Para medir prioridades e o card
antigo, alterei documentos de card direto no Firestore do emulador. Nenhuma conta foi criada em projeto Firebase real.

## Pendências

- Assinar o evento `Pull request review` no GitHub App (`docs/PRE-PRODUCTION.md:120`) e conferir o payload em Recent
  Deliveries.
- Publicar a API antes do app, ou os dois juntos.
