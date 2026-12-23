# Feature 09 · Conferência após homologação

## Diagnóstico e desenho

O vínculo local exigia seleção por solicitação, mesmo com um único produto compatível. A prévia contava solicitações como pendências. Na leitura anterior da NF-e 361338 havia nove solicitações distribuídas em cinco linhas fiscais e quatro ocorrências. O indicador antigo media destinos distintos. O histórico não permite reconstruir todos os estados intermediários da tela. A consulta local sem tentativa posterior registrada também não comprova sozinha ausência de tráfego externo.

A nova estimativa usa o faturamento até a primeira contagem. Depois só entram quantidades conferidas. A prioridade é lote original, criação da solicitação e identificador. Linhas repetidas consomem o mesmo saldo. O limite por linha é o menor entre físico, faturado e saldo comprado elegível. Com cinco compradas, três faturadas e quatro conferidas, distribuir três, separar uma sem destino e manter duas a receber. Excedente e sem destino são dimensões da mesma unidade. Não somar os dois indicadores.

A revisão independente reproduziu associações indevidas de cores e tonalidades do mesmo modelo. Os testes F09-02 e SQL agora incluem verde e laranja, branco e cinza, magenta claro e magenta. Tintas com descrição divergente e cor desconhecida exigem revisão.

Antes, a RPC gravava diretamente ao finalizar. Agora save_inspection salva rascunhos. review_inspection executa a rotina real numa subtransação revertida e compara o plano confirmado com um novo cálculo sob trava. A confirmação grava itens, alocações, ocorrências, saldos de referência, operador e horário juntos. O histórico anterior conserva as alocações originais sem inventar saldos passados. Compras consulta o saldo atual por empresa. O vínculo local não cadastra produto global.

## Evidências reproduzíveis

| Cenários           | Execução local                                                                | Verificação                                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| T01–T04            | node --test src/features/receiving/domain/feature09.test.js                   | Identidade técnica, dois clientes, prioridade multilote e exclusão de origens inelegíveis                                              |
| T05–T10 e T20      | Mesmo comando                                                                 | Falta física, faturamento parcial, excesso, destino insuficiente, ausência de vínculo, inteiros, frações legítimas e duas linhas       |
| T11–T12 e T15      | node scripts/check-feature08-ui.mjs                                           | Checkbox, rascunho, cancelamento, reconsulta somente leitura e interceptação de provedores                                             |
| T12–T14 e T16      | node scripts/check-integrated-db.mjs                                          | Simulação sem gravação, limite fiscal, confirmação, plano divergente, reenvio concorrente, autoria e RPC direta                        |
| T17 e T21          | Mesmo banco descartável                                                       | Oito linhas sintéticas, 352 fiscais, nove solicitações atendidas, 117 + 5 distribuídas, 230 sem destino, 70 a comprar e zero a receber |
| T18–T19            | node scripts/check-purchases-ui.mjs                                           | PDF sintético, rateio 4 + 106 ajustado para 3 + 107, extra sem confirmação automática                                                  |
| T21 e complementos | node scripts/check-master-sales-ui.mjs e node scripts/check-regression-ui.mjs | Histórico por empresa, relatórios por setor, saldo por SOL, login, importação e larguras de 320 a 1920 px                              |

## Implantação de 23/12/2026 e reversão

Destino confirmado pelo README, registro da implantação anterior, configuração do Vite, CLI e nota de referência. Import-Laser-NF-e é o projeto compartilhado de desenvolvimento e homologação. A CLI identifica a branch padrão como `production`. Não havia branch de prévia nem finalização ativa. A simulação encontrou apenas `20261223090000_inspection_review.sql`. Aplicada sem seed, atualização de roles ou Vault. O histórico passou de 44 para 45 versões, sem pendências.

- Comparação antes e depois por tabela, com contagem e resumo do conteúdo das colunas originais. Os 523 registros, as 20 políticas e as 44 versões anteriores permaneceram iguais. RLS ativo nas 25 tabelas. Nenhuma alocação órfã ou diferença entre alocações e totais por solicitação. Nenhum plano retroativo.
- NF-e 361338 finalizada antes e depois, oito linhas, 352 unidades fiscais, distribuição 117 + 5 e quatro ocorrências originais. Nenhuma consulta fiscal externa.
- A API recusou chamadas anônimas a `review_inspection` e `receiving_details` com HTTP 401 e SQLSTATE 42501. A finalização direta e a escrita interna seguem inacessíveis aos perfis da aplicação. Em transação somente leitura, a função de compatibilidade aceitou Verde e Green e recusou Verde e Laranja.
- Frontend `6cb6983` compilado em modo development e servido pelo Vite já ativo em [localhost:5173](http://localhost:5173/). Aviso de pacotes acima de 500 kB. As suítes de Conferência, Master/Vendas e Compras passaram no endereço ativo com as chamadas externas interceptadas. As 28 verificações da versão foram aprovadas antes da implantação. Não foram feitas gravações de teste no banco compartilhado.

Para reversão, suspender finalizações. Preservar colunas, planos e auditoria. Restaurar em migração compensatória as definições e permissões anteriores de compatible_purchase, save_inspection e finalize_inspection, restringir as novas RPCs e retornar o frontend compatível. As definições e permissões anteriores foram salvas localmente fora do controle de versão. Não reabrir notas. Manter a finalização suspensa até validar a correção.

## Aceite dirigido em homologação

Atualizar a página e entrar como Master ou Conferente. Selecionar a empresa recebedora. Na implantação não havia NF-e validada em aberto. Executar os três primeiros passos sem gravar alterações. Para os demais, reservar uma nota de teste aberta com compras compatíveis, sem adquirir XML, alterar o lote 3 ou reutilizar a nota finalizada.

| Tela                                             | Ação                                                                                                  | Resultado esperado                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1. Conferência → Histórico                       | Localizar a Potencial 361338 e clicar em Ver conferência                                              | Aviso de somente leitura, oito itens e nenhuma ação de edição ou finalização                                            |
| 2. Distribuição registrada                       | Alternar Por produto e Por cliente. Ler Pendências e divergências                                     | 122 distribuídas, 117 e 5 por cliente. Conferir os quatro registros históricos separadamente dos indicadores calculados |
| 3. Compras → Pendências e Orçamentos, com Master | Conferir saldos por SOL e abrir um orçamento disponível sem confirmar                                 | Saldos a receber separados dos saldos a comprar. Quando aplicável, rateio sugerido e produto sem solicitação            |
| 4. Conferência → Histórico → Abrir               | Na nota de teste, comparar a previsão antes de contar. Marcar, desmarcar, editar e reabrir o rascunho | Previsão por prioridade, restauração da contagem anterior e edição preservada. UN admite zero e inteiros                |
| 5. Finalizar conferência                         | Em linha com cinco compradas e três faturadas, informar quatro e cancelar o aviso                     | Três distribuídas na prévia, uma sem destino e duas a receber. Cancelar conserva rascunho e saldos                      |
| 6. Finalizar mesmo assim                         | Confirmar apenas na nota de teste. Reabrir o histórico e verificar Compras                            | Uma única distribuição, confirmação registrada, leitura bloqueada para edição e saldo correto por SOL                   |

## Limites do aceite

Validar em homologação o percurso com perfis reais. O aceite global ainda requer confrontar os cinco estados do backlog de Compras, indicadores, filtros e pendências simultâneas nos relatórios com a operação. O cadastro fiscal permanece com o Master e requer validação própria. A simulação local não valida o provedor fiscal, a assinatura de XMLs reais nem o ambiente remoto. Antes da produção permanece obrigatório tratar o cancelamento de reservas. A revisão visual global está fora deste escopo.
