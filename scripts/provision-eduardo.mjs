import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { createSupabaseApi, loginAlias } from '../src/shared/api/supabaseApi.js';
import { ROLE } from '../src/shared/auth/roles.js';
import {
  HOMOLOGATION_ACCOUNTS,
  HOMOLOGATION_URL,
} from '../src/shared/auth/homologationAccounts.js';

const projectUrl = HOMOLOGATION_URL;
const masterId = '5366f3fe-a2f7-4150-8c70-985f9097b4e0';
const masterAlias = loginAlias('Eduardo');
const marker = 'master-eduardo-v1';
const sectorIds = {
  master: masterId,
  vendas: '246c33e6-dc38-4d2d-b80e-eaeea6085018',
  compras: 'fa473b03-d087-4ec9-8510-dbc51b8a4776',
  conferencia: '356f53c2-3240-4386-aa0f-08c769044d89',
};

async function readPrivate(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Execute este comando em um terminal privado e interativo.');
  }
  process.stdout.write(label + ': ');
  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const input = createInterface({
    input: process.stdin,
    output: silent,
    terminal: true,
    historySize: 0,
  });
  const controller = new AbortController();
  input.once('SIGINT', () => controller.abort());
  try {
    return await input.question('', { signal: controller.signal });
  } finally {
    input.close();
    process.stdout.write('\n');
  }
}

async function authAdmin(path, key, body, method = body ? 'POST' : 'GET') {
  let response;
  try {
    response = await fetch(new URL(path, projectUrl), {
      method,
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('Não foi possível conectar à API administrativa do Supabase de testes.');
  }
  if (method === 'GET' && response.status === 404) return null;
  if (!response.ok)
    throw new Error(`O Supabase recusou a operação administrativa (HTTP ${response.status}).`);
  return response.json();
}

async function expectForbidden(api, rpc, args) {
  try {
    await api.rpc(rpc, args);
  } catch (error) {
    if (error.status === 403) return;
    throw error;
  }
  throw new Error('Uma operação restrita foi aceita durante a verificação.');
}

async function provisionSectors(secret, publishable) {
  const company = (await readPrivate('UUID da empresa de homologação')).trim();
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(company))
    throw new Error('Informe o UUID da empresa de homologação.');
  const reserved = await authAdmin('/rest/v1/rpc/homologation_identities', secret, {});
  if (
    !Array.isArray(reserved) ||
    !HOMOLOGATION_ACCOUNTS.filter((account) => account.sector !== 'master').every((account) =>
      reserved.some(
        (row) =>
          row.account_id === sectorIds[account.sector] &&
          row.username === account.username &&
          row.profile_role === account.role,
      ),
    )
  )
    throw new Error('A reserva de identidades no Supabase de testes diverge da configuração.');

  const accounts = [];
  for (const account of HOMOLOGATION_ACCOUNTS) {
    const id = sectorIds[account.sector];
    const path = '/auth/v1/admin/users/' + id;
    const email = loginAlias(account.username);
    const accountMarker = account.sector === 'master' ? marker : 'eduardo-homologation-v1';
    const existing = await authAdmin(path, secret);
    if (
      existing &&
      (existing.id !== id ||
        existing.email !== email ||
        existing.app_metadata?.import_laser_account !== accountMarker)
    )
      throw new Error(`A identidade existente de ${account.label} diverge da reserva.`);
    const password = await readPrivate(`Senha temporária de ${account.label}`);
    const confirmation = await readPrivate(`Confirme a senha de ${account.label}`);
    if (password !== confirmation || password.length < 12 || Buffer.byteLength(password) > 72)
      throw new Error('As senhas devem coincidir e conter entre 12 caracteres e 72 bytes.');
    accounts.push({ ...account, id, path, email, accountMarker, existing, password });
  }
  if (new Set(accounts.map(({ password }) => password)).size !== accounts.length)
    throw new Error('Informe uma senha diferente para cada conta de homologação.');

  const auth = createSupabaseApi(projectUrl, publishable);
  let masterApi;
  try {
    for (const account of accounts) {
      const { id, email, accountMarker, existing, password, sector, role, label } = account;
      if (existing) {
        await authAdmin(account.path, secret, { password }, 'PUT');
      } else {
        await authAdmin('/auth/v1/admin/users', secret, {
          id,
          email,
          email_confirm: true,
          password,
          app_metadata: { import_laser_account: accountMarker },
          user_metadata: { full_name: 'Eduardo' },
        });
      }
      const session = await auth.signIn('Eduardo', password, sector);
      account.password = undefined;
      const api = createSupabaseApi(projectUrl, publishable, session.access_token);
      if (sector === 'master') masterApi = api;
      try {
        if (session.user?.id !== id || (await api.rpc('current_profile_role')) !== role)
          throw new Error(`O perfil de ${label} não foi confirmado.`);
        if (sector !== 'master') {
          const companies = await api.rpc('list_accessible_companies');
          if (!companies.some((item) => item.company_id === company && item.is_default))
            await masterApi.rpc('set_company_membership', {
              target_user: id,
              target_company: company,
              allowed: true,
              make_default: true,
            });
          await expectForbidden(api, 'list_company_memberships');
        }
        const companies = await api.rpc('list_accessible_companies');
        if (!companies.some((item) => item.company_id === company))
          throw new Error('A empresa de homologação não está disponível para o perfil.');

        const companyArgs = { target_company: company };
        if ([ROLE.ADMINISTRATOR, ROLE.BUYER].includes(role)) await api.rpc('load_buyer_workspace');
        else await expectForbidden(api, 'load_buyer_workspace');
        if (role !== ROLE.SELLER) await api.rpc('receiving_pending_requests', companyArgs);
        else await expectForbidden(api, 'receiving_pending_requests', companyArgs);
        if ([ROLE.SELLER, ROLE.BUYER].includes(role))
          await expectForbidden(api, 'get_invoice_xml', {
            note_id: '00000000-0000-0000-0000-000000000000',
          });
        if (role === ROLE.SELLER) await api.rpc('seller_request_list', companyArgs);
        console.log(`Eduardo · ${label}: login e permissões verificados.`);
      } finally {
        if (sector !== 'master') await api.signOut().catch(() => {});
      }
    }
  } finally {
    await masterApi?.signOut().catch(() => {});
  }
}

async function main() {
  const settings = await readFile(new URL('../.env.development', import.meta.url), 'utf8');
  const publishable = settings.match(
    /^VITE_SUPABASE_PUBLISHABLE_KEY=(sb_publishable_\S+)\s*$/m,
  )?.[1];
  if (!publishable) throw new Error('Chave publicável ausente em .env.development.');

  let secret = (await readPrivate('Chave secreta sb_secret_ do Supabase de testes')).trim();
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(secret)) {
    throw new Error('Use uma chave sb_secret_ da página API Keys do projeto de testes.');
  }
  if (process.argv.includes('--homologacao')) return provisionSectors(secret, publishable);

  let account = await authAdmin('/auth/v1/admin/users/' + masterId, secret);
  if (
    account &&
    (account.id !== masterId ||
      account.email !== masterAlias ||
      account.app_metadata?.import_laser_account !== marker)
  ) {
    throw new Error('A conta existente diverge da reserva de Eduardo.');
  }

  let password;
  if (account) {
    password = await readPrivate('Senha atual de Eduardo para verificar o acesso');
  } else {
    password = await readPrivate('Defina a senha inicial de Eduardo');
    const confirmation = await readPrivate('Confirme a senha inicial');
    if (password !== confirmation || password.length < 12 || Buffer.byteLength(password) > 72) {
      throw new Error(
        'As senhas devem coincidir e conter ao menos 12 caracteres, com limite de 72 bytes.',
      );
    }
    account = await authAdmin('/auth/v1/admin/users', secret, {
      id: masterId,
      email: masterAlias,
      email_confirm: true,
      password,
      app_metadata: { import_laser_account: marker },
    });
    console.log(
      'Conta Eduardo criada. Se a verificação falhar, repita o comando para verificar a senha atual.',
    );
  }
  secret = undefined;
  if (account?.id !== masterId) throw new Error('O Supabase retornou um ID inesperado.');

  const session = await createSupabaseApi(projectUrl, publishable).signIn('Eduardo', password);
  password = undefined;
  const api = createSupabaseApi(projectUrl, publishable, session.access_token);
  try {
    if (
      session.user?.id !== masterId ||
      (await api.rpc('current_profile_role')) !== ROLE.ADMINISTRATOR
    ) {
      throw new Error('O perfil administrador de Eduardo não foi confirmado.');
    }
    await api.rpc('load_buyer_workspace');
    const [company] = await api.rpc('list_accessible_companies');
    if (company)
      await api.rpc('receiving_pending_requests', { target_company: company.company_id });
    console.log('Login de Eduardo e perfil administrador validados.');
  } finally {
    await api.signOut().catch(() => {});
  }
}

main().catch((error) => {
  // Print only fixed messages and status codes, never remote bodies or headers.
  if (error.name === 'AbortError') console.error('Provisionamento cancelado.');
  else if (error.status) console.error(`Falha ao verificar acesso (HTTP ${error.status}).`);
  else if (error instanceof SyntaxError || error.code)
    console.error('Não foi possível concluir o provisionamento.');
  else console.error(error.message);
  process.exitCode = 1;
});
