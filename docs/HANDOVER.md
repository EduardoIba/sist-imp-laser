# Import Laser | Continuidade do desenvolvimento

**23/12/2026 · Feature 10.1 em homologação, aguardando aceite.** Código `0475469`, branch `feat/homologacao-integrada`, [frontend local](http://localhost:5173/), Import-Laser-NF-e com 48 migrations. Começar pela cotação de um lote fechado. Recarregar a página se já estava aberta. [Roteiro e validações](feature-10-1/README.md). Preservar a NF-e 830896 e revisar o modelo 2612 antes de qualquer vínculo. Sem novas melhorias ou produção até decisão do responsável.

## Histórico da Feature 09

**23/12/2026 · Feature 09 encerrada em homologação.** Código `60630df`, branch `feat/homologacao-integrada`. O [frontend local](http://localhost:5173/) e as 46 versões do Supabase estão sincronizados até `20261223160000_inspection_followup.sql`. Agrupamento por item, ocorrências em Compras → Pendências e cancelamento de reservas validados. [Especificação, provas e contingência](feature-09.md).

Os 523 registros anteriores permaneceram intactos. Preservar o lote 3 e a NF-e 361338. Saldo comprado a receber aceito mediante automação, sem teste manual por falta de massa na rodada original. Não há repetição manual exigida. Nenhuma implantação em produção foi autorizada.

Revisão de 18/12/2026 · [PR #7](https://github.com/EduardoIba/sist-imp-laser/pull/7) · base `main` em `1457238` · código revisado em `f3d0451`.

A aplicação acompanha pedidos internos de produtos, cotação, compra e conferência de NF-e por empresa. O banco de homologação já recebeu as cinco migrations da PR. Os fluxos principais de 04, 06 e 07 tiveram aprovação manual. **Master em Vendas e códigos SOL aguardam homologação manual.** O responsável autorizou a integração antes da homologação geral. Comece pela configuração local e pelo planejamento abaixo. Confira a versão do frontend, pois o banco atualizado sozinho não muda o menu.

## Primeira execução

Use Git, Node 24 e npm. Após a integração da PR #7, obtenha a entrega pela main. Para clone novo, use os comandos abaixo. Quem já tem o projeto deve conferir git status, preservar o trabalho local e usar git switch main seguido de git pull --ff-only origin main antes de instalar.

```powershell
git clone --branch main https://github.com/EduardoIba/sist-imp-laser.git
cd sist-imp-laser
npm.cmd ci
npm.cmd --prefix services/sefaz-connector ci
npm.cmd run dev -- --host 127.0.0.1
```

A suíte da raiz também descobre os testes do conector SEFAZ. Instale as dependências nos dois diretórios antes de executar `npm.cmd test`. Não é preciso iniciar o serviço para os testes locais.

Abra a URL do Vite. Sem configuração de nuvem, o modo legado usa localStorage e cobre apenas Compras. Para testar a aplicação empresarial, obtenha uma conta de teste, autorização para a empresa e os valores públicos do projeto. Crie `.env.development` na raiz, preencha os dois campos e reinicie o Vite.

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Para verificar uma instalação limpa sem configuração externa, execute `npm.cmd test` e `npm.cmd run build`. O build conectado usa `npm.cmd run build -- --mode development`. O build padrão não carrega esse arquivo. Confira o destino antes de publicar `dist/`. Em hospedagem SPA, encaminhe rotas internas para `index.html`. Não rode provisionamento de Master na instalação cotidiana.

### Serviços opcionais

- Supabase Auth, PostgreSQL com RLS e funções RPC sustentam o fluxo empresarial. Use o UUID do Auth em `user_profiles`. Verifique perfil ativo, acesso à empresa e vínculo do vendedor em `salespeople`. Não reutilize contas de outra pessoa.
- Para busca de XML, consulte [MeuDanfe](entrega-meudanfe.md). A chave `MEUDANFE_API_KEY` pertence aos segredos da Edge Function.
- Para SEFAZ, veja [implantação e limites](../README.md#automação-sefaz-e-certificado-a1) e `services/sefaz-connector/.env.example`. Edge usa `SEFAZ_CONNECTOR_URL` e `SEFAZ_INTERNAL_TOKEN`. O conector usa HOST, PORT, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, o mesmo token, SEFAZ_NFE_ENVIRONMENT e URLs de distribuição/evento. Mantenha homologation e não envie eventos reais sem autorização fiscal. Nunca publique segredos, certificados, XML integral ou sessões no cliente, Git ou logs.

## Onde alterar

| Caminho                                    | Responsabilidade                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| src/app                                    | React 18, React Router, sessão, empresa ativa e composição em CloudApp.jsx                                                |
| src/features/auth e navigation             | login, menu, rotas e permissões em screens.js                                                                             |
| src/features/companies                     | empresas e acessos                                                                                                        |
| src/features/purchases                     | Vendas e Compras. components e screens exibem dados, hooks chamam RPCs, domain concentra cálculos, parser PDF.js e testes |
| src/features/receiving                     | XML, conferência, distribuição, pendências e relatórios                                                                   |
| src/shared, src/components/ui e src/styles | cliente HTTP Supabase, impressão, componentes e estilos                                                                   |
| supabase/migrations, functions e tests     | esquema e autorização, Edge Functions e testes SQL                                                                        |
| services/sefaz-connector                   | serviço Node separado para integração fiscal                                                                              |
| scripts, fixtures e docs                   | verificações, entradas de teste e guias operacionais                                                                      |

O menu restringe a navegação. A autorização efetiva depende também das políticas e funções SQL. Ao mexer em RPCs confira assinaturas, EXECUTE, RLS, validação de empresa e `auth.uid()`. Não confie no perfil enviado pelo cliente.

## Perfis e caminhos operacionais

| Perfil                 | Acesso relevante                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| administrador (Master) | Empresas e acessos, Vendas de toda a empresa ativa, Compras, Conferência, cadastro fiscal e auditoria |
| vendedor               | Vendas e próprios envios da empresa autorizada                                                        |
| comprador              | Compras, fornecedores, classificação, lotes, orçamentos, lançamentos e ocorrências                    |
| conferente             | Conferência, XML, distribuição, pendências e ocorrências                                              |

1. **Vendas** em `/vendas/nova-solicitacao`. Informar cliente, produtos, quantidades, preços e fornecedor sugerido quando aplicável. `save_seller_submission` agrupa o envio. Consultar `/minhas-solicitacoes` via `seller_request_details`. Intervenções preservam autor e vendedor do item original. `audit_logs.user_id` identifica o executor. O Master usa cancelamento por produto com empresa explícita ou `cancel_seller_submission` para o envio. Um produto protegido impede cancelamento integral. Edição e cancelamento disputam a mesma trava do envio.
2. **Compras** em `/solicitacoes-recebidas`. Classificar individualmente ou em massa, conferir quantidade, fornecedor e destino. Consultar `/fornecedores` e organizar por fornecedor em `/lotes-de-compra`. Fechar o lote para habilitar compras de itens abertos.
3. **Orçamentos** em `/orcamentos`. Conferir lote e fornecedor, importar PDF, revisar sugestões e confirmar vínculos manualmente. Conferir saldo ainda não cotado. Preservar subtotal original e calculado quando divergirem. Exemplo de regressão do fornecedor Master, item 226040072, 336 × R$ 2,78 resulta em R$ 934,08 frente aos R$ 934,42 originais.
4. **Compra efetiva** em Lotes de compra → Lotes fechados → Registrar compra. Confirmar orçamento não registra a compra. Para 5 de 12, restam 7 a comprar. Quantidade inteira positiva até o saldo e preço positivo com até seis casas. `record_company_purchase` trava o item e valida reenvio pelo identificador da operação, autor e valores. Se a gravação foi confirmada mas a atualização falhou, recarregue os saldos antes de repetir. Em `/solicitacoes` → Compras efetivadas, cada parcela permanece separada.
5. **Conferência** em `/nova-conferencia`. Importar XML ou consultar chave conforme integração disponível. Conferir CNPJ da empresa, fornecedor, catálogo fiscal e unidades. Revisar distribuição por lote fechado e finalizar. Consultar `/historico` e `/pendencias`. Compra, recebimento físico e alocação têm saldos distintos. A importação sozinha não finaliza recebimento.

## Supabase e integridade

Projeto de homologação Import-Laser-NF-e, ref `fqippqnarynmtxwbkurx`. O CLI identifica a branch principal como production. A autorização mais recente cobriu exclusivamente a migration de encerramento da Feature 09. Historicamente, as 37 versões locais coincidiram com `supabase_migrations.schema_migrations` em 18/12. Isso confere versões, sem comparar todo o DDL. Use `supabase/migrations` em ordem cronológica para novos ambientes. O arquivo docs/database/schema.sql é histórico. Não reaplique migrations no projeto compartilhado.

| Versão da PR já aplicada | Efeito                                                               |
| ------------------------ | -------------------------------------------------------------------- |
| 20261217090000           | histórico protegido por empresa e origem comprovada                  |
| 20261217091000           | quantidade, preço, idempotência e saldo                              |
| 20261217150000           | acesso do Master a Vendas e identificação do autor                   |
| 20261217151000           | intervenções, travas e cancelamento por empresa                      |
| 20261217152000           | request_codes, sequência, gatilho diferido e retorno de request_code |

Para nova alteração, compare versões, preserve definições e permissões anteriores, ensaie em ambiente descartável e planeje rollback transacional. Não renumere SOL nem descarte mapa e sequência ao reverter a interface. A carga inicial usou limite de espera de três segundos e verificou conflitos empresariais. Em disputa, interrompa sem encerrar sessões.

### Por que cinco compras têm o mesmo SOL

Um envio pode ter vários itens em purchase_requests e cada item pode ter várias parcelas em purchase_entries. A chave do mapa é o tipo de origem e seu UUID. Usa seller_submission_id quando comprovado ou o id individual do item legado. A sequência global admite saltos. Datas, cliente, vendedor, ordenação e filtros não determinam o código. O histórico preserva o UUID em request. A função list_company_purchases considera a origem empresarial de item, lote e cliente. Origens inconclusivas permanecem preservadas e fora do histórico empresarial.

| Envio real em 18/12 | Itens solicitados | Itens com compra | Lançamentos |
| ------------------- | ----------------: | ---------------: | ----------: |
| SOL-000001          |                10 |                0 |           0 |
| SOL-000002          |                10 |                2 |           5 |
| SOL-000003          |                 3 |                0 |           0 |

A contagem de três envios pertence à base inteira. O teste SOL-01 local também distribui cinco parcelas por três origens sintéticas. Atribuir três origens às compras reais foi incorreto. Os resumos de integridade das 23 linhas e dos cinco lançamentos coincidiram com os anteriores à implantação. Nenhum conflito empresarial foi encontrado nesses vínculos.

Consulta de diagnóstico somente leitura para operador autorizado com acesso às tabelas privadas. Não conceda esse acesso ao navegador.

```sql
select c.number, count(distinct r.company_id) empresas,
       count(distinct r.id) itens, count(distinct e.purchase_request_id) comprados,
       count(e.id) lancamentos
from public.purchase_requests r
left join public.request_codes c
  on c.is_submission = (r.seller_submission_id is not null)
 and c.origin_id = coalesce(r.seller_submission_id, r.id)
left join public.purchase_entries e on e.purchase_request_id = r.id
group by c.number order by c.number;
```

## Validação e limites

```powershell
npm.cmd ci
npm.cmd --prefix services/sefaz-connector ci
npm.cmd test
npm.cmd run build -- --mode development
npm.cmd --prefix services/sefaz-connector test
npm.cmd install --prefix .specs/tools --ignore-scripts @embedded-postgres/windows-x64@19.0.0-beta.20 pg@8.23.1 playwright-core@1.66.0
node scripts/check-company-purchases-db.mjs
node scripts/check-master-sales-db.mjs
node scripts/check-purchases-ui.mjs
node scripts/check-master-sales-ui.mjs
```

- Windows x64, Node 24, Chrome. Passaram 205 testes da raiz e seis do conector em execução separada. Build aprovado com aviso de pacote acima de 500 kB. Testes do conector não comprovam comunicação fiscal real.
- Os dois scripts de banco passaram com PostgreSQL temporário, parte do esquema, migrations reais e autenticação simulada. Incluem isolamento, RLS, saldo concorrente, reenvio e disputa entre inclusão e cancelamento.
- Os dois scripts de UI da PR passaram em Chrome com API interceptada. Incluem classificação, parcelas, orçamento, revisão humana, Master e SOL.
- Os testes de escrita na implantação anterior usaram RPCs reais, identidade simulada e rollback. A revisão final consultou apenas versões e dados reais em leitura. Não houve login real de ponta a ponta nesta revisão.
- Os dois roteiros que falhavam em 1457238 passaram em 22/12/2026. Execute `node scripts/check-regression-ui.mjs` com Chrome e playwright-core em .specs/tools. O executor usa perfis descartáveis, Vite sem arquivo de ambiente, respostas simuladas e bloqueio de DNS externo. O cadastro exclusivo do Master usa uma página local de teste com o componente real. O perfil Compras permanece sem acesso às configurações.

## Backlog e especificações

Veja [CHANGELOG](CHANGELOG.md) e [guia operacional](compras-pos-homologacao.md). Existem especificações locais em `.specs/features/pos-homologacao-compras/` e `.specs/features/master-vendas-sol/` com context.md, spec.md, design.md, tasks.md, proofs.md e verification.md. A pasta .specs é ignorada pelo Git e pode conter material privado. Este guia consolida as decisões para clones novos. Não publique a pasta inteira.

| Feature oficial                                                                     | Estado da entrega                                                                                    |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 01 · Empresas e acessos                                                             | Implementada. Conferir vínculos ao provisionar usuários.                                             |
| 02 · Sidebar, navegação e permissões                                                | Implementada. Verificar perfis e acesso direto às rotas no ciclo geral.                              |
| 03 · Vendas e histórico de solicitações                                             | Implementada. Master em Vendas aguarda validação integrada.                                          |
| 04 · Solicitações recebidas e classificação                                         | Implementada e homologada no fluxo principal. Feedback adicional coberto em Chrome com API simulada. |
| 05 · Gestão de fornecedores                                                         | Implementada.                                                                                        |
| 06 · Confirmação de compras integrais e parciais                                    | Implementada e homologada no fluxo principal. SOL aguarda validação visual.                          |
| 07 · Orçamentos e associação de produtos                                            | Implementada e homologada no fluxo principal. Caso de R$ 0,34 coberto por automação.                 |
| 08 · Integração fiscal com Meu Danfe e importação manual de XML                     | Pendente. Reaproveitar os componentes fiscais existentes.                                            |
| 09 · Conferência física, divergências, alocação, pendências, histórico e relatórios | Pendente. Há funcionalidades anteriores de Conferência a inventariar.                                |
| 10 · Revisão geral de filtros, notificações e usabilidade                           | Pendente.                                                                                            |

Não há aceite manual documentado nesta entrega para 01, 02, 03 e 05. A conclusão da implementação de 01 a 07 não equivale à homologação integral.

### PRs funcionais restantes em ordem recomendada

A ordem segue o escopo oficial, as especificações disponíveis, o [guia MeuDanfe](entrega-meudanfe.md) e o [backlog de pendências](compras-pos-homologacao.md). Não foi localizado um plano original completo com IDs futuros de PR. Os números abaixo designam features. O GitHub atribuirá os números das PRs quando abertas.

- **Feature 08** depende da empresa ativa, permissões, cadastro fiscal e configuração da Edge Function. Comparar a implementação existente com o fluxo esperado de consulta por chave e upload manual de XML. Validar CNPJ, duplicidade e tratamento de indisponibilidade antes de entregar a nota à Conferência.
- **Feature 09** depende da entrada fiscal da 08 e de pedidos, lotes e compras das 03 a 07. Consolidar conferência física, divergências, alocação por prioridade de lote, histórico e relatórios. Distinguir Aguardando compra, Compra parcial, Aguardando recebimento, Recebimento parcial e Atendido. Expor separadamente saldo a comprar, comprado sem recebimento, recebido, alocado e saldo de atendimento. Incluir pendências simultâneas e indicadores.
- **Feature 10** depende dos fluxos estabilizados de 01 a 09. Revisar filtros, mensagens e usabilidade por perfil e empresa, verificando consistência entre telas e preservação dos bloqueios.

### Observações para homologação geral futura

Após concluir o planejamento, percorrer o sistema desde o acesso e seleção de empresa até Vendas, classificação, orçamento, compras, XML, conferência e relatórios. Registrar versão, empresa, perfil, passos, resultado esperado e observado e evidências sem dados pessoais. Triar problemas para correção posterior. Estas observações não exigem PRs próprias nesta etapa.

- Homologar o Master integrado em Vendas e a apresentação visual de SOL conforme roteiro abaixo.
- A NF-e 827638 foi validada pelo usuário até a finalização e o histórico. Falta homologar a distribuição com produtos vinculados. Use uma nota local ainda aberta com solicitações pendentes compatíveis. Não reabra a nota finalizada para alterar quantidades.
- Avaliar o aviso de pacotes do frontend acima de 500 kB e o custo de carregamento antes de otimizar.
- Validar permissões cruzadas, saldos parciais, feedback de classificação, releitura de PDF e divergência financeira. Verificar serviços fiscais em ambiente autorizado, sem emissão de eventos reais.

## Roteiro manual dos últimos ajustes

Use dados fictícios em empresa autorizada. Registre versão, perfil, empresa, resultado e evidência sem dados pessoais.

1. Master abre Vendas, cadastra dois produtos, consulta o envio e volta a Compras sem trocar a sessão.
2. Edite um item elegível de outro vendedor. Verifique autor e vendedor originais e o executor na auditoria. Teste cancelamento integral em envio fictício totalmente aberto.
3. Em envio misto, confira bloqueio de edição do comprado e do cancelamento integral. Cancele apenas o produto elegível de teste.
4. Confira os códigos em Compras efetivadas, recarregue e filtre. Compare com a consulta acima se houve movimentos posteriores. Troque a empresa e verifique ausência de registros cruzados.
5. Repita com vendedor e comprador para conferir limites de perfil. Registre os resultados e as divergências para a rodada de correções.
