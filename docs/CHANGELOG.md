# Histórico funcional do Import Laser

## 29/12/2026 · Versão integrada para homologação

- Em Nova conferência, a conclusão da navegação preserva a chave de acesso digitada ou lida logo após abrir o formulário. A limpeza ao iniciar outra conferência continua ativa.
- Compras consolida a solicitação de orçamento pelo saldo elegível, preservando preços, referências e seleção. Os indicadores de Conferência abrem as telas existentes com filtros compatíveis.
- A branch `feat/homologacao-integrada` reúne essas correções, o leitor de PDF, o rateio multilote, os recebimentos posteriores e a memória de equivalências. O aceite manual da identificação de produtos continua pendente.
- Para executar localmente, siga as instruções do [README](../README.md#executar) nessa branch. A atualização do repositório não executa migrations nem publica a aplicação.

## 29/12/2026 · Compras e Conferência · Identificação de produtos

- Identificação compartilhada por modelo e atributos, motivos de não distribuição e revisão explícita de referências incompletas. As solicitações compatíveis mantêm a prioridade individual.
- Equivalências confirmadas passam a ter memória independente por empresa, fornecedor e origem. A governança permanente em AGENTS.md exige preservar conhecimento validado nas limpezas e autorização separada para excluí-lo.
- Migration `20261229180000_product_matching.sql` aplicada em homologação. As 30 comparações preservaram a apresentação. A reprodução isolada da 827638 com compras completas distribuiu 73 de 73 unidades físicas. Na apresentação, faltam compras do CB541 e o CE285 exige revisão. [Evidências, métricas e roteiro de aceite](identificacao-produtos.md).

## 28/12/2026 · Compras · Leitura de orçamentos PDF

- O leitor reconhece descrições acima e abaixo dos valores e cabeçalhos com impostos. A revisão exibe a descrição original e a comercial de cartuchos de toner, mantendo a confirmação humana.
- Na simulação 360359, a referência 8331 retornou 5 unidades, base de R$ 20,608, IPI de 3,25%, unitário final de R$ 21,278 e total de R$ 106,39. O navegador isolado sugeriu 2 + 3. [Testes e critérios](orcamento-multilote.md).

## 28/12/2026 · Compras · Orçamentos multilote

- Correção do salvamento de Comprado com verificação da linha de controle e da revisão.
- Seleção de múltiplos lotes do mesmo fornecedor e empresa, com rateio confirmado por solicitação e valor único por linha. Sugestões consideram modelo, marca, cor, rendimento e parcelas confirmadas. [Regras e roteiro](orcamento-multilote.md).
- Migration `20261228210000_budget_lots.sql` aplicada uma vez em homologação. As 30 comparações de integridade passaram. A validação manual do orçamento da Potencial continua pendente.

## 28/12/2026 · Conferência · Navegação dos indicadores

- Histórico volta a mostrar apenas notas, com filtro removível de concluídas. Os cartões de pendências, saldo, divergências ativas e excesso abrem Pendências. Quantidade alocada abre Alocações em Relatórios de conferência. Empresa, período, fornecedor e busca acompanham a navegação. Quantidades fiscal e física continuam informativas.
- Eduardo homologou as duas visões de Alocações e o recebimento posterior de 1 CE285A para Teste B na NF-e 827638. Falta resolvida e origem identificada, com 74 unidades alocadas, 37 por cliente.

## 28/12/2026 · Conferência · Recebimentos posteriores

- Pendências permite ao Conferente e ao Master registrar entregas posteriores parciais ou integrais por falta faturada comprovada. A confirmação registra o responsável, a observação e o vínculo com a solicitação, sem alterar o XML ou a distribuição original.
- Histórico e Pendências oferecem atalhos pelo resumo. Alocações mostra as duas origens por cliente e por produto, com filtros, acesso à nota, CSV e impressão.
- A migration 20261228190000_late_receipts.sql é necessária. A pendência da NF-e 827638 fica reservada para o aceite manual de Eduardo. [Regras e roteiro](recebimento-posterior.md).

## 28/12/2026 · Compras · Solicitação de orçamento

- A mensagem de lotes fechados identifica fornecedor e empresa pelo cadastro, inclusive na cópia. Na ausência de nome, indica que a identificação está faltando.
- Gerar solicitação de orçamento exibe a mensagem diretamente no lote. A consolidação automática usa o saldo das linhas selecionadas ou, sem seleção, das linhas elegíveis visíveis. Copiar mantém o cabeçalho e não altera solicitações, compras ou vínculos.
- A comparação reconhece espaços, hífens, acentos e abreviações conhecidas. Modelos, cores, capacidades e rendimentos diferentes, referências duvidosas e preços distintos ou ausentes permanecem em linhas separadas.
- Em Chrome isolado, com os dados do lote 1 da Master obtidos em leitura, um clique consolidou 14 itens de dois clientes em 7 linhas e 74 unidades. O teste confirmou o conteúdo copiado sem abrir um diálogo.

## 23/12/2026 · Feature 10.1 em homologação

- Lotes fechados com cotação por saldo e preço, registro individual direto, edição de quantidade, preço e fornecedor, seleção por filtro e confirmação única em massa. Operações atômicas com proteção contra reenvio.
- Conferência reconhece grafias equivalentes de TN sem confundir toner com componentes. NF-e 830896 simulada com 12 unidades automáticas e duas dependentes de revisão. Nenhum vínculo real alterado.
- Código `0475469`, 48 migrations sincronizadas e 623 registros preservados. [Roteiro, evidências e contingência](feature-10-1/README.md). Aguardando aceite manual.

## 23/12/2026 · Feature 09 encerrada em homologação

- Aplicada `20261223160000_inspection_followup.sql` no Import-Laser-NF-e. Frontend `60630df` ativo no Vite de homologação. As 46 migrations estão sincronizadas.
- Validados o agrupamento fiscal, a centralização das ocorrências em Compras e o cancelamento auditado do saldo reservado. A implantação preservou 523 registros, 20 políticas e as duas conferências finalizadas. RLS ativo nas 26 tabelas.
- As nove suítes de regressão passaram. Escrita e concorrência foram testadas em banco isolado. O saldo comprado a receber mantém aceite automatizado com ressalva, sem teste manual. [Resultado técnico e limites](feature-09.md).
- Bloqueio funcional do cancelamento de reservas resolvido. Produção não autorizada. Feature 10 não iniciada.

## 23/12/2026 · Encerramento funcional da Feature 09 em código local

- Conferência agrupa motivos por item fiscal, mostra código, descrição e diferença e concilia o histórico com a prévia.
- Compras centraliza ocorrências em Pendências, com filtro por empresa e pesquisa. Saldo a comprar e comprado a receber permanecem separados.
- Comprador e Master podem cancelar o restante não comprado de uma reserva, com confirmação, motivo e auditoria. Preservadas as compras, a prioridade da SOL e os lotes fechados.
- Saldo comprado aguardando recebimento aceito com ressalva mediante testes automatizados. Não houve teste manual por falta de dados.
- [Migration e validações](feature-09.md) pendentes de publicação autorizada. A verificação da proteção no destino permanece obrigatória antes da produção.

## 23/12/2026 · Feature 09 implantada em homologação

- Migration `20261223090000_inspection_review.sql` aplicada no Supabase compartilhado Import-Laser-NF-e. As 45 versões estão sincronizadas. Frontend `6cb6983` disponível no [Vite de homologação](http://localhost:5173/).
- Os 523 registros originais e as 20 políticas permaneceram iguais. RLS ativo nas 25 tabelas. NF-e 361338 preservada, com 122 unidades distribuídas e quatro ocorrências históricas.
- [Validação e roteiro manual](feature-09.md#aceite-dirigido-em-homologação). Começar pelo histórico. Não havia nota validada aberta para o teste de gravação. **Cancelamento de reservas continua bloqueando a produção.**

## 23/12/2026 · Feature 09 em validação local

- Conferência com previsão por lote, associação automática com verificação de cor e tonalidade, limite pelo faturado, contagem inteira para UN e confirmação das exceções antes da gravação.
- Histórico com aviso de somente leitura e detalhes da distribuição. Compras mostra saldos a receber por SOL. Orçamentos distingue rateio e produto sem solicitação.
- [Cenários, reversão e roteiro de aceite](feature-09.md). Migration e frontend pendentes de implantação. Cancelamento de reservas obrigatório antes da produção.

## 22/12/2026 · Implantação em homologação

- Aplicadas as três migrations da integração de Vendas, Compras e Conferência. As 44 versões estão em dia. Os 437 registros anteriores foram preservados e o frontend local está disponível para [homologação manual](homologacao-integrada.md).
- [Cancelamento de reservas](compras-pos-homologacao.md#pendência-obrigatória-antes-da-produção) registrado como pendência obrigatória antes da produção.

## 22/12/2026 · Integração de Vendas, Compras e Conferência em validação local

- Conferência permite associar itens da nota às compras elegíveis sem cadastro global. A distribuição por prioridade respeita parcelas ativas, quantidade física e demanda. O rascunho mantém os vínculos locais.
- Orçamentos acompanham o lote e o fornecedor selecionados. Corrigida a leitura das oito linhas do PDF da Potencial. O rateio por cliente pode ser ajustado antes da confirmação.
- Compras ganhou Pendências, motivo de indisponibilidade e reserva parcial em outro fornecedor com fechamento obrigatório. A confirmação rápida sugere saldo e preço, permite edição e exige confirmação explícita. A solicitação de orçamento copia os saldos por fornecedor com preços opcionais.
- A revisão independente identificou dois casos corrigidos. Banco e interface rejeitam famílias incompatíveis mesmo com modelo e cor iguais. O rateio compara o preço com a referência de cada cliente. Capacidades fracionárias preservam o valor completo.
- PostgreSQL local reproduziu o cenário da NF-e 361338 com 122 distribuídas, 230 sem destino e 70 a comprar. A nota real foi usada somente para diagnóstico. Veja o [roteiro e as evidências](homologacao-integrada.md).

## 22/12/2026 · Melhorias de homologação implementadas localmente

- **Distribuição sugerida.** O indicador conta solicitações distintas com o identificador retornado pela consulta de pendências. Produtos sem vínculo fiscal original só entram na prévia após aceite explícito da substituição. A conferência de quantidade não substitui esse aceite.
- **Master.** Vendas, Compras, Conferência e Administração usam a largura, o espaçamento e as cores da sidebar de Compras. Corrigido o excesso de largura em telas pequenas. Relatórios seguem separados. O atalho de alertas do Master abre os relatórios de conferência.
- **Filtros.** A sessão mantém as buscas e situações de lotes e do histórico de Vendas, além dos filtros dos relatórios. A troca de empresa descarta os filtros anteriores.
- **Compras.** Abra um item em Solicitações recebidas ou Lotes de compra e clique em Histórico de compras. A lista mostra parcelas, fornecedor, SOL, datas, preços e totais do item na empresa ativa. O filtro usa o identificador do item, inclusive quando vários compartilham o SOL. O histórico geral permanece em Registros de compras. Lotes destacam o fornecedor e o saldo a comprar ao lado das ações.
- **Conferência.** Marcar Confirmar copia a quantidade da NF-e. Desmarcar restaura a entrada anterior. Digitar desmarca a linha. Status, indicadores e distribuição sugerida acompanham cada alteração. Um rascunho volta com os valores salvos e as caixas desmarcadas. A troca de tela deixou de limpar duas vezes a chave digitada.
- **Regressão local.** Chrome isolado validou a navegação, o login em cinco larguras, a importação de lotes de oito e quatro itens, a diferença de R$ 0,34 e duas parcelas do mesmo item. A prévia simulada com produto vinculado distribuiu 6 + 4 unidades e passou a 6 + 3 após editar a quantidade para nove. A distribuição real ainda precisa de homologação. Sem deploy, acesso ao Meu Danfe ou mudança de RLS.

## 22/12/2026 · Feature 08 e decisões de homologação

- **NF-e 827638 da Master.** O usuário validou a consulta por chave, os sete itens, as divergências, o rascunho, a finalização e o histórico. Falta validar a distribuição com produtos vinculados. Nenhuma nova consulta ao Meu Danfe nesta revisão.
- **Login.** Com 429 simulado, a mensagem “Muitas tentativas” apareceu e o botão voltou a habilitar após a espera, antes de o aviso desaparecer. O teste parou na linha 260 de `check-login-ui.mjs` porque exige a mensagem em `[role=alert]`. Verificar separadamente o bloqueio, a mensagem e a tentativa com credenciais inválidas.
- **Importação.** O teste parou na linha 154 de `check-import-ui.mjs` ao procurar “Relatórios”. A interface oferece “Relatórios de compras” e “Relatórios de conferência”. Os passos seguintes não foram validados nesta execução. Nenhuma asserção foi alterada.
- **Escopo confirmado antes da implementação.** Usar a sidebar de Compras como referência do Master, manter filtros e relatórios por setor e destacar fornecedor, saldo e ações em lotes. Exibir compras e parcelas por empresa e item, inclusive quando o SOL for compartilhado.
- **Decisão sobre a conferência.** Marcar copia a quantidade da NF-e apenas para a linha escolhida. Desmarcar restaura o valor anterior. Digitar desmarca e mantém o valor informado. Recalcular status, indicadores e distribuição sugerida a cada ação.

## 22/12/2026 · Pendências de homologação e regressão de referência

Levantamento anterior às novas alterações de interface. Fontes: [roteiro de homologação](HANDOVER.md#roteiro-manual-dos-últimos-ajustes) e [backlog de Compras](compras-pos-homologacao.md).

- **Master e SOL.** No navegador com serviços simulados, passaram cadastro em Vendas, navegação, edição, cancelamento e exibição do mesmo SOL nas duas parcelas. Na homologação manual, conferir autoria original e executor, bloqueio do cancelamento integral de envio misto, persistência do SOL após recarregar e isolamento ao trocar de empresa.
- **Compras.** Já existe histórico por empresa e parcela em Registros de compras. A regressão preservou a diferença de R$ 0,34 do caso 226040072.
- **Navegação.** Os setores compartilham a sidebar, mas usam contêineres diferentes. Compras é a referência. Os relatórios atuais têm destinos distintos em Compras e Conferência.
- **Login e importação.** O teste antigo de login procura um alerta que a tela exibe via Sonner. Rever o erro 429, a espera e as credenciais inválidas. O teste de importação procura o antigo botão Relatórios em dois pontos. Retomar as verificações seguintes de totais e histórico sem remover as asserções.
- **Conferência.** Master e Conferente abriram uma nota existente sem nova chamada à Edge no teste simulado. A confirmação individual estava pendente no levantamento inicial. Manter edição manual, indicação de faltas e atualização da distribuição sugerida.
- **Filtros e notificações.** Revisar consistência entre telas, perfis e empresas, mensagens de sucesso e erro e bloqueios de operação. A revisão geral permanece pendente.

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
