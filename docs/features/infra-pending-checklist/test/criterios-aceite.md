# Critérios de aceite: pendências de infraestrutura marcáveis

**CA1. Relatório mostra as pendências.** Um `complete_stage` com `infraPending` fora de ciclo faz o relatório do card listar cada pendência como texto puro, sem markdown.

**CA2. Painel da PR lista as pendências.** As abertas aparecem primeiro, cada uma com o nome da etapa.

**CA3. Operator marca uma pendência.** A linha passa a mostrar "Feita por {login} em {data}" e a linha do tempo ganha a ação com o texto da pendência.

**CA4. Marcar de novo não duplica.** Repetir a marca na mesma pendência não grava segunda ação.

**CA5. Reabrir.** "Reabrir" devolve a pendência ao estado aberto e registra a ação de reabrir.

**CA6. Confirmação do merge.** O diálogo lista só as abertas, com a nota de que o merge segue liberado. Sem abertas, fica como antes. O merge funciona nos dois casos.

**CA7. Viewer só lê.** Viewer vê as listas, não vê o botão, e `POST .../infra-pending` com a sessão dele responde 403 `BOARD_ROLE_INSUFFICIENT`.

**CA8. Referências inválidas.** Índice fora da lista, evento de outro card ou evento que não é `report` responde 404 `CARD_INFRA_PENDING_NOT_FOUND`, com copy em pt-br.

**CA9. Ciclo.** A tela do ciclo mostra o mesmo estado de feito e deixa marcar quem tem `trigger`.

**CA10. Kit.** A regra do modo board (kit e `.claude/`) pede `infraPending` em qualquer etapa; `KIT_VERSION` vale 7; `kitSync.test.ts` passa.

**CA11. Métricas.** As ações novas não contam como intervenção nem aprovação nas métricas de fluxo.

**CA12. Tema e responsivo.** Painel e diálogo sem estouro de largura em claro, escuro e 390 px.

**CA13. Persistência real.** A marca antiga sobrevive à regravação do mapa no Firestore e volta com data ISO.

**CA14. Leitor de tela.** Cada botão de marcar aponta, via `aria-describedby`, para o texto da própria pendência.

## Roteiro manual

1. Suba a pilha (`pnpm stack:up`), entre como owner e importe um board.
2. Leve um card até uma etapa que termine com `complete_stage` e `infraPending` de duas linhas; abra o card.
3. Confira o relatório na linha do tempo com as duas linhas em texto puro (CA1).
4. Com a PR aberta, veja a seção "Pendências de infraestrutura" com as duas abertas (CA2).
5. Clique em "Marcar como feita" na primeira: aparece "Feita por <login> em <data>" e a linha do tempo ganha a ação (CA3). Clique de novo em outra aba: nenhuma ação extra (CA4).
6. Clique em "Reabrir": volta a aberta, ação de reabrir na linha do tempo (CA5).
7. Clique em Mesclar: o diálogo lista só a aberta e a nota; confirme o merge (CA6).
8. Entre como viewer: listas visíveis, sem botões (CA7).
9. Abra a tela do ciclo (se houver) e marque lá (CA9).
10. Repita 4 e 7 em tema escuro e a 390 px, com pendência de 300 caracteres (CA12).
