# MeuDanfe em homologação

## Feature 08 em ambiente de testes

Esta versão requer as migrations novas, a Edge e o frontend correspondentes. A implementação local não atualiza a instância remota. O CLI identifica a branch principal como produção. Confirmar o destino e obter autorização específica para implantação.

1. Em ambiente isolado com a base anterior completa, aplicar em ordem as migrations de prefixos `20261222150000`, `20261222151000` e `20261222152000`. Não reaplicar migrations anteriores. Testar `supabase/tests/meudanfe_lookup.sql` em banco descartável.
2. Verificar no servidor `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e `MEUDANFE_API_KEY`. Nunca enviar segredos ao navegador. Manter a verificação JWT. Coordenar a atualização com o tráfego suspenso para evitar a função antiga, que repetia envios.
3. Após autorização, publicar somente a função `meudanfe-lookup` e a versão correspondente da interface. Antes de liberar, testar com provedor simulado. A rota SEFAZ depende do conector e das funções A1 já configurados.

### Correção da abertura da conferência

Aplicar também a migration `20261222164500_feature08_distribution_rls.sql` após as três anteriores. Ela altera somente a condição da política `customers_read_company`. A view `distribution_items` mantém `security_invoker=true`. O PostgreSQL exige acesso às colunas usadas em subconsultas da política mesmo quando a distribuição está vazia. Por isso a política compara somente `r.customer_id` com `customers.id`. A RLS de `purchase_requests` já restringe a empresa e a autoria para vendedores. Manter essas duas políticas em conjunto. Não conceder acesso direto a `created_by` ou `company_id`.

Se a importação terminou e a abertura falhou, conferir a nota em **Histórico** na empresa correta. Em **Nova conferência**, a releitura da mesma chave encontra a nota local antes de chamar a Edge. Conferir os itens e distinguir o total de produtos do total fiscal, que pode incluir impostos. Não importar novamente nem excluir a nota para contornar falhas de leitura.

### Roteiro na interface

- Entrar como conferente vinculado ou administrador. Conferir a empresa ativa pelo CNPJ do destinatário. Confirmar fornecedores ativos.
- Em **Conferência → Nova conferência** (`/nova-conferencia`), clicar em **Importar XML**, escolher o arquivo descompactado e clicar em **Carregar XML**. Repetir para o segundo arquivo. Não enviar o ZIP.
- Conferir 14 e 8 linhas, códigos, descrições, unidades, quantidades, preços e totais. Não finalizar recebimento físico. Reler as chaves já importadas e confirmar abertura da mesma nota, sem duplicação no histórico.
- Em base de testes separada usar fixtures sintéticas com numeração ausente, repetida ou conflitante. Confirmar aviso específico e ausência de gravação parcial. A alternativa **Consultar SEFAZ (A1)** permanece explícita após consulta sem nota local.
- Para testar a aquisição automática, usar provedor simulado e uma chave ainda ausente da base local. A consulta por código de barras ou **Consultar NF-e** pode gerar custo com provedor real. Exigir autorização operacional prévia para esse teste. Não há confirmação manual a cada leitura.

### Custos e rastreabilidade

A [API v2](https://meudanfe.com.br/api) diferencia acervo e busca por chave. O servidor consulta a nota da empresa, a cópia permitida e o acervo. Apenas 404 inicial em chave sem histórico permite um PUT. Espera com até três GETs de acompanhamento em 18 segundos. Uma reserva bloqueia outra por cinco minutos para a chave, dois segundos no projeto e até 100 reservas por 24 horas. O histórico é por conta única do projeto. Um estado incerto ou reserva histórica impede reenvio automático mesmo após expiração. Se o acervo continuar indisponível, usar upload, A1 ou conciliar com o provedor. Não limpar marcadores para forçar nova busca.

A tabela privada `fiscal_events` registra operação, etapa e custo possível ou incerto. Uma reserva não comprova cobrança. Só o extrato do fornecedor confirma o débito. Com pg_cron ativo na instalação e rotina de limpeza habilitada, a cópia privada pode ser reutilizada por até 24 horas. O consumo exige autorização atual. A limpeza roda a cada cinco minutos. Sem agendamento, o servidor guarda o comprovante de recebimento e reutiliza o acervo via GET. Monitorar a execução do agendamento se habilitado. O XML aceito permanece em `invoice_xml_sources`.

### Evidência local

Usar Node 24, Python 3, Chrome e as ferramentas locais pg, @embedded-postgres/windows-x64 e playwright-core em `.specs/tools`. Definir `FEATURE08_ZIP` para o ZIP privado de homologação fora do Git. Executar `node --test --test-reporter=spec scripts/feature08.mjs supabase/functions/meudanfe-lookup/provider.test.mjs src/shared/api/supabaseApi.test.js` e `node scripts/check-feature08-ui.mjs`. O teste local usa PostgreSQL temporário, autenticação simulada, recorte do esquema e rollback. Nenhuma prova local certifica equivalência entre painel e API, assinatura digital, cobrança real ou integração A1 ao vivo.

## Contas Eduardo

Aplique `20261210122000_import_laser_homologation_identities.sql` somente no projeto de testes. Execute `supabase/tests/homologation_identities.sql` em uma base descartável antes de provisionar as contas. A reserva mantém o UUID Master existente e define três identidades operacionais distintas, todas com nome de perfil Eduardo.

No terminal privado, execute `node scripts/provision-eduardo.mjs --homologacao`. Informe a chave administrativa do projeto de testes, o UUID da empresa de homologação e as quatro senhas temporárias nos prompts mascarados. O script valida as reservas, atualiza credenciais das contas existentes, cadastra as ausentes e verifica o perfil e as permissões por sessão. Uma segunda execução reutiliza as mesmas identidades.

Na tela de login do projeto de testes, digite **Eduardo** e selecione **Vendas**, **Compras**, **Conferência** ou **Master**. A escolha identifica a conta. A autorização vem do Supabase Auth, do perfil e do vínculo com a empresa.
