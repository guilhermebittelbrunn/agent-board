# Plano: Aviso de sobreposição ao criar uma spec

- **Slug:** `spec-overlap-warning`
- **Spec:** [`specs/features/spec-overlap-warning.md`](../../../../specs/features/spec-overlap-warning.md) (aprovada no board; o corte de MVP não se rediscute)
- **Branch:** `feat/spec-overlap-warning` (do board)
- **Execução:** modo board dentro de um ciclo; as decisões estão na [seção 11](#11-decisões-tomadas-sem-você)
- **Base lida:** `origin/main` em `e793f5d9`. A branch está atrás dela, e o `/develop` faz o merge antes de codar. Todas as linhas citadas são dessa versão. O `git merge-tree` entre as duas não acusou conflito.

`B/` abrevia `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

---

# Etapa 1: Análise

## 1. Contexto da tarefa

Quem escreve um pedido em "Nova tarefa" não sabe se o board já tem um card para aquilo. A descoberta recusa
proposta repetida, mas o texto digitado por uma pessoa vai direto para a escrita (`B/(components)/NewSpecDialog.tsx:252-270`).
A duplicata gasta uma etapa de agente e pode gerar duas PRs nos mesmos arquivos.

**Objetivo:** enquanto a pessoa escreve, o diálogo lista até três cards parecidos, com a coluna de cada um e um
link que abre em nova aba. Criar continua possível.

**Corte de MVP (da spec):**

1. Comparação por termos do título e do pedido contra os cards do board.
2. Até três parecidos no diálogo, com link; o botão "Criar" não muda.
3. Função pura em `@repo/kanban-contract`, testada.

**Fora de escopo:** embeddings, busca semântica, bloquear a criação, comparar com propostas de descoberta ainda
não aceitas, checar do lado da API.

### 1.1 Um campo só, sem título

O diálogo tem apenas `text` (`NewSpecDialog.tsx:87-90`). O título do card nasce na API com a primeira linha do
pedido, até 140 caracteres (`apps/api/(shared)/lib/spec-draft.ts:77-86`), e depois é trocado pelo título que o
agente escreve na spec. "Digitar o título de um card existente" quer dizer digitá-lo nesse campo.

### 1.2 Os cards já cobrem as specs

O sync cria um card para toda spec do índice, pronta ou não (`apps/api/(shared)/lib/card-sync.ts:405-439` e
`:449-496`). Spec já entregue nasce em Concluído (`packages/kanban-contract/src/boardLanes.ts`, `backlogPlacement`).
Por isso, comparar com os cards cobre "cards e specs" sem ler o repositório. A exceção são os arquivos que o sync
pulou, que não têm card nem link, e o board já os mostra em outro aviso.

A listagem devolve todos os cards não apagados do board (`apps/api/(shared)/repositories/card.repository.ts:172-176`),
com `request.text` inteiro (`apps/api/(shared)/mappers/card.mapper.ts:286-311`). Card de spec do repositório tem
`request: null`; nele só o título conta.

## 2. Apps impactados

| Área | Impacto |
|------|---------|
| `packages/kanban-contract` | `findSimilarSpecs` num módulo novo; `normalizeTitle` passa a ser exportada |
| `packages/sdk` | Nada. `CardDTO` já traz `title`, `slug`, `lane`, `ready`, `stageKey` e `request` (`packages/sdk/src/types/board/card.ts:106-160`) |
| `apps/api` | Nada. Sem rota, guard ou `error.code` novo |
| `apps/app` | Componente `SimilarSpecs` dentro do `NewSpecDialog`; `CardBaseChecksFailure` informa o card de origem |
| `packages/internationalization` | Bloco `drafts.newSpec.similar` |
| `docs/board/SCREENS.md` | Uma citação na linha "Nova spec" (`:63`) |

Papel no board: só quem dispara etapas abre o diálogo (`B/(pages)/[id]/BoardClient.tsx:689`), e essa pessoa já lê
todos os cards. A lista não mostra nada que ela não veja no quadro.

## 3. Dados, contrato do SDK, API e segurança

- **Firestore:** N/A. Nenhum campo, coleção, índice ou regra.
- **SDK e API:** N/A, pelos motivos da seção 2.
- **Autorização:** a leitura dos cards continua em `requireBoardApi("view")` (`apps/api/app/(routes)/boards/[id]/cards/route.ts:20`).
- **Segurança:** o título do card é renderizado como texto. O link vem de `COMMON_ROUTES`, que codifica board e slug (`apps/app/app/[locale]/(authenticated)/(common)/paths.ts:34-39`).
- **Variável de ambiente:** nenhuma.

## 4. De onde vêm os cards

`SimilarSpecs` chama `useListBoardCards(board.id)` e só existe com o diálogo aberto, porque o Radix desmonta o
conteúdo fechado. `BoardSearchDialog.tsx:104-122` faz o mesmo, com essa mesma justificativa.

- **No quadro**, o `BoardClient` já observa a mesma query (`BoardClient.tsx:459`). O `staleTime` do app é de 60 s
  (`apps/app/shared/providers/QueryProvider.tsx`). Abrir o diálogo com dado mais novo que isso não faz
  requisição; com dado mais velho, faz uma leitura por cursor, que volta vazia quando nada mudou.
- **No detalhe do card**, a query também já está em uso: `CardColumnNav.tsx:105` é montado na página
  (`CardDetailClient.tsx:710`) e na janela (`DetailOverlay.tsx:85`).
- **Polling:** cada observador do React Query tem o próprio intervalo. Com execução ativa e o diálogo aberto, pode
  haver até uma leitura a mais a cada 15 s (`hasActiveRun.ts`, `ACTIVE_RUN_REFETCH_MS`). Passar `cards` por prop
  evitaria isso no quadro, mas exigiria mudar três componentes e pôr o hook no `CardBaseChecksFailure`, onde ele
  ficaria ligado com o diálogo fechado.

Enquanto os cards carregam ou se a leitura falha, o hook devolve lista vazia e o aviso não aparece. O diálogo não
mostra erro dessa leitura nem espera por ela.

## 5. O algoritmo

### 5.1 Regra

1. Pegue os primeiros 140 caracteres do texto, sem espaço no começo. É o tamanho máximo de um título
   (`PROPOSAL_TITLE_MAX`, `packages/kanban-contract/src/discovery.ts:53`). O mesmo corte vale para o pedido guardado no card.
2. Normalize com `normalizeTitle` (`discovery.ts:134-141`): sem acento, minúsculas, pontuação vira `-`.
3. Se o resultado é igual ao título normalizado de um card, ele entra com a pontuação mais alta.
4. Senão, separe os termos: descarte palavra com menos de três letras e as de uma lista curta de palavras vazias do
   português; fique com as cinco primeiras letras de cada uma. O prefixo junta "notificação" com "notificações" e
   "agenda" com "agendar".
5. Dois conjuntos são parecidos quando o menor tem pelo menos dois termos, compartilham três (ou dois, se o menor só tem
   dois) e isso é pelo menos metade do menor. A pontuação é a fração do conjunto menor.
6. A pontuação do card é a maior entre pedido × título e pedido × pedido. Ordene da maior para a menor; empate fica
   na ordem da lista do board. Corte em três.

**Pedido longo contra título curto.** Dividir pelo conjunto menor resolve a assimetria: os termos que o pedido tem a
mais não derrubam a pontuação. O corte em 140 caracteres impede o efeito contrário, um texto de 10.000
caracteres que contém qualquer título por acaso.

**Card nascido de proposta.** O `request.text` dele é a spec inteira, com frontmatter
(`apps/api/(shared)/lib/discovery/discovery-accept.ts:86`). O começo desse texto é igual em todas as propostas, então a
comparação usa só o título, que a proposta já traz pronto.

**Título curto:**

| Termos úteis no título | O que acontece |
|------------------------|----------------|
| 0 ou 1 ("CI da PR", "Notificações") | O card aparece com o título inteiro digitado, sem importar caixa, acento ou pontuação. Digitar mais texto depois dele tira o card da lista. |
| 2 ("Agenda de ciclos", "Login com GitHub") | Aparece com os dois termos, em qualquer ordem |
| 3 | Precisa dos três |
| 4 ou mais | Três bastam até seis termos; acima disso, metade |

### 5.2 Calibração

Script descartável, rodado em pasta temporária e apagado, sobre as 86 specs de `origin/main`
(`specs/features/*.md` e `docs/features/*/spec.md`). Os pedidos foram escritos à mão:

- **lote 1**, 32 frases curtas sobre specs existentes, e **lote 2**, 25 pedidos mais soltos;
- **novos**, 30 pedidos que nenhuma spec cobre;
- **conferência**, 15 pedidos existentes e 15 novos, escritos depois de a regra estar fixada.

| Medida | Cards só com título | Cards com pedido longo (resumo + problema da spec) |
|--------|---------------------|-----------------------------------------------------|
| Título inteiro digitado acha o card | 86 de 86, sempre em primeiro | 86 de 86 |
| Outros cards junto do título digitado | 4, em 4 títulos | 22, em 17 títulos |
| Lote 1 acha o card | 28 de 32 (1 card a mais) | 30 de 32 (5 a mais) |
| Lote 2 acha o card | 21 de 25 (1 a mais) | 21 de 25 (2 a mais) |
| Conferência acha o card | 11 de 15 (2 a mais, num pedido só) | 11 de 15 (2 a mais) |
| Pedidos novos com aviso falso | 0 de 45 | 4 de 45 |
| Prefixos dos pedidos novos com aviso falso | 0 de 283 | 13 de 283 |
| Spec inteira colada acha o card | 86 de 86 (6 a mais) | 86 de 86 (6 a mais) |
| Resumo da spec ("O quê") acha o card | 41 de 86 (18 a mais) | não vale: o texto está no próprio card |

O card aparece depois de três palavras do título na mediana, quatro no percentil 90 e seis no pior caso. Dos quatro
"outros cards" da segunda linha, os quatro são pares do mesmo assunto, como "Escolher modelo e esforço ao disparar"
e "Escolher onde a etapa roda no disparo".

O que cada parte da regra compra, com as outras fixas:

| Variante | Efeito medido |
|----------|---------------|
| Aceitar dois termos em comum com 60% | 13 cards a mais nos títulos (contra 4) e aviso falso em 6 de 190 prefixos (contra 0 de 190) |
| Sem o corte no início do texto | Spec colada acha o card em 60 de 86, com 198 cards a mais |
| Palavra inteira em vez do prefixo de 5, com o limiar de 60% | Lote 1 cai de 30 para 23 |
| Peso por raridade ou descarte de termos comuns do board | Ganho pequeno em precisão, perda de acertos no lote 2; não paga o código |

**Custo:** 2,6 ms por chamada com 500 cards, cada um com pedido de vários milhares de caracteres, no Node desta máquina.

**Limites destes números.** Quem escreveu os pedidos leu os títulos antes, então os acertos com gente de verdade
devem ser menores. As specs são todas deste repositório. Pedido que usa outras palavras ("melhorar o
uso do board no celular" contra "Melhorar a experiência no celular") escapa, e só a busca semântica, fora do corte,
pegaria. Em repositório com specs em inglês, as palavras vazias do inglês não são descartadas e o aviso falso tende a subir.

## 6. Quais cards entram

Todos os que a listagem devolve, sem filtro por coluna. Um card concluído mostra que aquilo já existe. Um descartado
mostra que a ideia já foi recusada, e dá para reabri-lo. Um órfão (a spec saiu do backlog) continua com página própria.
A busca do board segue o mesmo critério (`B/(components)/boardSearchItems.ts:75-100`).

Cada item mostra o título e a coluna, com a cor dela. `cardColumnLabel` (`boardSearchItems.ts:46-73`) já resolve
Rascunhos, Tarefas, Não prontas, etapa, etapa removida, Concluído e Descartados.

**Correção de CI.** `CardBaseChecksFailure` abre o mesmo diálogo com um texto que cita título e slug do card que
quebrou a base (`CardBaseChecksFailure.tsx:48-55`). No teste, esse texto casou com o card de origem em 86 de 86 casos.
O diálogo recebe o slug de origem e o tira da comparação. O aviso continua ligado nesse modo porque duas pessoas podem
abrir a correção da mesma falha, e aí os textos são iguais. Custo medido: em 29 de 86 textos aparece algum outro
card, atraído pelo título citado.

## 7. Tela

`Tela · diálogo Nova tarefa, campo do pedido · estados: carregando, vazio, erro, cheio`

Referência: [`docs/design/screens/NewSpec.dc.html`](../../../design/screens/NewSpec.dc.html), que não tem esse bloco.
Direção do `ui-design` (Operate) e do `hallmark` (App screens): o bloco repete o vocabulário de "Anexos", com título de
13 px e lista simples, sem caixa, cor de alerta ou ícone de aviso. Não houve busca de referência na Uizze.

- **Posição:** entre o campo e "Anexos". A pessoa acabou de escrever e lê logo abaixo.
- **Item:** título como link (até duas linhas) com o ícone de link externo, e ao lado o selo da coluna com a cor dela,
  igual ao da busca (`BoardSearchDialog.tsx:257-270`). No celular o selo quebra para a linha de baixo.
- **Reaproveita:** `cardColumnLabel`, `cardColumnId`, `columnColorOf`, `columnColorClass`, `resolveColumnColors`, `fillMessage`.

| Estado | O que a pessoa vê |
|--------|-------------------|
| Campo vazio ou texto sem termos úteis | Nada |
| Digitando | A lista anterior fica até a digitação parar por 300 ms |
| Com parecidos | Título, uma frase e um a três itens |
| Sem parecidos, cards carregando ou leitura com erro | Nada; o resto do diálogo funciona |
| Enviando | A lista fica; os botões seguem a regra de hoje |

**Link em nova aba.** Abrir o card na mesma aba fecharia o diálogo e perderia os anexos já escolhidos
(`NewSpecDialog.tsx:141-150`). No modo de correção de CI perderia também o texto, que ali não vai para o
`localStorage` (`:117-126`). Com `target="_blank"` a pessoa confere o card e volta com tudo no lugar.

**Salto de layout.** O diálogo é centralizado, então a lista empurra o rodapé para baixo e o campo para cima, em cerca
de metade da altura dela. A pausa de 300 ms evita o salto no meio de uma palavra. Reservar o espaço deixaria um vazio
para quem não tem parecidos. O corpo já rola com `max-h-[90dvh]` (`NewSpecDialog.tsx:299`).

**Leitor de tela.** Uma região `aria-live="polite"`, sempre montada no diálogo, recebe só a contagem ("2 tarefas
parecidas neste board."). Ela muda quando a quantidade muda, não a cada tecla. O `BoardAnnouncer` não serve porque
fica fora do diálogo modal. O foco não se move, e os links entram na ordem do Tab depois do campo.

**Motion:** nenhum. O bloco reage à digitação e aparece sem animação.

## 8. i18n

A interface diz "tarefa", não "spec". Chaves novas em
`packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `drafts.newSpec` (`:767`),
logo depois de `textTooLong` (`:776`):

```ts
similar: {
    title: "Tarefas parecidas",
    hint: "Veja se alguma já cobre o que você quer. Se não, crie assim mesmo.",
    open: "Abrir {title} em nova aba",
    countOne: "1 tarefa parecida neste board.",
    count: "{count} tarefas parecidas neste board.",
},
```

Nenhum código em `apiErrors`.

## 9. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unit | `packages/kanban-contract/__tests__/similarSpecs.test.ts` (novo) | Título igual com outra caixa, acento e pontuação; título de um termo e título só com palavras curtas; título de dois termos em outra ordem; parte de um título longo; frase com plural e singular; pedido parecido com o pedido de um card cujo título é outro; pedido novo sem resultado; texto vazio, só espaços ou só palavras vazias; termo citado depois dos 140 caracteres não conta; card de proposta compara só pelo título; no máximo três, em ordem; título igual fica em primeiro mesmo com três cards de pontuação cheia; empate preserva a ordem da lista |
| Componente | `apps/app/__tests__/newSpecDialogSimilar.test.tsx` (novo) | Digitar o título mostra o card, com `href`, `target="_blank"` e coluna; nada antes dos 300 ms; a lista some quando o texto deixa de casar; "Criar" segue habilitado e envia o mesmo payload; `originSlug` fica de fora; sem cards no cache não há bloco nem erro; a região `aria-live` traz a contagem |
| Componente | `apps/app/__tests__/cardBaseChecksFailure.test.tsx` (ajuste) | O diálogo recebe `originSlug` igual ao slug do card |

**Montagem.** Sem `ApiAuthProvider`, `useAuthorizedQuery` fica desligada, mas devolve o que já está no cache
(`apps/app/shared/hooks/useAuthorizedQuery.ts`). O teste novo semeia
`queryClient.setQueryData(queryKeys.boards.cards("b"), cards)` e dispensa mock de API. Pelo mesmo motivo,
`newSpecDialog.test.tsx`, `newSpecDialogDraft.test.tsx` e `newSpecDialogFocus.test.tsx` não devem quebrar: a query não
chama o `apiClient` mockado. Isso foi lido no código; o `/develop` confirma rodando.

Nenhum teste com emulador ou navegador. A suíte E2E não abre este diálogo.

---

# Etapa 2: Blueprint técnico

## 10. Implementação

### 10.1 Arquivos

```
packages/kanban-contract/src/discovery.ts             exporta normalizeTitle
packages/kanban-contract/src/similarSpecs.ts          novo
packages/kanban-contract/src/index.ts                 export * from "./similarSpecs"
packages/kanban-contract/__tests__/similarSpecs.test.ts   novo
B/(components)/SimilarSpecs.tsx                       novo
B/(components)/NewSpecDialog.tsx                      prop originSlug; <SimilarSpecs> depois do campo
B/(components)/CardBaseChecksFailure.tsx              originSlug={card.slug}
apps/app/__tests__/newSpecDialogSimilar.test.tsx      novo
apps/app/__tests__/cardBaseChecksFailure.test.tsx     uma asserção
packages/internationalization/translations/apps/app/pages/common/boards.ts
docs/board/SCREENS.md
```

### 10.2 `similarSpecs.ts`

```ts
import { normalizeTitle, PROPOSAL_TITLE_MAX } from "./discovery";

export const SIMILAR_SPECS_MAX = 3;

const TERM_MIN_LENGTH = 3;
const TERM_PREFIX = 5;
const TERMS_MIN = 2;
const SHARED_MIN = 3;
const SHARED_RATIO = 0.5;
const SAME_TITLE_SCORE = 2;

const FILLER_WORDS = new Set([
    "que", "com", "sem", "por", "para", "pelo", "pela", "pelos", "pelas",
    "uma", "uns", "umas", "nas", "nos", "dos", "das", "aos",
    "mas", "mais", "menos", "muito", "nao", "voce",
    "ele", "ela", "eles", "elas", "meu", "minha", "seu", "sua", "seus", "suas",
    "isso", "isto", "esse", "essa", "este", "esta",
    "qual", "quando", "onde", "como",
    "ser", "sao", "foi", "estar", "tem", "ter", "tenho",
    "tambem", "entre", "ate", "sobre", "cada",
    "todo", "toda", "todos", "todas", "outro", "outra", "mesmo", "mesma",
    "quero", "queria", "preciso", "precisa", "poder", "pode",
    "fazer", "faz", "ver", "hoje", "agora", "depois", "antes",
]);

export type SimilarSpecCandidate = {
    title: string;
    request: { text: string; proposal: unknown } | null;
};

/** Only the start of a text is compared: a long request contains almost any short title by chance. */
const headOf = (text: string): string =>
    normalizeTitle(text.trimStart().slice(0, PROPOSAL_TITLE_MAX));

const termsOf = (head: string): Set<string> =>
    new Set(
        head
            .split("-")
            .filter(
                (word) =>
                    word.length >= TERM_MIN_LENGTH && !FILLER_WORDS.has(word)
            )
            .map((word) => word.slice(0, TERM_PREFIX))
    );

function overlapScore(left: Set<string>, right: Set<string>): number {
    const smaller = Math.min(left.size, right.size);
    if (smaller < TERMS_MIN) {
        return 0;
    }
    const shared = [...left].filter((term) => right.has(term)).length;
    const ratio = shared / smaller;
    return shared >= Math.min(SHARED_MIN, smaller) && ratio >= SHARED_RATIO
        ? ratio
        : 0;
}

export function findSimilarSpecs<Card extends SimilarSpecCandidate>(
    text: string,
    cards: readonly Card[]
): Card[] {
    const head = headOf(text);
    if (head === "") {
        return [];
    }
    const terms = termsOf(head);
    const scoreOf = ({ title, request }: Card): number => {
        const titleHead = headOf(title);
        if (titleHead === head) {
            return SAME_TITLE_SCORE;
        }
        // The request of an accepted proposal is the whole spec, whose start is the same frontmatter in all of them.
        const requestScore =
            request && !request.proposal
                ? overlapScore(terms, termsOf(headOf(request.text)))
                : 0;
        return Math.max(overlapScore(terms, termsOf(titleHead)), requestScore);
    };
    return cards
        .map((card) => ({ card, score: scoreOf(card) }))
        .filter(({ score }) => score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, SIMILAR_SPECS_MAX)
        .map(({ card }) => card);
}
```

A calibração da seção 5.2 rodou exatamente esta lógica e esta lista de palavras. `normalizeTitle` perde só o modificador
privado; o nome não colide com nada do barril. Quem mudar um limiar refaz a conta.

### 10.3 `SimilarSpecs.tsx`

```tsx
const TYPING_PAUSE_MS = 300;

type SimilarSpecsProps = {
    board: BoardViewDTO;
    text: string;
    originSlug?: string;
    boardsDictionary: BoardsDictionary;
};

export function SimilarSpecs({ board, text, originSlug, boardsDictionary }: SimilarSpecsProps) {
    const { dictionary, locale } = getDictionary();
    const { data: cards } = useListBoardCards(board.id);
    const [settledText, setSettledText] = useState(text);

    useEffect(() => {
        const timer = window.setTimeout(() => setSettledText(text), TYPING_PAUSE_MS);
        return () => window.clearTimeout(timer);
    }, [text]);

    const similar = useMemo(
        () => findSimilarSpecs(settledText, cards.filter((card) => card.slug !== originSlug)),
        [settledText, cards, originSlug]
    );
    // <p aria-live="polite" className="sr-only">, sempre montado: "" · countOne · count
    // similar.length > 0:
    //   <section className="flex flex-col gap-2">
    //     <h3 className="font-medium text-[13px]">{copy.title}</h3>
    //     <p className="text-pretty text-muted-foreground text-xs">{copy.hint}</p>
    //     <ul className="flex flex-col gap-1">, um <li> por card (key = slug):
    //       <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
    //         <Link href={routes.boards.card(board.id, card.slug).url} target="_blank" rel="noreferrer"
    //               prefetch={false} aria-label={fillMessage(copy.open, { title: card.title })}>
    //           <span className="line-clamp-2">{card.title}</span> <ExternalLinkIcon aria-hidden />
    //         </Link>
    //         <span selo da coluna>{cardColumnLabel(card, board.config, boardsDictionary)}</span>
}
```

O link tem altura de pelo menos 24 px e o anel de foco dos vizinhos (`focus-visible:ring-2 focus-visible:ring-ring`,
como em `CardPullRequest.tsx:125-139`). A classe do selo sai de `BoardSearchDialog.tsx:258-266`. Com o selo fora do
link, a coluna é lida como texto depois dele.

### 10.4 `NewSpecDialog.tsx` e `CardBaseChecksFailure.tsx`

```tsx
/** The card this request came from, left out of the similar list because the text cites it. */
originSlug?: string;

<HookFormTextarea<NewSpecFormValues> … name="text" />
<SimilarSpecs
    board={board}
    boardsDictionary={boardsDictionary}
    originSlug={originSlug}
    text={draftText}
/>
```

`CardBaseChecksFailure` passa `originSlug={card.slug}`. `NewSpecDialogHost` e `BoardClient` não mudam.

### 10.5 Ordem de implementação e commits

1. `feat(kanban-contract): find cards similar to a request` (módulo, export e teste)
2. `feat(app): warn about similar cards in the new task dialog` (componentes e testes)
3. `feat(internationalization): add similar tasks copy`
4. `docs(board): cite the overlap warning in the screens map`
5. `docs(features): spec-overlap-warning`, por último

Na hora de codar, escreva as chaves de i18n antes do componente, senão o `typecheck` do `app` falha.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | A checagem roda no cliente, sobre os cards já carregados; API e SDK não mudam | `spec` | não |
| 2 | Medida por termos: início de 140 caracteres, prefixo de 5 letras, três termos em comum e metade do menor conjunto; título igual sempre aparece | `spec` | não |
| 3 | O aviso prefere calar a errar: 0 de 45 pedidos novos com aviso falso, ao custo de perder cerca de um em cada cinco parecidos | `spec` | sim |
| 4 | Entram cards de todas as colunas, inclusive Concluído, Descartados e Não prontas | `repo_pattern` | sim |
| 5 | Cada item mostra título e coluna, sem estado da execução nem nota de semelhança | `repo_pattern` | sim |
| 6 | O link abre em nova aba, para não perder texto nem anexos | `least_impact` | sim |
| 7 | Textos com "tarefa": "Tarefas parecidas" e "Veja se alguma já cobre o que você quer. Se não, crie assim mesmo." | `repo_pattern` | sim |
| 8 | Na correção de CI o aviso fica ligado, sem o card de origem | `spec` | sim |
| 9 | Os cards vêm do hook dentro do bloco, não por prop | `repo_pattern` | não |
| 10 | Card nascido de proposta compara só pelo título | `least_impact` | não |

Pergunta da spec, já resolvida: "Rodar no cliente ou na API?" Cliente, como ela recomenda. Não ficou pergunta em aberto.

## 12. Riscos

- **Aviso falso em board com muitos pedidos longos.** Medido em 4 de 45 no pior cenário. O aviso não bloqueia.
- **Duplicata escrita com outras palavras** passa sem aviso. É o limite da comparação por termos.
- **Lista desatualizada.** Um card criado por outra pessoa há menos de 60 s pode não estar no cache.
- **Salto do campo ao aparecer a lista.** Ver a seção 7; o `/test` mede.

---

## 13. O que o `/test` vai percorrer

O board do emulador tem cards com título conhecido: "Busca por texto nos cards", "Atalhos de teclado no quadro" e
"Tema escuro" (`apps/e2e/tests/boardFlow.spec.ts:39-44`). Use `pnpm stack:up`.

1. Abrir "Nova tarefa", digitar "atalhos de teclado no quadro" e ver o card com a coluna. Medir o tempo entre a última tecla e a lista.
2. Digitar "tema escuro" (dois termos) e depois só "tema" (nada aparece).
3. Escolher um anexo, abrir o link do parecido e voltar: texto e anexo continuam lá.
4. Criar mesmo com o aviso na tela e conferir o card em Rascunhos.
5. Repetir o pedido recém-criado: o rascunho aparece na lista.
6. Digitar um pedido novo ("exportar os números para planilha"): nenhum aviso.
7. Fechar, reabrir com o texto guardado e ver a lista de novo.
8. Medir no navegador: deslocamento vertical do campo quando entram três itens; altura do link; contraste do selo nos dois temas; requisições de cards ao abrir o diálogo; tempo por tecla com 10.000 caracteres colados.
9. Claro, escuro e celular (390 px), incluindo rolagem até "Criar" com três itens e título longo.
10. Tab do campo até os links e o texto da região `aria-live`.

**Difícil de observar sem ajuda:** a correção de CI exige um card concluído com `baseCheckFailure`, que vem de webhook do
GitHub. Se o emulador não produzir, o teste de componente cobre a exclusão do card de origem e o item fica 🔒.
Três itens parecidos exigem criar rascunhos com pedidos quase iguais.

## 14. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Digitar o título de um card mostra o card**
  Com um card "Atalhos de teclado no quadro" no board, digitar esse título no pedido mostra o bloco "Tarefas parecidas" com o card, até meio segundo depois da última tecla. Caixa, acento e pontuação diferentes não mudam o resultado, e o card fica em primeiro na lista.

- [ ] **Título curto também funciona**
  "Tema escuro", com dois termos úteis, traz o card nas duas ordens das palavras. Um título de um termo só, ou feito de palavras com menos de três letras, aparece quando é digitado inteiro. Digitar apenas "tema" não mostra nada.

- [ ] **Pedido parecido com o pedido de outro card**
  Um rascunho criado com um texto aparece quando alguém escreve um pedido quase igual, mesmo que o agente já tenha trocado o título do card. Num card nascido de proposta de descoberta, a comparação usa só o título.

- [ ] **No máximo três itens**
  Com cinco cards parecidos, a lista mostra três, do mais parecido para o menos. Empates seguem a ordem dos cards no board, e o card de título idêntico nunca fica de fora.

- [ ] **Cada item diz em que coluna o card está**
  O item mostra o título e a coluna, com a cor dela. Cards em Rascunhos, Não prontas, Concluído e Descartados aparecem com o nome da própria coluna; uma etapa que saiu do `board.yml` aparece como "Etapa removida".

- [ ] **O link abre o card sem perder o que foi digitado**
  Clicar no item abre a página do card em nova aba. O diálogo continua aberto na aba original, com o texto e os anexos escolhidos.

- [ ] **Criar mesmo assim**
  Com o aviso na tela, "Criar" continua habilitado e cria o rascunho com o mesmo payload de antes, sem confirmação extra. Um clique duplo não cria dois rascunhos, como já acontece hoje.

- [ ] **Sem parecidos, nada muda**
  Com o campo vazio, só espaços ou um pedido novo, o diálogo é igual ao de hoje, sem título nem espaço reservado. Apagar o texto ou usar "Descartar rascunho" remove a lista.

- [ ] **Falha ou demora na leitura dos cards não atrapalha**
  Se a leitura dos cards falha ou ainda não terminou, o bloco não aparece e nenhum erro é mostrado por causa dele. A pessoa escreve, anexa e cria normalmente.

- [ ] **A lista não pisca durante a digitação**
  A lista só muda depois de uma pausa de 300 ms. Enquanto a pessoa digita, os itens anteriores ficam no lugar.

- [ ] **Texto longo não gera aviso por acaso nem trava o campo**
  Com 10.000 caracteres colados, só o começo do texto conta. Um termo citado no fim do pedido não traz cards, e a digitação continua fluida.

- [ ] **Correção de CI não sugere o próprio card**
  Em "Abrir card de correção", o diálogo não lista o card que quebrou a base, embora o texto cite o título dele. Uma correção já aberta para a mesma falha aparece.

- [ ] **Leitor de tela e teclado**
  Quando a quantidade de parecidos muda, a região `aria-live` anuncia só a contagem, no singular ou no plural. Os links são alcançados com Tab depois do campo, têm foco visível e nome "Abrir {título} em nova aba".

- [ ] **Tema e celular**
  O bloco é legível nos temas claro e escuro. Em 390 px, título longo quebra em até duas linhas, a coluna vai para a linha de baixo quando não cabe e o rodapé continua alcançável pela rolagem.

- [ ] **Permissão continua a mesma**
  Quem não pode disparar etapas não vê "Nova tarefa" e, portanto, não vê o aviso. Nenhuma rota nova é chamada, e a lista só traz cards que a pessoa já vê no quadro.
