# Conferência de entregas posteriores

A baixa é operacional. Ela não importa XML, não cria compra e não reabre a conferência. O histórico da nota mantém a quantidade original. Quantidade alocada inclui os novos movimentos pela data da entrega registrada no sistema.

## Elegibilidade

Conferente ou administrador com acesso à empresa ativa. Uma falta física aberta de uma nota finalizada exige plano aprovado, fornecedor e solicitação comprovados. Descontar as distribuições originais do saldo aprovado e repartir as faltas por item em ordem fiscal e por prioridade de lote, criação e solicitação. Faltas já encerradas mantêm sua parcela nessa conta. A unidade fiscal UN, UND, UNID ou UNIDADE exige quantidade inteira. Outras unidades admitem até quatro casas decimais. A observação precisa conter texto, mesmo se o usuário colar espaços especiais. O menor valor entre a parcela restante e a compra disponível limita a baixa. Não inferir destino de linhas antigas sem prova. A resolução administrativa existente não registra uma entrega.

## Registro e leitura

A migration 20261228190000_late_receipts.sql adiciona late_receipts com RLS sem acesso direto. record_late_receipt serializa com a finalização, valida UUID e saldo visto, atualiza a solicitação, registra evento e auditoria e encerra somente a falta integralmente suprida. receivable_purchases desconta a entrega do fornecedor. receiving_movements reúne parcelas elegíveis e alocações efetivas, separadas por tipo. Em caso de erro de rede, recarregar e verificar o histórico antes de repetir.

## Aceite de Eduardo

1. Em Conferência, Histórico, selecione a empresa, Todo o histórico e o fornecedor. Abra os cartões e compare totais e filtros. Excesso soma os excedentes individuais.
2. Em Alocações, procure a nota 827638. Compare por cliente e por produto, abra a nota e confira CSV e impressão. Antes da baixa, A tem 37 e B tem 36.
3. Em Pendências, encontre o CE285A de B e abra Registrar recebimento. Confira lote 001, origem e saldo 1. Cancele para ensaiar sem gravar. Apenas Eduardo deve confirmar quando a entrega for validada. Depois da baixa, conferir 37 por cliente, 74 alocadas e a distribuição original de 73 preservada.

## Contingência

Voltar o frontend e revogar execução da RPC de escrita para authenticated. Manter a tabela, auditoria e o desconto dos movimentos existentes. Somente com zero movimentos pode-se restaurar a definição de receivable_purchases de 20261222180000_receiving_purchases.sql. Não apagar documentos.
