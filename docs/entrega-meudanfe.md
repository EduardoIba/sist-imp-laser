# MeuDanfe em homologação

A consulta começa pela base da empresa. Se a nota não estiver cadastrada, a função `meudanfe-lookup` consulta o acervo da conta MeuDanfe. Se receber 404, solicita a busca pela chave. A API comercial usa o cabeçalho `Api-Key`, e o download fornece o texto do XML no campo JSON `data`. A consulta de uma chave ausente do acervo custa R$ 0,03 segundo o fornecedor. [Documentação oficial da API v2](https://meudanfe.com.br/documentacao)

## Ativação

1. Aplique as migrações versionadas `20261210120000_import_laser_meudanfe_lookup.sql` e `20261210121000_import_laser_budget_lot_scope.sql` no Supabase de testes.
2. Configure `MEUDANFE_API_KEY` nos segredos da função Edge. Gere a chave na Área do Cliente do MeuDanfe. Mantenha o segredo no backend.
3. Publique a função `meudanfe-lookup` e o frontend no ambiente de testes. A consulta SEFAZ existente fica disponível por ação explícita e segue as permissões e configurações fiscais da empresa.
4. Execute `supabase/tests/meudanfe_lookup.sql` em uma base de testes. Para homologar a API externa, use uma NF-e autorizada pela Import Laser para esse fim, com destinatário correspondente à empresa selecionada e fornecedor ativo no cadastro. Verifique a abertura da conferência, a correspondência dos produtos e a reutilização da nota em uma nova leitura.

A reserva é registrada em tabela privada com empresa, chave, usuário e horário. Os limites locais iniciais são de 100 reservas em 24 horas no projeto e cinco minutos entre reservas da mesma chave. A função realiza até três chamadas de busca ou acompanhamento, espaçadas em pelo menos dois segundos dentro da mesma consulta. A reserva acontece antes da chamada externa, inclusive quando o acervo do fornecedor já contém o XML. Os limites locais contam reservas e o fornecedor aplica sua própria tarifação.

O importador existente valida destinatário, emitente, dígito verificador e itens e preserva o XML original. A rota do MeuDanfe também exige uma chave correspondente no documento e no protocolo, com situação de autorização. A compatibilidade atual cobre chaves numéricas da NF-e modelo 55. O suporte ao CNPJ alfanumérico exige revisão do esquema fiscal existente.

## Contas Eduardo

Aplique `20261210122000_import_laser_homologation_identities.sql` somente no projeto de testes. Execute `supabase/tests/homologation_identities.sql` em uma base descartável antes de provisionar as contas. A reserva mantém o UUID Master existente e define três identidades operacionais distintas, todas com nome de perfil Eduardo.

No terminal privado, execute `node scripts/provision-eduardo.mjs --homologacao`. Informe a chave administrativa do projeto de testes, o UUID da empresa de homologação e as quatro senhas temporárias nos prompts mascarados. O script valida as reservas, atualiza credenciais das contas existentes, cadastra as ausentes e verifica o perfil e as permissões por sessão. Uma segunda execução reutiliza as mesmas identidades.

Na tela de login do projeto de testes, digite **Eduardo** e selecione **Vendas**, **Compras**, **Conferência** ou **Master**. A escolha identifica a conta. A autorização vem do Supabase Auth, do perfil e do vínculo com a empresa.
