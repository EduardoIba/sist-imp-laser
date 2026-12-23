# Compras após homologação

## Implantação

Em homologação já foram aplicadas, em ordem, 20261217090000_company_history.sql e 20261217091000_purchase_validation.sql antes do frontend. A primeira migração restringe leitura direta de purchase_entries e publica list_company_purchases. A segunda substitui record_company_purchase. Nenhuma regrava compras históricas. O fluxo legado continua usando load_buyer_workspace.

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

## Pendência obrigatória antes da produção

- [x] **Implementação local do cancelamento de reservas.** Cobertura em banco descartável para reserva aberta, fechada e parcialmente consumida.
- [ ] **Publicar e verificar a proteção antes da produção.** O ambiente compartilhado ainda depende de autorização para a migration `20261223160000_inspection_followup.sql` e para o frontend. Não liberar produção com a versão anterior.

### Regras de reserva e cancelamento

Em Compras → Pendências, localizar a SOL e a reserva, selecionar Cancelar reserva, informar o motivo e confirmar Liberar saldo reservado. A operação libera de uma só vez o restante não comprado. Uma reserva de cinco com duas compradas libera três. Uma reserva totalmente consumida não admite cancelamento.

Comprador ou Master com acesso à empresa ativa pode executar a operação. O evento privado registra reserva, empresa, executor, quantidade, motivo e data. A auditoria referencia a solicitação. A trava sobre a solicitação serializa compra, reserva e cancelamento. Se o saldo mudou, recarregar antes de decidir novamente. Em falha de comunicação, conferir o estado atualizado.

O lote fechado, a reserva original, a SOL, sua prioridade, as parcelas de compra, os recebimentos e a distribuição permanecem intactos. O saldo livre volta à solicitação de origem. Continua valendo uma reserva por solicitação e lote de destino. O evento de cancelamento não cria outra solicitação.

## Backlog da Feature 09

O saldo livre a comprar desconta compras ativas e reservas ainda comprometidas. O comprado a receber desconta entregas já distribuídas. Ocorrências ficam em seção própria de Pendências. **Comprado aguardando recebimento aceito com ressalva** por validação automatizada, sem teste manual por ausência de dados. Ver [critérios e evidências](feature-09.md).

## Complemento da PR #7

As três migrations abaixo também foram aplicadas em homologação. Em novo ambiente, respeite a sequência antes de publicar o frontend. Consulte o [HANDOVER](HANDOVER.md) para verificação e aceite pendente.

1. `20261217150000_master_sales.sql` habilita cadastro, consulta de fornecedores e identificação do autor no histórico. Mantém os limites de acesso dos perfis operacionais.
2. `20261217151000_sales_interventions.sql` valida empresa, autoria, bloqueios e cancelamento integral. O Master precisa enviar a empresa no cancelamento individual. A assinatura antiga permanece para os perfis operacionais autorizados. Cancelamento e edição compartilham a trava do envio. A auditoria existente registra o executor autenticado.
3. `20261217152000_request_codes.sql` cria a tabela interna `request_codes`, uma sequência e um gatilho diferido. A carga inicial exige uma trava temporária contra escritas em `purchase_requests`, com limite de espera de três segundos. Conflitos de empresa no mesmo envio interrompem a migração. Nenhuma compra ou solicitação precisa ser regravada.

O código SOL tem no mínimo seis dígitos. A sequência global admite saltos. O envio original determina o código comum. Sem envio, o UUID do produto solicitado determina uma origem individual. A função de histórico mantém o UUID em `request` e acrescenta `request_code`. Ao reverter a aplicação, preservar o mapa e a sequência para não renumerar.

### Testes isolados

Com as ferramentas locais da seção anterior, executar `node scripts/check-master-sales-db.mjs` e `node scripts/check-master-sales-ui.mjs`. O primeiro usa PostgreSQL temporário com parte do schema do projeto e identidade simulada. O segundo usa Chrome com API simulada.

### Homologação manual pendente

- Com o Master, abrir Vendas, cadastrar dois produtos fictícios, localizar o envio no histórico e voltar a Compras.
- Em solicitação de teste de outro vendedor, editar um item elegível. Conferir autor original e executor no registro de auditoria.
- Em envio misto, conferir bloqueio do cancelamento integral e permitir apenas o produto elegível. Em envio totalmente aberto, testar o modal de cancelamento e a persistência.
- Em Compras efetivadas, comparar códigos entre produtos e parcelas. Recarregar e trocar a empresa. Conferir estabilidade e ausência de dados cruzados.

### Dívida técnica de formatação

- Em 22/12/2026, antes da implementação fiscal, `npm.cmd run format:check` apontou 203 arquivos. Com finais de linha automáticos, restaram 34 avisos. Separar diferenças de checkout Windows, arquivos locais gerados e ajustes reais de estilo antes de uma correção dedicada.
- A exceção de formatação abrange apenas a Feature 08. A configuração global, a compilação e as suítes completas permanecem iguais.

### Backlog de revisão visual

- Padronizar as barras laterais do perfil Master entre módulos, usando Compras como referência visual e de navegação. Preservar as permissões e ações de cada módulo. Implementação adiada.
