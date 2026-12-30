import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseApi, loginAlias } from './supabaseApi.js';
import { HOMOLOGATION_URL, isHomologationMasterUsername } from '../auth/homologationAccounts.js';

const url = 'https://database.example.invalid';

test('O seletor de setor identifica apenas o usuário Master de homologação', () => {
  assert.equal(isHomologationMasterUsername(' Eduardo '), true);
  assert.equal(isHomologationMasterUsername('eduardo.vendas'), false);
  assert.equal(isHomologationMasterUsername('eduardo.compras'), false);
  assert.equal(isHomologationMasterUsername('operador'), false);
});

test('O nome de usuário gera o alias reservado sem aceitar e-mail', () => {
  assert.equal(loginAlias('  Eduardo  '), 'eduardo@login.importlaser.invalid');
  assert.equal(loginAlias('Eduardo.Compras'), 'eduardo.compras@login.importlaser.invalid');
  for (const invalid of ['eduardo@example.org', 'Edu ardo', '.eduardo', 'a'.repeat(65)]) {
    assert.equal(loginAlias(invalid), null);
  }
});

test('O login usa Supabase Auth através da chave pública e retorna uma sessão', async (context) => {
  const fetch = context.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        JSON.stringify({ access_token: 'jwt-ficticio', refresh_token: 'refresh-ficticio' }),
        { status: 200 },
      ),
  );
  const api = createSupabaseApi(url, 'public-key');
  assert.equal((await api.signIn('Eduardo', 'valor-para-teste')).access_token, 'jwt-ficticio');
  const [endpoint, options] = fetch.mock.calls[0].arguments;
  assert.equal(endpoint.href, url + '/auth/v1/token?grant_type=password');
  assert.deepEqual(JSON.parse(options.body), {
    email: 'eduardo@login.importlaser.invalid',
    password: 'valor-para-teste',
  });
  assert.equal(options.headers.apikey, 'public-key');
  assert.equal(options.headers.Authorization, undefined);
});

test('Erros de credencial têm a mesma mensagem e 429 ativa a espera', async (context) => {
  const fetch = context.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ message: 'e-mail inexistente' }), { status: 400 }),
  );
  const api = createSupabaseApi(url, 'public-key');
  await assert.rejects(api.signIn('Eduardo', 'valor-para-teste'), {
    message: 'Usuário ou senha inválidos.',
  });
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 429, headers: { 'Retry-After': '42' } }),
  );
  await assert.rejects(api.signIn('Eduardo', 'valor-para-teste'), { waitSeconds: 42 });
});

test('Eduardo tem uma identidade por setor, com alias Master preservado', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const api = createSupabaseApi(HOMOLOGATION_URL, 'public-key');
  const sectors = ['vendas', 'compras', 'conferencia', 'master'];
  for (const sector of sectors) await api.signIn(' Eduardo ', 'senha-ficticia', sector);
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: [, request] }) => JSON.parse(request.body).email),
    ['eduardo.vendas', 'eduardo.compras', 'eduardo.conferencia', 'eduardo'].map(loginAlias),
  );
  await assert.rejects(api.signIn('Eduardo', 'senha-ficticia', 'invalido'));
  await api.signIn('operador', 'senha-ficticia');
  const otherProject = createSupabaseApi(url, 'public-key');
  await otherProject.signIn('Eduardo', 'senha-ficticia', 'vendas');
  assert.deepEqual(
    fetch.mock.calls.slice(-2).map(({ arguments: [, request] }) => JSON.parse(request.body).email),
    ['operador', 'eduardo'].map(loginAlias),
  );
});

test('A gravação usa o JWT do usuário, a chave pública e os IDs explícitos', async (context) => {
  const fetch = context.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ revision: 8, data: {} }), { status: 200 }),
  );
  const api = createSupabaseApi(url, 'public-key', 'profile-jwt');
  const mandate = { expected_revision: 7, archive_requests: ['request-1'] };
  assert.equal((await api.rpc('save_buyer_workspace', mandate)).revision, 8);
  const [endpoint, options] = fetch.mock.calls[0].arguments;
  assert.equal(endpoint.href, url + '/rest/v1/rpc/save_buyer_workspace');
  assert.equal(options.headers.apikey, 'public-key');
  assert.equal(options.headers.Authorization, 'Bearer profile-jwt');
  assert.deepEqual(JSON.parse(options.body), mandate);
});

test('Uma gravação recusada permanece como erro para a interface', async (context) => {
  context.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(JSON.stringify({ message: 'Recarregue antes de salvar' }), { status: 409 }),
  );
  const api = createSupabaseApi(url, 'public-key', 'profile-jwt');
  await assert.rejects(api.rpc('save_buyer_workspace'), /Recarregue antes de salvar/);
});

test('O erro da consulta fiscal é exibido com a orientação do backend', async (context) => {
  context.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'MeuDanfe ainda não configurado.' }, { status: 503 }),
  );
  const api = createSupabaseApi(url, 'public-key', 'profile-jwt');
  await assert.rejects(api.invokeFunction('meudanfe-lookup'), {
    message: 'MeuDanfe ainda não configurado.',
    status: 503,
  });
});

test('A consulta de perfil usa o endpoint autenticado do Supabase', async (context) => {
  const fetch = context.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ id: 'user-id' }), { status: 200 }),
  );
  const api = createSupabaseApi(url, 'public-key', 'profile-jwt');
  assert.deepEqual(await api.user(), { id: 'user-id' });
  const [endpoint, options] = fetch.mock.calls[0].arguments;
  assert.equal(endpoint.href, url + '/auth/v1/user');
  assert.equal(options.headers.Authorization, 'Bearer profile-jwt');
});

test('Conta convidada entra por nome de usuário sem consultar e-mail no navegador', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async (endpoint) =>
    endpoint.pathname === '/functions/v1/account-access'
      ? Response.json({ access_token: 'sessao-de-teste' })
      : Response.json({ error: 'invalid_credentials' }, { status: 400 }),
  );
  const api = createSupabaseApi(url, 'public-key');
  assert.equal((await api.signIn(' Vendas1 ', 'senha-de-teste')).access_token, 'sessao-de-teste');
  const [endpoint, request] = fetch.mock.calls[1].arguments;
  assert.equal(endpoint.pathname, '/functions/v1/account-access');
  assert.deepEqual(JSON.parse(request.body), {
    action: 'login',
    username: 'vendas1',
    password: 'senha-de-teste',
  });
});

test('A troca de senha utiliza a sessão temporária do link', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const api = createSupabaseApi(url, 'public-key', 'outra-sessao');
  await api.setPassword('senha-de-teste', 'sessao-do-link');
  const [endpoint, request] = fetch.mock.calls[0].arguments;
  assert.equal(endpoint.pathname, '/auth/v1/user');
  assert.equal(request.method, 'PUT');
  assert.equal(request.headers.Authorization, 'Bearer sessao-do-link');
});
