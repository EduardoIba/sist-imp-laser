# Compras após homologação

## Implantação

Aplicar em ordem 20261217090000_company_history.sql e 20261217091000_purchase_validation.sql antes do frontend. A primeira migração restringe leitura direta de purchase_entries e publica list_company_purchases. A segunda substitui record_company_purchase. Nenhuma regrava compras históricas. O fluxo legado continua usando load_buyer_workspace.

Em Compras, abra Registros de compras e selecione Compras efetivadas. Confira a empresa ativa. Cada parcela aparece separadamente. A data ausente não é inferida da criação. Cadastros sem cópia histórica mostram os nomes atuais. Na ausência de referência interna, a aba identifica o código do orçamento quando há uma única referência confirmada para a solicitação, empresa, lote e fornecedor. Esse código não constitui vínculo entre compra e orçamento. O relatório administrativo scripts/count-company-purchases.sql separa origens comprovadas e inconclusivas por status. Executar apenas com permissão de leitura global. A contagem mede elegibilidade no momento da consulta.

## Verificação local

No Windows, com Node 24 e Chrome instalados, execute na raiz após instalar as dependências normais do projeto.

```powershell
npm.cmd install --prefix .specs/tools --ignore-scripts @embedded-postgres/windows-x64@19.0.0-beta.20 pg@8.23.1 playwright-core@1.66.0
node scripts/check-company-purchases-db.mjs
node scripts/check-purchases-ui.mjs
npm.cmd test
npm.cmd run build -- --mode development
```

O teste SQL inicia PostgreSQL em porta local temporária. Usa um subconjunto do schema, autenticação simulada e as duas migrações reais. O Chrome intercepta chamadas externas. Nenhum desses testes confirma implantação remota.

## Backlog da Feature 09

Em Conferência, distinguir Aguardando compra, Compra parcial, Aguardando recebimento, Recebimento parcial e Atendido. Mostrar separadamente quantidades a comprar, compradas sem recebimento, recebidas e alocadas e saldo de atendimento. Exibir pendências simultâneas, filtros e indicadores. Manter prioridade por lote e separação entre compra, recebimento e alocação.
