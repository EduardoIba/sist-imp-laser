# Compras e orçamentos multilote

A função interna de save_buyer_workspace atualiza a linha singleton com a revisão bloqueada. Uma revisão antiga falha atomicamente. O lançamento manual legado permanece separado da solicitação da empresa. Antes de registrar compra, confira se já existe uma SOL no lote.

Em Orçamentos, selecione fornecedor e um ou mais lotes da empresa. Revise a lista consolidada antes de anexar o PDF. Para reabrir um documento, marque o mesmo conjunto de lotes em qualquer ordem. O caminho de lote único continua usando register_supplier_budget. register_budget_lots valida o conjunto e guarda batch_ids no mesmo documento. Para documentos antigos vale batch_id.

Revise modelo, cor, marca e rendimento. TN217/213 com TN217 explícito permite sugerir Toner 217 Black. A referência composta não cria equivalência global entre 217 e 213. As descrições confirmadas são referências de sugestão por fornecedor e empresa. Confira a prioridade e ajuste as parcelas antes de confirmar. Para cinco unidades, distribua três e duas ou reduza uma parcela e confira o restante sem rateio. A decisão confirmada preserva o valor único da linha e é imutável. Cotar não gera compra.

Homologação técnica em PostgreSQL descartável e Chrome com PDF sintético. Para contingência, suspender registro multilote, preservar batch_ids e rateios e manter a validação dos documentos emitidos. Restaurar definições anteriores somente se não houver documentos multilote. Nunca restaurar o UPDATE global.
