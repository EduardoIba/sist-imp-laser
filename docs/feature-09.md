# Feature 09 · Conferência após homologação

## Encerramento técnico em homologação · 23/12/2026

**Feature 09 encerrada com ressalva de homologação manual.** Código `60630df` na branch `feat/homologacao-integrada`. Aplicada exclusivamente a migration [20261223160000_inspection_followup.sql](../supabase/migrations/20261223160000_inspection_followup.sql) no projeto Import-Laser-NF-e (`fqippqnarynmtxwbkurx`). O nome `production` identifica na CLI a branch padrão desse ambiente compartilhado. Simulação anterior com uma migration e posterior sem pendências. De 45 para 46 versões, sem seed, alterações de roles ou Vault.

### Especificação final e provas

| Critério | Regra de aceite                                                                                                                                                                                                                                     | Evidência automatizada                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| END-01   | Um cartão por linha fiscal logo após a distribuição. O contador mede itens. Motivos distintos, quantidades, diferença (conferido menos faturado), situação e resolução ficam juntos. Código e descrição vêm da NF-e, inclusive sem produto interno. | feature09.test.js e check-feature08-ui.mjs              |
| END-02   | Compras → Pendências reúne ocorrências por empresa, com filtro e resolução. Cliente, lote original e SOL só aparecem com vínculo comprovado. A ocorrência não cria demanda nem é somada aos saldos.                                                 | check-master-sales-ui.mjs e check-integrated-db.mjs     |
| END-03   | Comprador e Master confirmam o cancelamento do saldo restante, informando motivo. A empresa e o saldo esperado são validados na gravação.                                                                                                           | check-master-sales-ui.mjs e check-integrated-db.mjs     |
| END-04   | Compra e cancelamento usam a mesma trava. Repetição, falta de acesso, reserva esgotada ou alteração de saldo impedem nova liberação.                                                                                                                | check-integrated-db.mjs com sessões concorrentes        |
| END-05   | Prioridade, distribuição, histórico e saldos separados. Comparação de nota, linhas, contagens, ocorrências e destinos da simulação 361338 antes e depois das operações.                                                                             | PostgreSQL descartável e Chrome com respostas simuladas |

**Aceite com ressalva.** O responsável aceitou o saldo comprado aguardando recebimento por validação automatizada. Não houve homologação manual por falta de massa. A simulação separa quatro unidades livres para comprar de quatro já compradas a receber, em duas parcelas de duas. A interface exibe o saldo por empresa, fornecedor, cliente, lote e SOL. Não há repetição manual exigida nesta etapa.

### Resultado da implantação final

- Antes e depois, os resumos de conteúdo das 25 tabelas originais coincidiram, incluindo as colunas de confirmação. Os 523 registros anteriores, as 20 políticas de acesso e as 45 versões históricas ficaram intactos. As 26 tabelas atuais têm RLS ativo. Nenhum acesso direto de PUBLIC, anon ou authenticated às relações privadas de reservas.
- Foram preservadas 33 solicitações, 14 parcelas de compra, 9 alocações e 2 conferências finalizadas. Totais de 142 unidades compradas, 122 alocadas e 20 a receber em dois grupos. Nenhuma divergência de saldo, compra ou alocação órfã. A NF-e 361338 permanece finalizada com 8 linhas, 352 unidades fiscais, distribuição 117 + 5 e 4 ocorrências.
- As funções purchase_occurrences e cancel_purchase_reservation coincidem com o SQL testado. A API negou chamadas anônimas a ambas com HTTP 401 e SQLSTATE 42501. Não havia reservas no destino. A validação de escrita, autorização por perfil, isolamento e concorrência ocorreu em PostgreSQL descartável. Uma reserva de cinco com duas compradas liberou somente três. Na disputa de compra e cancelamento, uma única operação venceu. Nenhuma gravação comercial de teste foi feita em homologação.
- O [Vite de homologação](http://localhost:5173/) serviu os três módulos atualizados. As suítes de Conferência, Master/Vendas e Compras passaram nesse endereço com chamadas externas interceptadas. As nove suítes de regressão passaram, incluindo 36 testes fiscais. TLC aprovou cinco critérios e três verificações de compilação e testes, sem falhas. Revisão independente aprovada no mesmo código. Nenhuma consulta fiscal paga.
- A proteção de reservas foi implantada e verificada em homologação. O bloqueio funcional da Feature 09 foi resolvido. A autorização de produção é uma decisão separada. A Feature 10 pode ser planejada em seguida e não foi iniciada.

### Contingência

Suspender compras, reservas e cancelamentos e conferir a última versão. Antes da implantação foram guardadas a definição e as permissões da visão reservation_balances. Para conter uma falha após a aplicação, restringir as novas RPCs por migração compensatória autorizada e preservar tabela, eventos e auditoria. Sem cancelamentos, o frontend anterior `d4954bf` é compatível com as colunas originais. Se já houver liberações, manter o cálculo líquido e corrigir adiante. Restaurar uma visão que ignore cancelamentos poderia comprometer o mesmo saldo novamente. Reconciliar as parcelas e repetir as provas antes de retomar gravações.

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

## Histórico da primeira implantação de 23/12/2026 e reversão

Destino confirmado pelo README, registro da implantação anterior, configuração do Vite, CLI e nota de referência. Import-Laser-NF-e é o projeto compartilhado de desenvolvimento e homologação. A CLI identifica a branch padrão como `production`. Não havia branch de prévia nem finalização ativa. A simulação encontrou apenas `20261223090000_inspection_review.sql`. Aplicada sem seed, atualização de roles ou Vault. O histórico passou de 44 para 45 versões, sem pendências.

- Comparação antes e depois por tabela, com contagem e resumo do conteúdo das colunas originais. Os 523 registros, as 20 políticas e as 44 versões anteriores permaneceram iguais. RLS ativo nas 25 tabelas. Nenhuma alocação órfã ou diferença entre alocações e totais por solicitação. Nenhum plano retroativo.
- NF-e 361338 finalizada antes e depois, oito linhas, 352 unidades fiscais, distribuição 117 + 5 e quatro ocorrências originais. Nenhuma consulta fiscal externa.
- A API recusou chamadas anônimas a `review_inspection` e `receiving_details` com HTTP 401 e SQLSTATE 42501. A finalização direta e a escrita interna seguem inacessíveis aos perfis da aplicação. Em transação somente leitura, a função de compatibilidade aceitou Verde e Green e recusou Verde e Laranja.
- Frontend `6cb6983` compilado em modo development e servido pelo Vite já ativo em [localhost:5173](http://localhost:5173/). Aviso de pacotes acima de 500 kB. As suítes de Conferência, Master/Vendas e Compras passaram no endereço ativo com as chamadas externas interceptadas. As 28 verificações da versão foram aprovadas antes da implantação. Não foram feitas gravações de teste no banco compartilhado.

Para reversão, suspender finalizações. Preservar colunas, planos e auditoria. Restaurar em migração compensatória as definições e permissões anteriores de compatible_purchase, save_inspection e finalize_inspection, restringir as novas RPCs e retornar o frontend compatível. As definições e permissões anteriores foram salvas localmente fora do controle de versão. Não reabrir notas. Manter a finalização suspensa até validar a correção.

## Aceite dirigido em homologação

Roteiro histórico da primeira implantação. Não há novos testes manuais exigidos para encerrar a Feature 09. Para referência, entrar como Master ou Conferente. Selecionar a empresa recebedora. Na implantação não havia NF-e validada em aberto. Executar os três primeiros passos sem gravar alterações. Para os demais, reservar uma nota de teste aberta com compras compatíveis, sem adquirir XML, alterar o lote 3 ou reutilizar a nota finalizada.

| Tela                                             | Ação                                                                                                  | Resultado esperado                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1. Conferência → Histórico                       | Localizar a Potencial 361338 e clicar em Ver conferência                                              | Aviso de somente leitura, oito itens e nenhuma ação de edição ou finalização                                            |
| 2. Distribuição registrada                       | Alternar Por produto e Por cliente. Ler Pendências e divergências                                     | 122 distribuídas, 117 e 5 por cliente. Conferir os quatro registros históricos separadamente dos indicadores calculados |
| 3. Compras → Pendências e Orçamentos, com Master | Conferir saldos por SOL e abrir um orçamento disponível sem confirmar                                 | Saldos a receber separados dos saldos a comprar. Quando aplicável, rateio sugerido e produto sem solicitação            |
| 4. Conferência → Histórico → Abrir               | Na nota de teste, comparar a previsão antes de contar. Marcar, desmarcar, editar e reabrir o rascunho | Previsão por prioridade, restauração da contagem anterior e edição preservada. UN admite zero e inteiros                |
| 5. Finalizar conferência                         | Em linha com cinco compradas e três faturadas, informar quatro e cancelar o aviso                     | Três distribuídas na prévia, uma sem destino e duas a receber. Cancelar conserva rascunho e saldos                      |
| 6. Finalizar mesmo assim                         | Confirmar apenas na nota de teste. Reabrir o histórico e verificar Compras                            | Uma única distribuição, confirmação registrada, leitura bloqueada para edição e saldo correto por SOL                   |

## Limites do aceite

A simulação não certifica o provedor, a assinatura dos XMLs nem o ambiente de produção. As responsabilidades do cadastro fiscal e os relatórios por setor permanecem inalterados. A revisão visual global permanece fora do escopo.
