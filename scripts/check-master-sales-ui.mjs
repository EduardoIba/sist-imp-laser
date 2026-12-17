// Install playwright-core under .specs/tools. Every external request is intercepted.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(resolve('.specs/tools/package.json'))('playwright-core');
const server = await createServer({
  server: { host: '127.0.0.1', port: 5187 },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://example.invalid'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('fake'),
  },
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
page.setDefaultTimeout(6500);
page.on('pageerror', (e) => console.error(e.message));
const base = server.resolvedUrls.local[0];
const requests = [];
let activeCompany = 'a';
const button = (name) => page.getByRole('button', { name, exact: true });
try {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'importlaser-supabase-session',
      JSON.stringify({ user: { id: 'buyer' }, access_token: 'test' }),
    ),
  );
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.url().startsWith(base)) return route.continue();
    const path = new URL(req.url()).pathname;
    const name = path.split('/').at(-1);
    const body = req.postDataJSON?.() || {};
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (name === 'current_profile_role') return reply('administrador');
    if (name === 'list_accessible_companies')
      return reply([
        { company_id: 'a', legal_name: 'Teste', is_active: true, is_default: true },
        { company_id: 'b', legal_name: 'Outra', is_active: true },
      ]);
    if (name === 'load_buyer_workspace')
      return reply({ revision: 1, data: { requests: [], imports: [], sellers: [] } });
    if (name === 'suppliers') return reply([{ id: 's', legal_name: 'Potencial' }]);

    if (name === 'user_profiles') return reply([{ full_name: 'Master' }]);
    if (name === 'seller_request_details')
      return reply(requests.filter((r) => r.company_id === body.target_company));
    if (name === 'save_seller_submission') {
      for (const item of body.items)
        requests.push({
          ...item,
          company_id: body.target_company,
          id: 'item',
          author_name: 'Master',
          status: 'open',
          customer_name: body.customer_name,
          quoted_unit_price: item.unitPrice,
          submission_id: 'group',
          created_at: '2026-12-17T10:00:00Z',
        });
      return reply('group');
    }
    return reply([]);
  });
  await page.goto(base + 'vendas/nova-solicitacao');
  await page.getByLabel('Cliente', { exact: true }).fill('Cliente teste');
  await page.getByLabel('Produto / descrição', { exact: true }).fill('Cartucho');
  await page.getByLabel('Valor unitário (R$)', { exact: true }).fill('5');
  await button('Cadastrar solicitação').click();
  await page.getByText('Solicitação cadastrada.').waitFor();
  await button('Histórico').click();
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  await page.getByText('Cartucho', { exact: true }).waitFor();
  await page.getByText('Autor: Master').waitFor();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].company_id, activeCompany);
  await button('Compras').click();
  await button('Lotes de compra').click();
  await page.waitForURL('**/lotes-de-compra');
  await button('Vendas').click();
  await button('Histórico').click();
  await page.waitForURL('**/minhas-solicitacoes');
  console.log('VEN-01 VEN-03 cadastro Master e navegação OK');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-700));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
