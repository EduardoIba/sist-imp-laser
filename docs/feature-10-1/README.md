# 10.1 · Compras em lotes fechados

## Regras e aceite

1. Compras → Lotes de compra → Lotes fechados. Filtre por fornecedor e abra um lote. Em Gerar solicitação de orçamento confira quantidade, produto e preço por unidade. Preços diferentes ficam separados. “A cotar” indica referência ausente. Copiar não grava compra.
2. Use dados de teste. Registrar compra efetiva imediatamente a quantidade e o preço exibidos. Em Editar compra, teste 6 de 10 a R$ 27,50 com outro fornecedor. Verifique R$ 165,00 no histórico e saldo 4 na origem, com a mesma SOL, prioridade e referência de Vendas.
3. O sistema cria um lote fechado por fornecedor alternativo na operação, com reserva consumida na mesma transação. Lotes anteriores e lotes abertos não mudam. Para trocar novamente uma reserva, liberar antes o saldo não comprado em Pendências. Conferência usa o fornecedor da compra.
4. Selecionar todos e Registrar todas as compras consideram somente linhas visíveis elegíveis do lote. Selecionados usa apenas as marcadas. Confira produtos, unidades e total arredondado por linha. Cancele e confira que nada foi gravado. Confirme uma vez para efetivar. Sem preço, edite antes. Indisponibilidade exige revisão individual. Confira Pendências e Registros de compras.
5. Em Conferência, abra a NF-e 830896 já importada, sem nova consulta externa. Confira a prévia e não finalize apenas para testar. O lote 5 tinha 9 parcelas elegíveis somando 14 unidades. Cinco correspondiam a CB542 e TN419. Sete TN217 foram omitidas por prefixo PTC-TONER, variação de família e separadores. Duas trazem apenas 2612 frente a Q2612-A. Sem orçamento confirmado comprovando equivalência, exigir revisão do conferente. A simulação com os saldos observados prevê 12 automáticas e 14 apenas se as duas forem confirmadas. Nenhuma alocação real foi feita. O limite continua sendo o menor entre faturado, físico e saldo comprado.

## Implementação e contingência

- 20261223180000_lot_purchases.sql adiciona record_lot_purchases e tabela privada lot_purchase_operations. Comprador ou Master, empresa ativa, lote fechado, fornecedor ativo, trava ordenada de solicitações e conferência do saldo esperado. UUID por envio com autor, empresa, lote, linhas e parcelas. Em resposta incerta use Verificar operação pendente na mesma sessão. A repetição do mesmo payload recupera o recibo. Qualquer falha em uma linha reverte o envio inteiro.
- 20261223181000_receiving_references.sql mantém as validações anteriores em compatible_purchase_v09 e normaliza TN com espaço ou hífen antes de comparar. O XML permanece intacto. Cor, família, capacidade e sufixos conflitantes continuam impedindo associação automática.
- Antes de aplicar, verificar referência e nome, dry-run somente das duas versões, assinaturas dos dados e políticas e ausência de operações concorrentes. Em falha, suspender envios, retornar o frontend a 0ba51a7, revogar execução da RPC para authenticated e restaurar a definição anterior de compatible_purchase em migration compensatória, mantendo permissões restritas. Preservar recibos, reservas, compras e lotes, comparar os saldos e reconciliar qualquer operação em trânsito antes da reabertura. Não apagar versões aplicadas.
- Provas reproduzíveis em scripts/check-integrated-db.mjs, scripts/check-master-sales-ui.mjs, scripts/check-purchases-ui.mjs e testes de domínio. Capturas com dados sintéticos em [desktop](lotes-1440.png) e [celular](lotes-390.png).

Aguardando aceite manual. Produção e demais melhorias da Feature 10 permanecem fora desta entrega.
