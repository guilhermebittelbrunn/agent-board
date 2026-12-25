---

### Observação

Uma etapa de agente podia terminar com sucesso mesmo com o código quebrado. O agente concluía, o card avançava, e a falha só aparecia depois, na revisão ou em produção. Agora cada etapa pode declarar um comando de verificação, e o sucesso só vale se ele passar.

Quando o agente declara sucesso, o board roda a verificação na máquina do runner e mostra no relatório se passou, passou após correção, falhou ou não foi medida. Se falhar na primeira vez, o agente recebe a saída e corrige na mesma execução. Se falhar de novo, a etapa fecha como retrabalho ou falha. Por exemplo, uma suíte de testes quebrada aparece como "Falhou 2 de 2" e o card não avança.

⚠️ **CTO:** publicar a API antes de atualizar os runners das máquinas. Runner novo com API antiga perde a verificação, e API nova com runner antigo recusa o sucesso das etapas com comando. Depois do merge, recarregar a configuração do board.
