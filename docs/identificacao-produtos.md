# Identificação de produtos em Compras e Conferência

## Especificação de aceite

- MAT-01. Comparar a identidade técnica antes de sugerir. Compartilhar a interpretação de modelo, componente, fabricante, cor, capacidade, rendimento, marca e variante entre os módulos. O código comercial complementa a descrição. Um código sozinho não pode anular um conflito. Separar ausência de compra elegível, incompatibilidade, revisão e insuficiência de saldo. Ratear solicitações equivalentes pela ordem do lote, criação e ID.
- MAT-02. Guardar a evidência da confirmação sem depender da sobrevivência da movimentação. Distinguir orçamento de recebimento, limitar ao fornecedor e empresa e revalidar características e saldo. Exigir revisão se o histórico divergir. A decisão final continua humana.
- MAT-03. Importar a nota com novas compras e sem vínculos prévios. Comparar sugestão, plano SQL, gravação e saldos por solicitação sob concorrência. Respeitar o menor valor entre físico, faturado e saldo efetivamente comprado.

## Governança permanente de limpeza e aprendizado

Toda limpeza operacional, mesmo sem ressalva no pedido, deve preservar o conhecimento validado de associação. Separe movimentações de equivalências confirmadas, aliases, códigos de fornecedor, regras de normalização e compatibilidades validadas. Preserve empresa, fornecedor, origem, autoria e estado de validação. Rascunhos, rejeições e associações incorretas ou revogadas não são conhecimento válido. Conflitos exigem revisão.

Antes de limpar, inventarie as fontes permanentes e as confirmações ainda dependentes de dados operacionais. Não prossiga se a limpeza puder apagar aprendizado, inclusive por cascata, FK, trigger ou vínculo indireto. Compare o conteúdo antes e depois e teste a reutilização em ambiente isolado. A exclusão do conhecimento exige autorização específica e independente da autorização para limpar movimentações.

A tabela `confirmed_product_matches` guarda evidências comerciais com origem, código, descrições, identificadores de proveniência, ator e data, sem dependências de exclusão. A tabela `product_equivalences` e as regras versionadas também são permanentes. Não truncar o esquema. Após identificar um erro, segregar a evidência por `revoked_at` sob controle administrativo. A RPC ignora revogações. Exclusão requer autorização própria. A memória de orçamento vem de parcelas aceitas ou corrigidas. A de conferência vem de alocações locais positivas com plano confirmado. Nenhuma leitura direta pelo cliente. O histórico filtrado não dispensa a revisão do orçamento ou a confirmação final da conferência.

## Evidências da apresentação em 29/12/2026

A consulta de leitura encontrou uma nota importada, sete itens sem catálogo, oito solicitações abertas no lote 1 confirmado, oito compras, três clientes, nenhum orçamento, nenhum rascunho ou alocação. As oito compras pertenciam à empresa e ao fornecedor corretos. O saldo a receber somava 73. Não houve descarte indevido por lote, status, empresa ou fornecedor.

| Item                   | Faturado | Conferido no relato | A receber antes | Prévia corrigida sem histórico                        |
| ---------------------- | -------: | ------------------: | --------------: | ----------------------------------------------------- |
| CB541 C                |        2 |                   2 |               0 | Sem compra identificada                               |
| CB542 Y                |        2 |                   2 |           1 + 1 | 2, YL e Yellow                                        |
| CB543 M                |        2 |                   2 |               2 | 2, prefixo CB separado                                |
| CB540 BK               |        2 |                   2 |           2 + 2 | 2 para o primeiro cliente                             |
| CE285-A                |       46 |                  45 |              45 | CE285 sem sufixo exige revisão                        |
| Lâmina DB HP 1010      |       10 |                  10 |              10 | 10, HP1010 separado em fabricante e referência        |
| Lâmina DB Samsung D203 |       10 |                  10 |              10 | 10, componente identificado mesmo sem a palavra toner |

As solicitações do CB540 entraram às 14h17min05s e 14h18min52s UTC. A posterior mantém duas unidades a receber. A falta física de uma unidade em CE285A não cria uma compra adicional. A demanda atual por ele é de 45. A prévia real pode chegar a 71 com essa equivalência confirmada. Não remanejar CB540 para CB541.

A mesma reprodução em 120908c e 72981d5 produziu quatro unidades automáticas. Não há evidência de regressão causada pela leitura de PDF. A prévia relatada de 16 incluía CB543 e D203, disponíveis para seleção na versão anterior. Sem rascunho persistido não se pode reconstruir os cliques. O histórico anterior de 74 distribuídas não demonstra seleção automática. O teste antigo de vínculos enviava os candidatos diretamente à RPC. Ele testava a gravação e pulava a decisão de sugestão.

O catálogo e as equivalências cadastrais estavam vazios. Não há evidência de exclusão de equivalências permanentes. O aprendizado de Compras era reconstruído de orçamentos e solicitações. Vínculos locais pertenciam à conferência. A limpeza eliminava essas fontes operacionais. A nova memória começa com confirmações válidas, sem inventar dados anteriores.

## Métricas reproduzíveis

Medição por linha com demanda conhecida, antes da confirmação obrigatória. FN significa item esperado sem sugestão automática. A ausência de compra do CB541 e a referência incompleta CE285 ficam fora da base segura da apresentação. FP significa sugestão para produto errado. A coluna de revisão conta linhas que requerem intervenção além da confirmação final.

| Amostra                                                     | Produtos identificados | Unidades distribuídas |  FP |  FN | Revisão                                                  |
| ----------------------------------------------------------- | ---------------------- | --------------------- | --: | --: | -------------------------------------------------------- |
| Apresentação, código anterior sem vínculos                  | 2/5 seguros            | 4/73 (5,5%)           |   0 |   3 | 2 selecionáveis, 2 sem opção entre as compras existentes |
| Apresentação, código novo sem memória                       | 5/5 seguros            | 26/73 (35,6%)         |   0 |   0 | 1 referência incompleta                                  |
| Apresentação, equivalência CE285 confirmada na simulação    | 6/6                    | 71/73 (97,3%)         |   0 |   0 | 0 na reutilização                                        |
| Compras completas, anterior                                 | 3/7                    | 6/73 (8,2%)           |   0 |   4 | 3 selecionáveis e 1 sem opção                            |
| Compras completas, novo sem memória e após limpeza simulada | 7/7                    | 73/73                 |   0 |   0 | 0                                                        |

A observação manual de 4/7 e 16/73 (21,9%) mede outra etapa. Há uma incerteza de referência na apresentação e nenhuma nos dois lotes controlados. Os resultados se limitam às amostras. Não estimam precisão geral.

## Validação e roteiro

- `node --test src/features/receiving/domain/productMatching.test.js` reproduz a demanda da apresentação, conflitos, históricos e equivalências. `node scripts/check-integrated-db.mjs` cria PostgreSQL descartável, importa XML sintético 827638 pelo caminho de importação e compara 14 destinos. Usa dois lotes, duas parcelas de compra por cliente no toner, 74 faturadas, 73 físicas, 37 + 36 alocadas, uma falta e nenhuma unidade sem destino. A limpeza em transação só ocorre no banco descartável. Não usar o teste em homologação.
- Os XMLs locais 832126 e 361338 cobrem a importação de 14 e 8 itens em `scripts/feature08.mjs`. A simulação do orçamento 360359 cobre rateio 2 + 3 no Chrome. São verificações adicionais de regressão. Não são amostras de precisão da distribuição da 827638.
- Eduardo deve abrir a empresa BR Comércio, consultar as pendências do lote 1 e abrir a NF-e já importada pela lista da Conferência. Informar 45 no CE285A e confirmar os outros seis valores físicos. Conferir 26 na prévia, prioridade do CB540 e o diagnóstico do CB541. Se o produto comprado for realmente a variante A, marcar o vínculo CE285 e verificar 71 por produto e cliente. Em caso de dúvida manter em revisão. Conferir os saldos antes de qualquer finalização. A demonstração original permanece reservada ao aceite.

## Implantação de 29/12/2026

A migration `20261229180000_product_matching.sql` foi aplicada somente em Import-Laser-NF-e (`fqippqnarynmtxwbkurx`). O rótulo de branch padrão da CLI é `production`, conforme [ambiente documentado](homologacao-integrada.md). A identidade foi conferida pelo projeto remoto, pela referência e pelo Vite. Nenhuma publicação do ambiente de produção da empresa. O dry-run posterior retornou zero migrations pendentes.

O banco passou de 51 para 52 versões. As 30 comparações preservaram o conteúdo de 28 tabelas (142 registros), as 20 políticas e as 51 versões anteriores. Dois gatilhos ativos, RLS habilitada, escrita e leitura diretas bloqueadas. A memória iniciou vazia porque não havia orçamento aceito nem plano finalizado. A NF-e permaneceu importada, com XML preservado. Uma consulta administrativa em transação de leitura confirmou os saldos por linha de 0, 2, 2, 4, 45, 10 e 10 e verificou dez pares na Conferência e nove em Compras. A referência incompleta é revisável somente na Conferência.

A revisão independente encontrou quatro problemas. O commit `c96af49` incluiu a carga idempotente de confirmações anteriores compatíveis, a revisão de histórico divergente com candidato único e as proteções contra sufixo, cores e versões conflitantes. A prova em árvore limpa passou e a verificação TLC retornou zero erros e avisos. Na árvore de trabalho, 246 testes da aplicação, 6 do conector e 36 da suíte fiscal passaram. Build de desenvolvimento aprovado com aviso de tamanho dos pacotes. PostgreSQL descartável e Chrome isolado cobriram o fluxo integrado. Os testes de interface acompanham os checkboxes multilote e aguardam a rota e o foco antes de digitar a chave.

Em contingência, voltar a interface e restaurar as duas funções anteriores em transação controlada, removendo apenas os novos gatilhos e suspendendo a RPC de memória. Preservar a tabela protegida e todas as evidências. Exigir autorização específica antes de qualquer exclusão de conhecimento. Nenhuma reversão foi executada. O aceite de Eduardo segue pendente.
