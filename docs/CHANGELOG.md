# Histórico funcional do Import Laser

## 22/12/2026 · Feature 08 · Abertura da conferência

- Corrigido o erro de permissão ao ler `distribution_items` depois da importação. A política de clientes passou a usar a visibilidade das solicitações definida pela RLS, sem ampliar os privilégios de coluna.
- Adicionada regressão com o papel `authenticated`, incluindo acesso por empresa, autoria do vendedor e abertura pelo Master e Conferente. O navegador simulado verifica a reutilização da nota sem nova chamada à função externa.

## 22/12/2026 · Feature 08 · Implementação local

- Importação transacional de itens numerados por atributo ou elemento, com validação de conflitos e preservação do texto recebido. A procedência e a presença de assinatura são registradas separadamente.
- Os testes isolados importaram 14 itens da Master e 8 da Potencial e compararam os campos e a fonte. A repetição reutilizou a nota. Os testes reverteram as gravações.
- Consulta automática com verificação da base, reaproveitamento condicionado do XML, registro de tentativas e proteção contra novo envio comercial após resposta incerta. Mensagens públicas distinguem falhas cadastrais, estruturais e de aquisição.
- [Guia de homologação](entrega-meudanfe.md). Sem implantação ou validação da autenticidade dos documentos.

## 22/12/2026 · Feature 08 · Diagnóstico anterior à implementação

- Os logs confirmaram divergência de destinatário e ausência de fornecedor ativo nas primeiras tentativas. Os cadastros conferidos já estavam corretos na revisão.
- Nas duas tentativas seguintes, o banco rejeitou número de item nulo. O PostgreSQL isolado reproduziu os três erros com rollback. Nos arquivos do painel, o número vem como elemento filho e o importador lê um atributo.
- A ausência de assinatura não causou essas rejeições. A origem da diferença estrutural continua em investigação. Faltam as respostas originais da API e os XMLs dos fornecedores.
- Escopo aprovado para interpretar as duas formas de numeração sem alterar o XML, registrar procedência e situação da assinatura, mostrar erros específicos e evitar reenvios após resultado incerto. A execução local está registrada acima.

Corte de 18/12/2026. O [HANDOVER](HANDOVER.md) detalha execução, evidências e pendências. As entregas anteriores já constavam na base da [PR #7](https://github.com/EduardoIba/sist-imp-laser/pull/7).

## PR #7 · correções pós-homologação e complementos

### 04 · Classificação

- O retorno individual e em massa informa quantidade, fornecedor e lote de destino.
- Testes de interface cobrem as duas modalidades.

### 06 · Compras efetivadas

- Histórico por empresa e parcela com origem comprovada, paginação e tratamento de data ausente. Origens ambíguas ficam preservadas fora da consulta empresarial.
- Quantidade inteira positiva, preço unitário positivo e limite de saldo. Verificação de autor e valores no reenvio e proteção contra gravações concorrentes.
- Confirmação da compra separada da atualização de saldos e do recebimento físico.
- Complemento após aceite do fluxo principal. Identificador SOL permanente por envio, inclusive em compras parciais. Legados sem envio recebem código individual. UUID preservado.

### 07 · Orçamentos e associação de produtos

- Sugestões revisáveis, confirmação humana e invalidação de sugestões após edição relevante.
- Releitura de PDF preserva vínculos válidos e divergências de subtotal. Cálculo considera o saldo ainda não cotado.
- Cobertura do caso 226040072 com diferença de R$ 0,34.

### Master em Vendas

- Menu e rotas, cadastro e histórico por empresa. Intervenções em itens elegíveis com autoria original e executor auditado.
- Cancelamento integral bloqueado quando há produto protegido. Testes de cancelamento cruzado e inclusão concorrente durante cancelamento.

As cinco migrations da PR estão aplicadas em homologação. Os complementos Master e SOL aguardam homologação manual. A revisão final de documentação não alterou dados remotos.

## Base anterior

- **01** · Cadastro de empresas e gestão de acessos, perfis e vínculos.
- **02** · Sidebar, navegação e permissões por perfil.
- **03** · Vendas e histórico de solicitações com vários itens por envio.
- **04** · Caixa de solicitações recebidas, classificação por fornecedor e lotes de compra.
- **05** · Cadastro e manutenção de fornecedores.
- **06** · Confirmação de compras integrais e parciais em lotes fechados e acompanhamento de saldo.
- **07** · Importação de orçamentos de fornecedor, comparação e associação de produtos.
- **Conferência existente** · XML, validação fiscal, distribuição, histórico, ocorrências e relatórios. Integrações externas dependem da configuração de cada serviço.

## Fora da entrega

A implementação de 01 a 07 foi liberada para integração. Permanecem planejadas, em sequência, as Features 08 (integração fiscal com Meu Danfe e importação manual de XML), 09 (conferência física, divergências, alocação, pendências, histórico e relatórios) e 10 (revisão geral de filtros, notificações e usabilidade). Nenhuma delas foi iniciada nesta PR.

### Homologação geral futura

O aceite integrado do Master em Vendas e a validação visual de SOL foram adiados para o ciclo completo após a Feature 10. Rever nesse ciclo os testes legados de login e importação e o aviso de tamanho dos pacotes. O [roteiro de continuidade](HANDOVER.md#observações-para-homologação-geral-futura) distingue testes reais e simulados e orienta o registro de problemas para correção posterior.
