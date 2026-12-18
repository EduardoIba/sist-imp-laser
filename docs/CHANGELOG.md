# Histórico funcional do Import Laser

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
