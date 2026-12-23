# Plano: Cards sem movimento na página Números

- Spec: [`specs/features/board-health-view.md`](../../../../specs/features/board-health-view.md) (aprovada no board; o `status: proposed` do arquivo vale como `approved`).
- Branch: `feat/board-health-view` (já em uso, atrás de `origin/main`; o `/develop` faz o merge da base antes de começar).
- Base da análise: `origin/main` em `e793f5d9`. As citações `arquivo:linha` valem para esse commit, não para o working tree de hoje.
- Execução: modo board dentro de um ciclo, sem perguntas. As decisões estão na seção 11.

## 1. Contexto

A página Números (`boards/(pages)/[id]/metrics`) ganha a seção "Cards sem movimento": os cards em Rascunhos e nas etapas que não andam há 3 dias ou mais, agrupados por estado, com link para o card. A pessoa troca o limite ali mesmo (1, 3, 7 ou 14 dias). Hoje a página conta entregas, intervenções, falhas e tempos do período, e nada sobre o que está parado agora.

### 1.1 Corte de MVP (da spec)

- Lista dos cards parados há 3 dias ou mais, com o limite configurável na tela.
- Agrupamento por estado e link para abrir o card.
- Só leitura, sem notificação.

Fica fora, como a spec decidiu: lembrete ativo e fechamento automático de card parado. Este plano também deixa fora Tarefas, Concluído e Descartados (D2) e qualquer ação na lista.

### 1.2 Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `stalledCards(cards, now, days)`, os limites aceitos e o padrão. |
| `packages/sdk` | Nenhum. |
| `apps/api` | Nenhum. |
| `apps/app` | Seção na página Números, helper de agrupamento, helper de URL, `isPending` no retorno de `useListBoardCards`. |
| `packages/internationalization` | Bloco `metrics.stalled` (não estava na tabela da spec, mas todo texto de UI sai do dicionário). |
| Infra/env | Nenhuma. |

### 1.3 Papel e acesso

Nada novo. Os cards vêm de `GET /boards/[id]/cards`, sob `requireBoardApi("view")` (`apps/api/app/(routes)/boards/[id]/cards/route.ts`), o mesmo papel que abre o quadro. A lista não tem ação, então não há o que esconder por papel.

## 2. Dados: o que define "sem movimento"

### 2.1 O DTO não tem o instante do último evento

`CardDTO` (`packages/sdk/src/types/board/card.ts:155-158`) traz `movedAt`, `syncedAt`, `createdAt` e `updatedAt`. Nenhum deles, sozinho, é "a última vez que algo aconteceu com o card". `updatedAt` parece ser, mas erra justamente em Aguardando PR, o caso que motivou a spec.

O que escreve `updatedAt`:

| Escrita | Onde | O card andou? |
|---------|------|---------------|
| Disparar, terminar, parar ou iniciar uma execução | `orchestrator/decide.ts:364-375`, `run.repository.ts:1039-1055` e `:1130-1141`, `runner.repository.ts:706-725` | sim |
| Mover, aprovar, descartar, reabrir | `card.repository.ts:466-476`, `:505-525` | sim |
| Evento do agente (`post_update`, artefato, pergunta) | `card-event.repository.ts:280-322` | sim, durante a execução |
| Checagem automática da PR, quando a foto da PR muda | `pull-request-sync.ts:151-172`, gravada por `card.repository.ts:358-385` | **não**: `pullRequestSnapshotChanged` compara `behindBy`, `mergeability` e `checks` (`pullRequest.ts:855-875`), e `behindBy` sobe a cada merge na base |
| Reordenar Tarefas | `card.repository.ts:426-441` | **não**: grava em todos os cards enviados, não só no arrastado |
| Sincronização do backlog, quando a spec muda ou vira órfã | `card-sync.ts:339-348`, `:581-593` (sem mudança, não grava: `:573-580`) | **não** |
| Fim de um ciclo | `card.repository.ts:619-637` | **não** |
| Limpeza da capa pela retenção | `card.repository.ts:318-331` | **não**, e só em Concluído e Descartados |

Um card esquecido em Aguardando PR ganha `updatedAt` novo toda vez que outra PR entra na `main`. Num board ativo ele nunca chegaria a 3 dias, e o sinal de pronto da spec falharia.

O contrário também acontece. Há eventos que não tocam no card: comentário de pessoa (`appendComment`, `card-event.repository.ts:233-255`), edição de comentário (`:257-267`) e revisão de decisão de ciclo (`:518-581`).

O polling não grava nada no card: a leitura responde pela revisão do board, e a marca da checagem de PR (`pullRequestCheckedAt`) não mexe em `updatedAt` (`card.repository.ts:201-243`).

### 2.2 Regra: o instante mais recente entre os que marcam andamento

O DTO já traz os instantes certos, espalhados. O último movimento é o maior entre:

| Campo | O que marca |
|-------|-------------|
| `createdAt` | nascimento do card |
| `movedAt` | entrada na coluna e todo disparo de etapa, inclusive o que segue uma resposta, os automáticos da PR e a reabertura |
| `lastRun.finishedAt` | fim da última execução: sucesso, falha, parada por pessoa |
| `activeRun.startedAt` e `activeRun.claimedAt` | início da execução em curso, inclusive nova tentativa |
| `pullRequest.openedAt` | abertura ou adoção da PR |

Todos correspondem a algo que aconteceu com o card, então a regra cumpre o sinal de pronto: card sem evento há 3 dias não tem nenhum desses instantes dentro da janela e aparece. Não é preciso mudar API nem SDK.

O que a regra não enxerga, de propósito: comentário de pessoa, pendência de infraestrutura marcada, review e push feitos direto no GitHub. Um card nessas condições continua na lista. Comentar num card parado não o faz andar, e a lista é um lembrete passivo.

### 2.3 Que cards entram

| Situação | Entra? | Motivo |
|----------|--------|--------|
| Rascunhos (`lane: "drafts"`) | sim | trabalho começado que espera resposta, aprovação ou nova rodada |
| Etapas (`lane: "stage"`), inclusive etapa que saiu do `board.yml` | sim | é o "meio do quadro" da spec |
| Tarefas (`lane: "tasks"`), prontas ou não, inclusive órfãs | não | fila de prioridade: o card espera a vez, e o quadro já tem a ordem e a coluna "Não prontas" |
| Concluído e Descartados | não | fim do fluxo |
| Na fila há dias (sem vaga, board pausado, limite do Claude) | sim | ninguém pegou, e isso é estar parado |
| Rodando | só se a execução começou há mais tempo que o limite | o teto de uma etapa é 240 min (`boardConfig.ts:14`), então na prática não aparece; se aparecer, a execução travou |
| Órfão que já está numa etapa | sim | segue a regra da etapa |

### 2.4 Fronteira dos dias e relógio

- Dia é um bloco de 24 h corridas. Entra o card com `agora - último movimento >= dias × 86.400.000 ms`; com exatamente 72 h, entra. O número mostrado é o piso da divisão, então quem está na lista de 3 dias sempre mostra "há 3 dias" ou mais. Dia de calendário exigiria fuso e faria um card de sexta às 23h contar 3 dias na segunda à 0h, com 49 h.
- O relógio é o do navegador, por `useNow` (`apps/app/shared/hooks/useNow.ts`), relido a cada hora. Diferença de minutos entre navegador e servidor não muda uma conta em dias. Instante no futuro dá diferença negativa e fica fora.
- Hidratação: a seção não é pré-carregada no servidor (seção 5.2), então o HTML do servidor traz o esqueleto e nenhum texto depende da hora.

### 2.5 Dados existentes

Nada a migrar. Card antigo sem `activeRun`, `lastRun` ou `movedAt` cai no `createdAt`.

## 3. Contrato `@repo/kanban-contract`

Arquivo novo `src/stalledCards.ts`, exportado por `src/index.ts`. Função pura, sem dependência nova. SDK: N/A.

## 4. API

N/A. Nenhuma rota, consulta, schema, repositório ou `error.code` novo.

## 5. Front-end

### 5.1 Tela

`Tela Números · o que está parado agora · estados: carregando, vazio, erro, cheio`

A seção entra em `MetricsBody` (`BoardMetricsClient.tsx:52-109`) depois do `FlowMetricsSummary` e antes do `FlowDeliveries`: os números do período continuam no topo, e o que pede ação vem logo abaixo.

- **Cabeçalho**: `h2` "Cards sem movimento", descrição de uma linha e, à direita, um `ToggleGroup` com 1, 3, 7 e 14 dias, com as mesmas classes de `FlowMetricsPeriodToggle.tsx:32-47` mais `max-md:h-11` / `max-md:h-10 max-md:px-3`, que o `BoardListView` já usa para o toque no celular.
- **Linha de resumo** (`role="status"`): "4 cards sem movimento há 3 dias ou mais.", o texto de vazio ou o de carregando. Trocar o limite atualiza essa linha e o leitor de tela anuncia o resultado.
- **Carregando**: três `Skeleton` com `aria-hidden` abaixo da linha de resumo.
- **Vazio**: só a linha de resumo, "Nenhum card sem movimento há 3 dias ou mais.", sem caixa.
- **Erro só dos cards**: `LoadErrorState` dentro da seção, com o texto de `handleClientError(new FormattedError(error, locale))`. O resto da página não muda, porque o erro dos cards não entra no `loadError` do `Container`. Se já havia cards na tela e uma releitura falhou, a lista fica. Cota esgotada leva para `/unavailable`, como em qualquer chamada.
- **Cheio**: um bloco por grupo, com `h3` (rótulo e "2 cards") e uma lista `ul` com bordas no molde de `FlowDeliveries.tsx:85-93`. Cada linha tem o título em link, o nome da coluna e "há 5 dias" num `<time dateTime>` com a data completa em `title`. No celular a coluna e o tempo descem para baixo do título; título longo quebra (`break-words`).
- **Lista longa**: sem corte e sem paginação. Com Tarefas e Concluído fora, o tamanho é o trabalho em andamento, e esconder parte contraria o motivo da tela.

Se as métricas falharem, a página inteira mostra o erro de hoje e a seção não aparece. Separar os dois carregamentos mudaria o `Container` da página, sem ganho para este corte.

Direção visual: nenhum token, cor, fonte ou movimento novo; a seção usa as peças que a página já tem. Não houve busca de referência na Uizze.

### 5.2 Carregamento e custo

`page.tsx` não muda e os cards **não** são pré-carregados no servidor. Trocar o período usa `router.replace` e roda o servidor da página de novo; com pré-carga, cada troca leria todos os cards outra vez. Sem ela, `useListBoardCards` reaproveita o cache e o cursor de quem veio do quadro.

O hook passa a devolver `isPending`. Ele já devolve `data ?? []` (`useListBoardCards.tsx:85`), e o `isLoading` do React Query é falso enquanto a query está desligada ou pausada (`useAuthorizedQuery` espera a sessão). Sem `isPending`, a seção mostraria "Nenhum card" antes da primeira leitura.

Leituras no Firestore, lidas no código e não medidas. N = cards vivos do board, incluindo Concluído e Descartados:

| Situação | Leituras a mais na página |
|----------|---------------------------|
| Vindo do quadro há menos de 60 s | 0 (`staleTime` global, `QueryProvider.tsx:25`) |
| Vindo do quadro depois disso, nada mudou | documento do board, mais as execuções ativas se houver |
| Idem, com mudança | o acima, mais os cards alterados |
| Abrindo a página direto | N, mais o documento do board e as execuções ativas |
| Trocar o limite de dias | 0, sem requisição |
| Trocar o período | 0 de card dentro de 60 s |
| Página aberta com etapa rodando | uma leitura por diferença a cada 15 s, como no quadro |
| Página aberta sem etapa rodando | 0 |

O polling é o do hook (`hasActiveRun.ts:42-44`): só existe com card na fila ou rodando, e para com a janela sem foco ou após 5 min sem interação. O pior caso é abrir a página direto num board grande, com o mesmo custo de abrir o quadro.

### 5.3 Limite na URL

- Parâmetro `?stalled=`, ao lado de `?period=`. Aceita `1`, `3`, `7` e `14`. Ausente, vazio, texto ou número fora da lista vira 3. Ao escolher 3, o parâmetro sai da URL.
- A troca usa `window.history.replaceState`, como o filtro do quadro (`BoardClient.tsx:498-503`): `useSearchParams` acompanha, sem ida ao servidor.
- A troca de período hoje monta `${pathname}?period=${next}` (`BoardMetricsClient.tsx:160-167`) e apagaria `stalled`. Passa a usar o mesmo helper, que reescreve um parâmetro e mantém os outros. O `router.replace` do período continua.

### 5.4 Grupos

`groupStalledCards` fica no app, porque decide apresentação, e usa só regras do contrato. A primeira condição que casar vence:

| Ordem na tela | Grupo | Condição | Rótulo |
|---------------|-------|----------|--------|
| 1 | `failed` | `displayCardState` é `failed`, ou rascunho com `draftStatus` `failed` | `board.card.states.failed`: "Falhou" |
| 2 | `waiting_input` | `displayCardState` é `waiting_input` | `states.waiting_input`: "Aguardando você" |
| 3 | `approval` | `isAwaitingApproval` ou `canApproveSpec` | novo: "Aguardando aprovação" |
| 4 | `pull_request` | parado (`idle`) com PR aberta; testado antes de `approval` | `turn.pullRequestOpen`: "PR aberta" |
| 5 | `queued` | estado `queued` | `states.queued`: "Na fila" |
| 6 | `running` | estado `running` | `states.running`: "Rodando" |
| 7 | `idle` | o resto | `states.idle`: "Parado" |

- Card em Aguardando PR com falha fica em "Falhou", igual ao selo do card no quadro (`cardTurnStatus.ts:74-98`).
- PR pronta para merge também fica em "PR aberta"; o quadro a mostra como "Sua vez". Aqui o que importa é a PR estar aberta há dias.
- Rascunho que pediu resposta sem deixar pergunta conta como falha, como em `draftStatus` (`specAuthoring.ts:88-105`).
- Grupo vazio não aparece. Dentro do grupo, o mais antigo vem primeiro.
- Nome da coluna: `stageColumnName` (`stageColumnName.ts:5-16`) e, sem resultado, `columns.removedStage` ("Etapa removida").

### 5.5 Abrir o card

`Link` comum para `COMMON_ROUTES(...).boards.card(boardId, slug).url`, como `FlowDeliveries` faz nesta mesma página. O painel sobreposto (`useOpenDetail`) troca a URL pela do card enquanto está aberto; atrás dele a página perderia `?period=` e `?stalled=` e releria as métricas do período padrão. Com o link comum, Voltar devolve a página com os dois parâmetros.

## 6. Autorização e segurança

- Mesmo endpoint e mesmo guard do quadro. Nenhum dado novo exposto, nenhum id vindo da pessoa.
- O parâmetro da URL só serve para comparar com a lista fechada de limites; não vai para a API nem para o HTML.
- Título de card é renderizado como texto pelo React.

## 7. Testes

Todos em Vitest, sem emulador nem app servindo.

| Nível | Arquivo | Casos |
|-------|---------|-------|
| Função pura | `packages/kanban-contract/__tests__/stalledCards.test.ts` (novo) | 72 h exatas entram com `days: 3`; 72 h menos 1 ms ficam fora; `updatedAt` recente não tira o card da lista; `lastRun.finishedAt`, `activeRun.claimedAt` e `pullRequest.openedAt` recentes tiram; `movedAt` nulo cai no `createdAt`; `tasks`, `done` e `discarded` ficam fora; `drafts` entra; na fila há 4 dias entra; instante futuro e data inválida ficam fora; mais antigo primeiro; lista de entrada não é alterada; `isStalledDays` aceita 1, 3, 7 e 14 e recusa 0, 2, -3, `NaN` e `"3"` |
| Função pura | `apps/app/__tests__/stalledCardGroups.test.ts` (novo) | um card por grupo da seção 5.4; falha com PR aberta vai para `failed`; `pendingAsk` com `state: "idle"` vai para `waiting_input`; PR aberta vence aprovação; rascunho pronto vai para `approval`; rascunho `waiting_input` sem pergunta vai para `failed`; ordem dos grupos; grupo vazio some |
| Função pura | `apps/app/__tests__/withSearchParam.test.ts` (novo) | troca um parâmetro e mantém os outros; `null` remove; sem parâmetro nenhum, devolve só o caminho |
| Componente | `apps/app/__tests__/stalledCards.test.tsx` (novo, com `useListBoardCards` mockado e relógio fixo) | `isPending` mostra carregando e nunca o vazio; erro sem cards mostra a mensagem; erro com cards mantém a lista; vazio com "1 dia" e "3 dias"; singular e plural de cards; link aponta para o card; coluna removida; clicar em "7 dias" chama `onDaysChange(7)`; clicar no limite já ativo não chama |
| Componente | `apps/app/__tests__/boardMetricsClient.test.tsx` (novo, com hooks e seções filhas mockados) | `?stalled=abc` passa 3; trocar o limite chama `history.replaceState` com `period` mantido e não chama `router.replace`; trocar o período chama `router.replace` com `stalled` mantido |

## 8. O que o `/test` vai percorrer

Preparação: pilha própria do emulador, um board importado e cards gravados direto no Firestore com `createdAt`, `movedAt` e `lastRun.finishedAt` no passado. Gravação direta não sobe a revisão do board, então recarregue a página depois de gravar. Card com PR aberta passa pela checagem automática do cliente falso do GitHub; confira se ela não muda o estado semeado.

| Fluxo | Como produzir | Esperado |
|-------|---------------|----------|
| F1 Lista padrão | falha antiga, PR aberta antiga e pergunta antiga, todas com 4 dias ou mais; um card de ontem | três grupos na ordem Falhou, Aguardando você, PR aberta; o de ontem não aparece |
| F2 `updatedAt` recente | card de F1 com `updatedAt` de agora | continua na lista |
| F3 Trocar o limite | clicar em 1, 7 e 14 dias | a lista muda sem requisição de rede; a URL ganha `?stalled=` e perde ao voltar para 3 |
| F4 Conviver com o período | `?period=30`, trocar o limite, depois o período | os dois parâmetros sobrevivem às duas trocas |
| F5 URL inválida | `?stalled=2`, `?stalled=abc`, `?stalled=` | 3 dias selecionado, sem erro |
| F6 Abrir e voltar | clicar no card, usar Voltar | abre o card; volta com o mesmo limite |
| F7 Vazio | board sem card parado | uma linha de texto, sem caixa |
| F8 Carregando e erro | rede lenta e, depois, `/boards/[id]/cards` respondendo 500 | esqueleto sem passar pelo vazio; erro só na seção, com as métricas visíveis |
| F9 Temas, tamanho e teclado | light, dark, 390 px e 360 px; título longo; Tab e setas no seletor | sem rolagem horizontal, foco visível, alvo de 40 px ou mais no celular |

Fica para produção: o efeito real de um merge na base sobre `behindBy`. F2 e o teste do contrato cobrem a regra.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Card sem evento há 3 dias aparece**
  Um card em Rascunhos ou numa etapa cujo último movimento tem 72 h ou mais aparece em "Cards sem movimento" com "há 3 dias" ou o número maior. Com 72 h menos um instante, não aparece. O dia é um bloco de 24 h, sem depender do fuso.

- [ ] **Escrita que não é movimento não esconde o card**
  Um card em Aguardando PR parado há 5 dias continua na lista depois de um merge na base, que muda `behindBy` e grava `updatedAt`. O mesmo vale para sincronização do backlog e fim de ciclo.

- [ ] **Movimento de verdade tira o card da lista**
  Disparar uma etapa, terminar ou parar uma execução, mover o card ou abrir a PR zera a contagem. O card sai da lista na leitura seguinte, sem recarregar a página quando há etapa rodando.

- [ ] **Só trabalho em andamento**
  Cards em Tarefas (prontos ou não), Concluído e Descartados não aparecem, por mais antigos que sejam. Cards na fila aparecem; cards cuja etapa saiu do `board.yml` aparecem com "Etapa removida".

- [ ] **Agrupado por estado**
  Os grupos saem na ordem Falhou, Aguardando você, Aguardando aprovação, PR aberta, Na fila, Rodando, Parado, e grupo vazio não aparece. Cada card está em um grupo só. Card com falha e PR aberta fica em Falhou.

- [ ] **O mais antigo primeiro**
  Dentro do grupo, o card parado há mais tempo vem no topo. Cada linha mostra título, coluna e há quantos dias está parado.

- [ ] **Limite configurável na tela**
  O seletor oferece 1, 3, 7 e 14 dias e começa em 3. Trocar atualiza lista e resumo sem requisição à API. Clicar na opção já ativa não muda nada.

- [ ] **Limite na URL, junto do período**
  `?stalled=7` abre com 7 dias selecionado. Trocar o limite mantém `period`, e trocar o período mantém `stalled`. Valor ausente, vazio, texto ou fora da lista vira 3 dias, sem erro.

- [ ] **Atalho para o card**
  O título abre a página do card. Voltar devolve a página Números com o limite e o período que estavam escolhidos.

- [ ] **Carregando nunca parece vazio**
  Antes da primeira resposta, a seção mostra o texto de carregando e o esqueleto. "Nenhum card sem movimento" só aparece depois que os cards foram lidos.

- [ ] **Erro dos cards não derruba as métricas**
  Se `/boards/[id]/cards` falhar, a mensagem traduzida aparece dentro da seção e o resto da página continua. Se a falha for numa releitura, a lista que já estava na tela fica. `FIRESTORE_QUOTA_EXCEEDED` leva para `/unavailable`.

- [ ] **Vazio**
  Sem card parado, a seção mostra "Nenhum card sem movimento há 3 dias ou mais." (ou "há 1 dia ou mais"). Vale também para board sem nenhum card.

- [ ] **Só leitura**
  A seção não tem botão de ação, não envia aviso e não grava nada. Quem tem papel de leitura vê a mesma lista.

- [ ] **Tema, tamanho e acessibilidade**
  Light e dark legíveis; em 360 px, sem rolagem horizontal e com título longo quebrando linha. O seletor tem nome acessível, os grupos são `h3` sob o `h2` da seção, e o resumo é anunciado quando o limite muda.

## 10. Blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/stalledCards.ts (novo; exportar em src/index.ts)
import type { CardLane } from "./boardLanes";
import type { CardActiveRun, CardLastRun } from "./run";

const ONE_DAY = 1;
const THREE_DAYS = 3;
const ONE_WEEK = 7;
const TWO_WEEKS = 14;
export const STALLED_DAYS = [ONE_DAY, THREE_DAYS, ONE_WEEK, TWO_WEEKS] as const;
export type StalledDays = (typeof STALLED_DAYS)[number];
export const DEFAULT_STALLED_DAYS: StalledDays = THREE_DAYS;

export function isStalledDays(value: unknown): value is StalledDays {
    return STALLED_DAYS.some((days) => days === value);
}

const DAY_MS = 86_400_000;
const LANES_IN_PROGRESS: ReadonlySet<CardLane> = new Set(["drafts", "stage"]);

export type StalledCardInput = {
    lane: CardLane;
    createdAt: string;
    movedAt: string | null;
    lastRun: Pick<CardLastRun, "finishedAt"> | null;
    activeRun?: Pick<CardActiveRun, "claimedAt" | "startedAt"> | null;
    pullRequest: { openedAt: string } | null;
};

export type StalledCard<Card extends StalledCardInput> = {
    card: Card;
    lastMovementAt: string;
    /** Whole 24-hour days since the last movement. */
    days: number;
};

/**
 * `updatedAt` is left out on purpose: a merge on the base branch, a backlog sync and the end
 * of a cycle write it on cards nobody touched, so a forgotten card would look active.
 */
function lastMovementMs(card: StalledCardInput): number {
    const instants = [
        card.createdAt,
        card.movedAt,
        card.lastRun?.finishedAt,
        card.activeRun?.startedAt,
        card.activeRun?.claimedAt,
        card.pullRequest?.openedAt,
    ]
        .map((instant) => (instant ? Date.parse(instant) : Number.NaN))
        .filter(Number.isFinite);
    return Math.max(...instants);
}

/** Drafts and stage cards that have not moved for `days` or more, longest first. */
export function stalledCards<Card extends StalledCardInput>(
    cards: readonly Card[],
    now: Date,
    days: number
): StalledCard<Card>[] {
    return cards
        .filter((card) => LANES_IN_PROGRESS.has(card.lane))
        .map((card) => ({ card, at: lastMovementMs(card) }))
        .filter(
            ({ at }) =>
                Number.isFinite(at) && now.getTime() - at >= days * DAY_MS
        )
        .sort((left, right) => left.at - right.at)
        .map(({ card, at }) => ({
            card,
            lastMovementAt: new Date(at).toISOString(),
            days: Math.floor((now.getTime() - at) / DAY_MS),
        }));
}
```

`CardDTO` atende `StalledCardInput` sem adaptação.

### 10.2 App: arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/stalledCardGroups.ts               novo
  (components)/StalledCards.tsx                   novo
  (components)/withSearchParam.ts                 novo
  (hooks)/useListBoardCards.tsx                   editado (isPending)
  (pages)/[id]/metrics/BoardMetricsClient.tsx     editado
```

`metrics/page.tsx`, `metrics/loading.tsx` e `queryKeys.ts` não mudam.

### 10.3 Agrupamento e URL

```ts
// (components)/stalledCardGroups.ts
export const STALLED_GROUPS = [
    "failed",
    "waiting_input",
    "approval",
    "pull_request",
    "queued",
    "running",
    "idle",
] as const;
export type StalledGroupKey = (typeof STALLED_GROUPS)[number];
export type StalledGroup = {
    key: StalledGroupKey;
    items: StalledCard<CardDTO>[];
};

function groupOf(card: CardDTO): StalledGroupKey {
    if (card.lane === "drafts" && draftStatus(card) === "failed") {
        return "failed";
    }
    const state = displayCardState(card);
    if (state === "idle" && card.pullRequest?.state === "open") {
        return "pull_request";
    }
    if (isAwaitingApproval(card) || canApproveSpec(card)) {
        return "approval";
    }
    return state;
}

/** The stalled cards split by state, the ones that need a person first, empty groups left out. */
export function groupStalledCards(
    cards: readonly CardDTO[],
    now: Date,
    days: StalledDays
): StalledGroup[] {
    const stalled = stalledCards(cards, now, days);
    return STALLED_GROUPS.map((key) => ({
        key,
        items: stalled.filter(({ card }) => groupOf(card) === key),
    })).filter((group) => group.items.length > 0);
}

export function stalledGroupLabel(
    key: StalledGroupKey,
    boardsDictionary: BoardsDictionary
): string {
    const cardCopy = boardsDictionary.board.card;
    if (key === "approval") {
        return boardsDictionary.metrics.stalled.approval;
    }
    return key === "pull_request"
        ? cardCopy.turn.pullRequestOpen
        : cardCopy.states[key];
}
```

```ts
// (components)/withSearchParam.ts
/** Rewrites one query param, or drops it with `null`; every other param stays as it was. */
export function withSearchParam(
    pathname: string,
    params: Pick<URLSearchParams, "toString">,
    key: string,
    value: string | null
): string {
    const next = new URLSearchParams(params.toString());
    if (value === null) {
        next.delete(key);
    } else {
        next.set(key, value);
    }
    const query = next.toString();
    return query === "" ? pathname : `${pathname}?${query}`;
}
```

### 10.4 Componente (esqueleto)

```tsx
// (components)/StalledCards.tsx
"use client";

const CLOCK_TICK_MS = 3_600_000;

type StalledCardsProps = {
    boardId: string;
    config: Pick<BoardConfig, "stages">;
    days: StalledDays;
    onDaysChange: (days: StalledDays) => void;
    boardsDictionary: BoardsDictionary;
};

export function StalledCards({ boardId, config, days, onDaysChange, boardsDictionary }: StalledCardsProps) {
    const { data: cards, isPending, error } = useListBoardCards(boardId);
    const now = useNow(CLOCK_TICK_MS);
    const groups = useMemo(
        () => groupStalledCards(cards, new Date(now), days),
        [cards, now, days]
    );
    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    const failedToLoad = Boolean(error) && cards.length === 0;
    // <section aria-labelledby> com useId
    //   h2 + descrição | ToggleGroup (STALLED_DAYS, rótulo dayCount(n))
    //   !failedToLoad → <p role="status">: isPending ? copy.loading : total === 0 ? copy.empty : copy.total
    //   isPending     → três <Skeleton aria-hidden className="h-11 w-full" />
    //   failedToLoad  → <LoadErrorState message={handleClientError(new FormattedError(error, locale))} />
    //   groups        → h3 (stalledGroupLabel + columns.countOne/countOther) + ul de linhas
}
```

- `dayCount(n)` devolve `copy.dayOne` ou `copy.dayOther` e serve ao seletor, ao resumo e às linhas.
- O `onValueChange` só chama `onDaysChange` quando `isStalledDays(Number(next))`. O `ToggleGroup` manda string vazia ao clicar na opção ativa.

### 10.5 Edições

```diff
 // (hooks)/useListBoardCards.tsx
-    const { data, isLoading, error, refetch, isFetching } = useAuthorizedQuery({
+    const { data, isLoading, isPending, error, refetch, isFetching } =
+        useAuthorizedQuery({
 ...
-    return { data: data ?? [], isLoading, error, refetch, isFetching };
+    return {
+        data: data ?? [],
+        isLoading,
+        isPending,
+        error,
+        refetch,
+        isFetching,
+    };
```

```diff
 // (pages)/[id]/metrics/BoardMetricsClient.tsx
+const PERIOD_PARAM = "period";
+const STALLED_PARAM = "stalled";
 ...
-    const requestedPeriod = Number(searchParams.get("period"));
+    const requestedPeriod = Number(searchParams.get(PERIOD_PARAM));
+    const requestedDays = Number(searchParams.get(STALLED_PARAM));
+    const stalledDays = isStalledDays(requestedDays)
+        ? requestedDays
+        : DEFAULT_STALLED_DAYS;
+    const changeStalledDays = (next: StalledDays) =>
+        window.history.replaceState(
+            null,
+            "",
+            withSearchParam(
+                pathname,
+                searchParams,
+                STALLED_PARAM,
+                next === DEFAULT_STALLED_DAYS ? null : String(next)
+            )
+        );
 ...
                                 onChange={(next) =>
                                     router.replace(
-                                        `${pathname}?period=${next}`,
+                                        withSearchParam(
+                                            pathname,
+                                            searchParams,
+                                            PERIOD_PARAM,
+                                            String(next)
+                                        ),
                                         { scroll: false }
                                     )
                                 }
 ...
-                <MetricsBody board={board} metrics={metrics} />
+                <MetricsBody
+                    board={board}
+                    metrics={metrics}
+                    onStalledDaysChange={changeStalledDays}
+                    stalledDays={stalledDays}
+                />
```

Em `MetricsBody`, `<StalledCards boardId={board.id} config={board.config} days={stalledDays} onDaysChange={onStalledDaysChange} … />` entra entre `FlowMetricsSummary` e `FlowDeliveries`.

### 10.6 i18n

```ts
// packages/internationalization/translations/apps/app/pages/common/boards.ts, dentro de metrics
stalled: {
    title: "Cards sem movimento",
    description:
        "O que está parado agora em Rascunhos e nas etapas. O período acima não muda esta lista.",
    limit: "Mínimo de dias sem movimento",
    dayOne: "1 dia",
    dayOther: "{count} dias",
    total: "{cards} sem movimento há {limit} ou mais.",
    empty: "Nenhum card sem movimento há {limit} ou mais.",
    loading: "Carregando os cards…",
    since: "há {days}",
    approval: "Aguardando aprovação",
},
```

`{cards}` recebe `board.columns.countOne` ou `countOther`; `{limit}` e `{days}` recebem `dayOne` ou `dayOther`. O título não usa "parados" porque "Parado" já é o nome de um dos grupos. Nenhuma entrada nova em `apiErrors`.

### 10.7 Documentação

`docs/board/SCREENS.md:67`, linha "Números do fluxo": citar a seção "Cards sem movimento" e acrescentar `board-health-view` na coluna de specs.

### 10.8 Ordem de implementação e de commit

1. `feat(kanban-contract)`: `stalledCards.ts`, export e teste.
2. `feat(app)`: `withSearchParam` e a troca de período que mantém os outros parâmetros, com teste.
3. `feat(internationalization)`: bloco `metrics.stalled`. Vem antes da seção porque os tipos do dicionário saem daqui.
4. `feat(app)`: `stalledCardGroups`, `StalledCards`, `isPending` no hook, ligação na página e testes.
5. `docs(board)`: linha em `SCREENS.md`.
6. `docs(features)`: `docs/features/board-health-view/`.

### 10.9 Env

Nenhuma.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | "Sem movimento" é o maior instante entre `createdAt`, `movedAt`, fim da última execução, início da atual e abertura da PR. `updatedAt` fica de fora: um merge na base, a sincronização do backlog e o fim de um ciclo gravam nele, e um card esquecido em Aguardando PR pareceria ativo. Comentário, review e push no GitHub não contam como movimento. | `spec` | sim |
| D2 | Entram só Rascunhos e etapas. Tarefas fica fora, mesmo com card antigo, porque é fila de prioridade e o quadro já mostra a ordem e os não prontos; a spec fala do card que "some no meio do quadro". Concluído e Descartados são fim de fluxo. A spec não diz isso de forma explícita. | `least_impact` | sim |
| D3 | Grupos na ordem Falhou, Aguardando você, Aguardando aprovação, PR aberta, Na fila, Rodando, Parado, com os rótulos do quadro; só "Aguardando aprovação" é texto novo. Falha com PR aberta conta em Falhou, como no selo do card. A coluna aparece na linha. | `repo_pattern` | sim |
| D4 | O limite é um seletor com 1, 3, 7 e 14 dias, no molde do seletor de período, em vez de campo numérico livre. O padrão é 3, como a spec recomenda. | `repo_pattern` | sim |
| D5 | O limite fica na URL em `?stalled=`, ao lado de `?period=`, sem gravar preferência. Valor inválido vira 3 e o padrão não aparece na URL. A troca de período passa a manter os outros parâmetros. | `repo_pattern` | não |
| D6 | Dia é um bloco de 24 h: com 72 h exatas o card entra e mostra "há 3 dias". Dispensa fuso e mantém o texto coerente com o filtro. O relógio é o do navegador, relido a cada hora. | `least_impact` | não |
| D7 | Os cards não são pré-carregados no servidor, ao contrário do quadro. Trocar o período roda o servidor da página de novo, e a pré-carga leria todos os cards a cada troca. A seção mostra um esqueleto na primeira leitura. | `least_impact` | não |
| D8 | O card abre em página inteira, por link comum, como nas entregas da mesma página, mesmo para quem prefere o painel lateral. O painel troca a URL e apagaria o período e o limite da tela de trás. | `repo_pattern` | sim |
| D9 | A seção se chama "Cards sem movimento" e fica entre o resumo e as entregas do período. "Cards parados" repetiria "Parado", nome de um dos grupos. | `least_impact` | sim |
| D10 | Erro ao ler os cards aparece só na seção; se já havia lista na tela, ela fica. Erro nas métricas continua derrubando a página inteira, como hoje. | `least_impact` | sim |
| D11 | Lista sem corte nem paginação. Sem Tarefas e Concluído, o tamanho é o trabalho em andamento, e esconder parte anularia o motivo da tela. | `least_impact` | sim |
| D12 | O agrupamento fica no app e só `stalledCards` vai para o contrato, como a tabela da spec define. O dicionário e `SCREENS.md` entram no diff, embora a spec não os liste. | `spec` | não |

### Pendências de infraestrutura

Nenhuma.

## 12. Riscos

- **R1 Execução automática conta como movimento.** Com `autoResolveConflicts` ou `onChecksFailed` ligados, o board roda um comando sozinho na PR, e isso zera a contagem. É um evento do card, então segue a spec, mas uma PR esquecida que entra em conflito toda semana pode não chegar a 7 dias.
- **R2 Movimento fora do board não conta.** PR com review de ontem e parada no board há 5 dias aparece na lista. Se incomodar, `pullRequest.reviews[].at` já está no DTO.
- **R3 Custo em board grande.** Abrir a página direto lê todos os cards vivos, incluindo Concluído e Descartados, como o quadro. O número de cards concluídos só cresce; a redução dessa leitura vale para as duas telas e está fora desta spec.
- **R4 Campo novo de andamento.** Se o card ganhar outro instante que marque andamento, `lastMovementMs` precisa conhecê-lo; sem isso o card aparece como parado antes da hora.
- **Reverter** é desfazer os commits. Nada é gravado.

## 13. Conferido na análise

Lido no código de `origin/main`: tudo que tem `arquivo:linha` acima, mais o custo de leitura. Medido: o contrato (10.1) e o agrupamento (10.3) compilaram com `tsc --strict` contra os tipos de `origin/main`, numa cópia fora do repositório, e uma lista de 15 cards devolveu os grupos esperados, com os casos de 72 h exatas, 72 h menos 1 ms, data futura, data inválida e raias excluídas. A interface, o tema, a rede e o Firestore não foram executados; ficam para o `/test`.

Referências não lidas: nenhuma. A spec só aponta para [`flow-metrics`](../../flow-metrics/spec.md).
