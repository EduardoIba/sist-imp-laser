# Compras e orçamentos multilote

A função interna de save_buyer_workspace atualiza a linha singleton com a revisão bloqueada. Uma revisão antiga falha atomicamente. O lançamento manual legado permanece separado da solicitação da empresa. Antes de registrar compra, confira se já existe uma SOL no lote.

Em Orçamentos, selecione fornecedor e um ou mais lotes da empresa. Revise a lista consolidada antes de anexar o PDF. Para reabrir um documento, marque o mesmo conjunto de lotes em qualquer ordem. O caminho de lote único continua usando register_supplier_budget. register_budget_lots valida o conjunto e guarda batch_ids no mesmo documento. Para documentos antigos vale batch_id.

Revise modelo, cor, marca e rendimento. TN217/213 com TN217 explícito permite sugerir Toner 217 Black. A referência composta não cria equivalência global entre 217 e 213. As descrições confirmadas são referências de sugestão por fornecedor e empresa. Confira a prioridade e ajuste as parcelas antes de confirmar. Para cinco unidades, distribua três e duas ou reduza uma parcela e confira o restante sem rateio. A decisão confirmada preserva o valor único da linha e é imutável. Cotar não gera compra.

Homologação técnica em PostgreSQL descartável e Chrome com PDF sintético. Para contingência, suspender registro multilote, preservar batch_ids e rateios e manter a validação dos documentos emitidos. Restaurar definições anteriores somente se não houver documentos multilote. Nunca restaurar o UPDATE global.

## Leitura de linhas com descrição em várias alturas

Com cabeçalho reconhecido, a posição das colunas e a altura da fonte permitem juntar a descrição acima dos números à continuação abaixo. O leitor separa preço base, IPI, unitário com impostos e total. O texto original continua na revisão e nos dados de origem. Para “CART DE TONER”, o campo comercial visível começa com “TONER” e “C/” vira “COM”. Quem compra deve revisar e confirmar cada associação. Um documento digitalizado sem texto ainda exige transcrição.

## Quality Gates da importação

- `node --test src/features/purchases/domain/extractBudgetPdf.test.js src/features/purchases/domain/budgetImport.test.js src/features/purchases/domain/budgetPdfParser.test.js` valida cabeçalhos, duas linhas consecutivas, preços e rodapés.
- `node scripts/check-purchases-ui.mjs` usa PDF sintético e rede interceptada. A variável local opcional `LOCAL_QUOTE` permite repetir o cenário com o PDF de simulação 360359 sem versioná-lo. Exigir duas releituras, parcelas 2 e 3 e nenhuma confirmação antes do clique.
- `node scripts/check-integrated-db.mjs` verifica preservação da descrição original, rateio e valores na RPC com reversão em PostgreSQL descartável.
