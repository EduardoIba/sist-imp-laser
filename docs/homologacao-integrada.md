# Compras, orçamento e recebimento

Implantação de homologação em 22/12/2026, código `2abb1e8` em `feat/homologacao-integrada`. Acesse [o frontend no computador de homologação](http://localhost:5173/) e recarregue a página antes de testar. O aceite manual continua pendente.

**Versão implantada em 22/12.** O [complemento local](feature-09.md) implementa o cancelamento e aguarda implantação. Use uma solicitação de teste e uma quantidade que possa ser comprada. A liberação de uma reserva não consumida ainda depende da [pendência de produção](compras-pos-homologacao.md#pendência-obrigatória-antes-da-produção).

## Diagnóstico

A NF-e 361338 da Potencial foi localizada por leitura no banco da Import Laser. O total de R$ 4.407,16 corresponde a R$ 4.303,53 em produtos e R$ 103,63 de IPI. Eram oito linhas UN sem vínculo, sem rascunho ou alocação. O catálogo não tinha produtos ativos. Vendas enviou descrições e o registro de compras herdou o identificador de produto vazio. A importação fiscal não encontrou equivalência validada. A prévia filtrava linhas sem esse identificador e a finalização exigia produto ativo. O orçamento é independente desse fluxo.

A consulta de recebimento usava o solicitado menos o alocado, mesmo sem parcela comprada. O teste local reproduziu retornos de 6, 10 e 10 para compras de 6, 4 e zero. O histórico ainda dependia da leitura direta de clientes pelo Conferente. Agora o nome vem da alocação autorizada. O acesso direto ao cadastro continua restrito.

O lote 3 continha 13 itens de três clientes, 192 solicitados e nove parcelas somando 122. O lote 1 do mesmo fornecedor tinha 429 solicitados e 20 comprados. Não foram encontrados vínculos persistidos entre lotes. A seleção do lote no formulário não alterava o documento comparado. O cabeçalho centralizado do PDF deslocava a descrição para a coluna de código. A releitura local do PDF da Potencial passou de zero para oito produtos e excluiu o rodapé.

## Operação

1. Em Compras, abra um lote fechado. Gere a solicitação de orçamento com ou sem preços. Confira o texto antes de copiar. A cópia é local. A lista usa os saldos livres, mesmo depois de compras parciais.
2. Em Orçamentos, selecione fornecedor e lote. Releia o PDF anexado. Revise código, unidade, cor, capacidade, valores e possíveis divergências. Na tinta 544 preta, a sugestão para pedidos de 4, 110 e 50 é 4, 106 e 0. Ajuste antes de confirmar. A confirmação não cria parcelas. Os totais impressos são preservados.
3. Em Lotes de compra, marque Usar saldo e referência. Se faltar preço, preencha manualmente. Use Editar quantidade ou valor para fazer uma compra parcial. Clique em Registrar compra e confirme. Confira a parcela no histórico do item.
4. Se o produto faltar, abra Sem disponibilidade, informe o motivo e registre. Em Pendências de Compras, confira SOL, cliente, vendedor e saldo. Compre no lote original ou reserve a quantidade livre em outro fornecedor. Feche o novo lote antes de comprar. A tentativa usa o mesmo item de Vendas. Uma reserva permanece comprometida até a compra. O cancelamento depende da publicação do complemento da Feature 09.
5. Em Nova conferência, abra uma nota já importada da empresa. Não use chave inédita. Para itens sem vínculo, confirme apenas compras compatíveis pelos dados da linha. A associação vale para a nota e não cria produto no catálogo. Quantidade em branco significa pendente. Marcar Confirmar copia o físico da NF-e, desmarcar restaura a entrada anterior e digitar desmarca a caixa. Confira a prévia por cliente e produto, salve o rascunho e reabra. A finalização recalcula na transação. Use nota de teste autorizada para finalizar.
6. Sem compra compatível, registre normalmente o físico e verifique o saldo sem distribuição. Não use a quantidade cotada como recebimento.

## Evidências e limites

- PostgreSQL descartável com as migrations em ordem, papéis autenticados e substitutos locais para infraestrutura Supabase. Cenário sintético do lote 3 com as oito quantidades fiscais, nove compras e confirmação dos cinco primeiros produtos. Resultado por cliente anonimizado de 117 para C, 5 para A e zero para B. Das 352 unidades, 230 ficaram sem distribuição. Restaram 70 a comprar e zero a receber das 122 compradas. Outros lotes ou compras reais podem alterar a prévia.
- Duas sessões finalizaram a mesma conferência de oito unidades. A primeira solicitação recebeu seis e a segunda duas. Ficaram duas a receber. Em outra solicitação de dez, após seis compradas, três reservadas e depois compradas, restou uma livre. O reenvio da última parcela preservou o total de dez e zero recebido.
- Execute `node scripts/check-integrated-db.mjs`, `node --test src/features/purchases/domain/integrated.test.js`, `node scripts/check-feature08-ui.mjs` e `node scripts/check-master-sales-ui.mjs`. Os testes de navegador interceptam os serviços. O cenário sintético não modifica a NF-e real.

## Implantação em homologação

O projeto compartilhado Import-Laser-NF-e foi confirmado pelo identificador do README, pela configuração do Vite e pelas notas de referência. A CLI rotula a branch principal do projeto Supabase como `production`. Este é o projeto de desenvolvimento e homologação documentado no repositório.

Aplicadas em ordem as migrations 20261222180000, 20261222181000 e 20261222182000. A simulação após a aplicação confirmou 44 versões e nenhuma migration pendente. Não houve carga de dados, reset, implantação de Edge Function, consulta ao Meu Danfe ou merge na main.

- A comparação agregada dos 437 registros das 24 tabelas públicas originais confirmou conteúdo idêntico nas colunas anteriores. As 20 políticas de acesso, as 41 versões históricas e as definições das 26 funções fiscais verificadas permaneceram iguais. As 25 tabelas atuais têm RLS ativo.
- Não foram encontradas parcelas órfãs, inconsistências entre demanda, compra e alocação, vínculos de orçamento fora do escopo ou exposição direta das relações privadas novas. Nenhuma reserva foi criada.
- Na leitura pós-implantação, a NF-e 361338 permaneceu importada com oito linhas e 352 unidades. O lote 3 mantém 13 solicitações, 192 unidades solicitadas, 122 compradas a receber em nove itens e 70 a comprar. O teste sintético de distribuição acima não corresponde a uma gravação na homologação.
- Build em modo development aprovado. Login e módulos atualizados verificados no Vite local. Testes de gravação executados apenas em PostgreSQL descartável. A validação autenticada com os dados compartilhados cabe à homologação manual.

Se houver problema, suspender novas gravações, preservar vínculos, rateios e reservas e preparar correção progressiva. Não apagar colunas ou desfazer alocações finalizadas.
