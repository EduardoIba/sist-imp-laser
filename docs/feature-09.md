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

## Implantação futura e reversão

Sem implantação nesta rodada. Antes de publicar, salvar definições e privilégios das rotinas, conferir a versão anterior 20261222182000 e pausar finalizações. Aplicar 20261223090000_inspection_review.sql e atualizar o frontend na mesma janela. Validar perfis, totais de alocações e leitura de notas antigas. Em falha interromper novas gravações. Reverter a transação se aberta. Após commit, preservar colunas, planos e auditoria. Restaurar em migração compensatória as definições e permissões anteriores de compatible_purchase, save_inspection e finalize_inspection, restringir as novas RPCs e retornar o frontend compatível. Não reabrir notas. Manter a finalização suspensa até validar a correção.

## Aceite dirigido em homologação

1. Usar empresa e nota de teste já importada e aberta, com compras de dois clientes. Conferir previsão por produto e cliente antes de contar.
2. Marcar, desfazer, editar e reabrir rascunho. Simular sobra e cancelar a confirmação. Verificar os saldos inalterados.
3. Confirmar somente a nota de teste. Comparar distribuição e pendências no histórico e o saldo por SOL em Compras. Reabrir pelo histórico e conferir o aviso de somente leitura.
4. Em Orçamentos, revisar preço, rateio ajustável e produto extra. Não é preciso adquirir outro XML nem refazer a nota 361338.

## Limites do aceite

Validar em homologação o percurso com perfis reais. O aceite global ainda requer confrontar os cinco estados do backlog de Compras, indicadores, filtros e pendências simultâneas nos relatórios com a operação. O cadastro fiscal permanece com o Master e requer validação própria. A simulação local não valida o provedor fiscal, a assinatura de XMLs reais nem o ambiente remoto. Antes da produção permanece obrigatório tratar o cancelamento de reservas. A revisão visual global está fora deste escopo.
