// Run against a development build, with an isolated Chromium debugging port.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROLE } from '../src/shared/auth/roles.js';

const appUrl = process.argv[2] || 'http://127.0.0.1:5173/';
const debugUrl = process.argv[3] || 'http://127.0.0.1:9229';

async function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let sequence = 0;
  socket.addEventListener('message', (event) => {
    const { id, result, error } = JSON.parse(event.data);
    if (!pending.has(id)) return;
    const { resolve, reject } = pending.get(id);
    pending.delete(id);
    if (error) reject(new Error(error.message));
    else resolve(result);
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  return {
    close: () => socket.close(),
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

const version = await (await fetch(debugUrl + '/json/version')).json();
const browser = await connect(version.webSocketDebuggerUrl);
const { browserContextId } = await browser.send('Target.createBrowserContext');
let page;
try {
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  const targets = await (await fetch(debugUrl + '/json/list')).json();
  page = await connect(targets.find((target) => target.id === targetId).webSocketDebuggerUrl);
  const mockAuth = `(() => {
    const realFetch = window.fetch.bind(window);
    window.authCalls = [];
    window.moduleTokens = [];
    window.fetch = async (resource, options) => {
      const url = new URL(String(resource), location.href);
      if (url.hostname !== 'example.invalid' && !url.hostname.endsWith('.supabase.co')) return realFetch(resource, options);
      const json = data => new Response(JSON.stringify(data));
      if(url.pathname==='/functions/v1/account-access') return new Response(null,{status:401});
      if (url.pathname === '/auth/v1/token') {
        const body = JSON.parse(options.body);
        authCalls.push({email: body.email, hasPassword: Boolean(body.password)});
        await new Promise(resolve => setTimeout(resolve, 350));
        if (authCalls.length === 1) return new Response(null, {status: 429, headers: {'Retry-After': '1'}});
        if (authCalls.length === 2) return new Response(null, {status: 400});
        return json({access_token: 'fake-session-token', refresh_token: 'fake-refresh', expires_at: Date.now() / 1000 + 3600});
      }
      if (url.pathname === '/rest/v1/rpc/current_profile_role') return json(${JSON.stringify(ROLE.ADMINISTRATOR)});
      if(url.pathname==='/rest/v1/rpc/list_accessible_companies')return json([{company_id:'a',legal_name:'Teste',is_active:true,is_default:true}]);
      if(url.pathname==='/functions/v1/meudanfe-lookup') return json({code:'F0815'});
      if (url.pathname === '/rest/v1/rpc/load_buyer_workspace') {
        moduleTokens.push(options.headers.Authorization);
        return json({revision: 0, data: {requests: [], imports: []}});
      }
      const sampleKey = '35261198765432000199550010000001231111111110';
      const otherKey = '35261198765432000199550010000001231111111179';
      const note = {id:'note', access_key:sampleKey, invoice_number:'123', series:'1', supplier_id:'vendor', status:window.completed ? 'received' : 'imported'};
      const otherNote = {...note,id:'other-note',access_key:otherKey,invoice_number:'124',status:'imported'};
      const line = {invoice_id:'note',id:'item',item_number:1,product_id:'product',description:'Toner de teste',supplier_product_code:'TN',unit:'UN',invoiced_quantity:5};
      const demand = {confirmed_at:new Date().toISOString(),request_id:'request',supplier_id:'vendor',supplier_name:'Master BR',customer_name:'Cliente A',product_id:'product',
        product_name:'Toner de teste',batch_sequence:1,customer_position:1,item_position:1,pending_quantity:5};
      if (url.pathname === '/rest/v1/invoices') {
        if(!url.searchParams.has('id')) moduleTokens.push(options.headers.Authorization);
        const requested = url.searchParams.get('access_key');
        if (requested && requested !== 'eq.' + sampleKey) return json([]);
        return json(window.imported ? [note, otherNote] : [note]);
      }
      if (url.pathname === '/rest/v1/products') return json([{id:'product',name:'Toner de teste',unit:'UN'}]);
      if (url.pathname === '/rest/v1/suppliers') return json([{id:'vendor',legal_name:'Master BR',is_active:true}]);
      if (url.pathname === '/rest/v1/invoice_items') return json([line]);
      if (url.pathname === '/rest/v1/inspection_items') return json(window.saved ?
        [{invoice_id:'note',invoice_item_id:'item',product_id:'product',received_quantity:window.saved.items[0].received}] : []);
      if (url.pathname === '/rest/v1/distribution_items') return json(window.completed ?
        [{purchase_request_id:'request',product_name:'Toner de teste',customer_name:'Cliente A',allocated_quantity:4}] : []);
      if (url.pathname === '/rest/v1/rpc/receiving_details') return json([demand]);
      if (url.pathname === '/rest/v1/rpc/purchase_occurrences')return json([{id:'issue',company_id:'a',product_name:'Toner de teste',invoice_number:'123',status:'open',description:'Falta física',quantity:1}])
      if (url.pathname === '/rest/v1/occurrences') return json([{id:'issue', invoice_id:'note',
        description:'Divergência de quantidade', status:'open', created_at:'2026-11-19T15:00:00Z'}]);
      if(url.pathname==='/rest/v1/rpc/review_inspection'){
        const data=JSON.parse(options.body);
        if(!data.approved)return json({saved:false,plan:{items:data.items,balances:[demand],alerts:[],rows:[{item_id:'item',purchase_request_id:'request',product_name:'Toner de teste',customer_name:'Cliente A',allocated_quantity:4}]}})
        window.completed=true;
        return json({saved:true});
      }
      if (url.pathname === '/rest/v1/rpc/save_inspection') {
        window.saved = JSON.parse(options.body);
        window.completed = saved.complete;
        return json('inspection');
      }
      if (url.pathname === '/rest/v1/rpc/submit_invoice_xml') {
        window.imported = JSON.parse(options.body).source.includes(otherKey);
        return json({invoice_id:'other-note'});
      }
      if (url.pathname.startsWith('/rest/v1/')) return json([]);
      throw new Error('Rota inesperada no teste');
    };
  })()`;
  await page.send('Page.navigate', { url: appUrl });

  async function evaluate(expression) {
    const result = await page.send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description || result.exceptionDetails.text,
      );
    return result.result.value;
  }
  async function wait(expression) {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (await evaluate(expression)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const status = await evaluate(
      '({screen: document.body.innerText.slice(-170), authCalls: window.authCalls})',
    );
    throw new Error('Condição não atingida: ' + expression + '\n' + JSON.stringify(status));
  }

  async function verifyLayout(module, screen) {
    const buying = module === 'compras' && screen === 'pendencias';
    if (buying)
      await wait('!!document.querySelector(\'[aria-label="Alertas ativos de conferência"]\')');
    const sidebar = '.il-sidebar';
    const main = 'main';
    const header = '.workspace-page-header';
    for (const width of [1920, 1366, 1024, 390, 320]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evaluate('window.scrollTo(0,0)');
      const bounds = await evaluate(`(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        const outside = [...document.querySelectorAll('${main} .panel, ${main} .rx-card, ${main} .tableWrap, ${main} .rx-table-wrap')]
          .filter(element => {const r = element.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1);})
          .map(element => element.className);
        const occurrence = document.querySelector('[aria-label="Alertas ativos de conferência"]');
        const sidebarNav = document.querySelector('${sidebar} nav');
        const inactive = sidebarNav.querySelector('button:not(.active):not([aria-current])');
        return {width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth,
          sidebar:rect('${sidebar}'), main:rect('${main}'), header:rect('${header}'), outside,
          navOverflows:sidebarNav.scrollWidth > sidebarNav.clientWidth + 1,
          inactiveBackground:getComputedStyle(inactive).backgroundColor,
          occurrenceInside:!!occurrence?.closest('.buy-main')};
      })()`);
      const name = `${module}/${screen} em ${width}px`;
      assert.ok(bounds.scroll <= bounds.width + 1, name + ' tem rolagem horizontal na página');
      assert.equal(bounds.outside.length, 0, name + ' extravasa: ' + bounds.outside.join(', '));
      assert.equal(bounds.sidebar.top, 0, name + ' tem espaço acima da barra lateral');
      assert.ok(
        bounds.header.right <= bounds.main.right + 1,
        name + ' tem cabeçalho fora do conteúdo',
      );
      assert.equal(bounds.navOverflows, false, name + ' tem navegação fora da barra lateral');
      assert.equal(
        bounds.inactiveBackground,
        'rgba(0, 0, 0, 0)',
        name + ' tem fundo indevido na navegação inativa',
      );
      if (width > 700)
        assert.ok(
          bounds.sidebar.right <= bounds.main.left + 1,
          name + ' sobrepõe o conteúdo à barra lateral',
        );
      else
        assert.ok(
          bounds.sidebar.bottom <= bounds.main.top + 1,
          name + ' sobrepõe as seções no celular',
        );
      if (buying) assert.ok(bounds.occurrenceInside, name + ' tem ocorrências fora de Compras');
      if (module === 'compras' && !buying)
        assert.equal(bounds.occurrenceInside, false, name + ' duplicou as ocorrências');
      if (process.env.LAYOUT_SCREENSHOTS && [1366, 390].includes(width)) {
        const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
        await mkdir(process.env.LAYOUT_SCREENSHOTS, { recursive: true });
        await writeFile(
          join(process.env.LAYOUT_SCREENSHOTS, `${module}-${screen}-${width}.png`),
          Buffer.from(data, 'base64'),
        );
      }
    }
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  await wait("!!document.querySelector('input[name=username]')");
  await evaluate(mockAuth);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('input')].map(x => x.name)"), [
    'username',
    'password',
  ]);
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1024, 600],
    [390, 844],
    [320, 568],
  ]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.equal(
      await evaluate(`(() => {
      const frame = document.querySelector('.auth-frame').getBoundingClientRect();
      const form = document.querySelector('.auth-form').getBoundingClientRect();
      return document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
        frame.left >= 0 && frame.right <= innerWidth && form.left >= frame.left && form.right <= frame.right &&
        document.querySelector('.auth-brand').getBoundingClientRect().width > 0;
    })()`),
      true,
      'Login fora da largura em ' + width + 'px',
    );
    if (process.env.LAYOUT_SCREENSHOTS && [1366, 390].includes(width)) {
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      await mkdir(process.env.LAYOUT_SCREENSHOTS, { recursive: true });
      await writeFile(
        join(process.env.LAYOUT_SCREENSHOTS, 'login-' + width + '.png'),
        Buffer.from(data, 'base64'),
      );
    }
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate('document.querySelector(\'[aria-label="Mostrar senha"]\').click()');
  assert.equal(await evaluate("document.querySelector('input[name=password]').type"), 'text');
  assert.equal(await evaluate('authCalls.length'), 0, 'Mostrar senha não deve enviar o formulário');
  await evaluate('document.querySelector(\'[aria-label="Ocultar senha"]\').click()');
  assert.equal(await evaluate("document.querySelector('input[name=password]').type"), 'password');
  await evaluate("document.querySelector('#auth-username').focus()");
  assert.notEqual(
    await evaluate(
      "getComputedStyle(document.querySelector('#auth-username').parentElement).boxShadow",
    ),
    'none',
  );
  await evaluate(`{
    const user = document.querySelector('input[name=username]');
    const password = document.querySelector('input[name=password]');
    user.value = 'Eduardo';
    password.value = crypto.randomUUID();
    user.form.requestSubmit();
  }`);
  await wait("document.querySelector('.auth-submit[disabled]')?.textContent.includes('Entrando')");
  await wait(
    "[...document.querySelectorAll('[data-sonner-toast]')].some(el=>el.innerText.includes('Muitas tentativas'))",
  );
  assert.equal(await evaluate("document.querySelector('.auth-submit').disabled"), true);
  await wait("!document.querySelector('.auth-submit').disabled");
  await wait("!document.body.innerText.includes('Muitas tentativas')");
  assert.equal(await evaluate("!!document.querySelector('[role=alert]')"), false);
  await evaluate("document.querySelector('form').requestSubmit()");
  await wait(
    "[...document.querySelectorAll('[data-sonner-toast]')].some(el=>el.innerText.includes('Usuário ou senha inválidos'))",
  );
  await evaluate("document.querySelector('form').requestSubmit()");
  await wait("document.querySelector('main h1')?.textContent === 'Visão geral'");
  await verifyLayout('compras', 'painel');
  await evaluate(
    "[...document.querySelectorAll('.buy-shell aside nav [aria-hidden=false] button')].find(b => b.textContent === 'Nova solicitação').click()",
  );
  await wait("document.querySelector('main h1')?.textContent === 'Nova solicitação'");
  await verifyLayout('compras', 'formulario');
  await evaluate(
    "[...document.querySelectorAll('.buy-shell aside nav button')].find(b => b.textContent === 'Relatórios de compras').click()",
  );
  await wait("document.querySelector('main h1')?.textContent === 'Relatórios'");
  await verifyLayout('compras', 'relatorios');
  await evaluate(
    "[...document.querySelectorAll('nav button')].find(b => b.textContent === 'Nova conferência').click()",
  );
  await wait(
    "document.querySelector('main h1')?.textContent === 'Nova conferência' && moduleTokens.length === 2",
  );
  await wait(
    "!document.querySelector('#rx-access-key').disabled && document.activeElement.id === 'rx-access-key'",
  );
  await verifyLayout('conferencia', 'identificacao');
  await evaluate(`window.setValue = (field,value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await evaluate(`{
    const field = document.querySelector('#rx-access-key');
    setValue(field, '35261198765432000199550010000001231111111110');
    field.form.requestSubmit();
  }`);
  await wait(
    "document.querySelector('main h1')?.textContent === 'Conferência de NF-e' && !!document.querySelector('article input[type=number]')",
  );
  await evaluate("setValue(document.querySelector('article input[type=number]'), '4')");
  await wait("document.querySelector('form ol')?.innerText.includes('Cliente A')");
  await verifyLayout('conferencia', 'itens');
  await evaluate("document.querySelector('button[value=draft]').click()");
  await wait(
    "window.saved?.complete === false && !document.querySelector('button[value=draft]').disabled",
  );
  await evaluate("document.querySelector('button[value=finalize]').click()");
  await wait(
    "document.querySelector('[role=dialog]')?.innerText.includes('Finalizar mesmo assim')",
  );
  await evaluate(
    "[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='Finalizar mesmo assim').click()",
  );
  await wait(
    "[...document.querySelectorAll('form h2')].find(h=>h.textContent==='Distribuição registrada')?.textContent === 'Distribuição registrada' && !!document.querySelector('form ol li')",
  );
  await evaluate(
    "[...document.querySelectorAll('.il-sidebar nav button')].find(b => b.textContent === 'Relatórios de conferência').click()",
  );
  await wait("document.querySelector('main h1')?.textContent === 'Relatórios de conferência'");
  await evaluate(
    "[...document.querySelectorAll('main button')].find(b => b.textContent === 'Pendências').click()",
  );
  await wait("document.querySelector('main table tbody')?.innerText.includes('Cliente A')");
  await verifyLayout('conferencia', 'relatorios');
  await evaluate(
    "[...document.querySelectorAll('.il-sidebar nav button')].find(b => b.textContent === 'Nova conferência').click()",
  );
  await wait(
    "location.pathname.endsWith('/nova-conferencia') && document.activeElement === document.querySelector('#rx-access-key:enabled')",
  );
  await page.send('Input.insertText', { text: '35261198765432000199550010000001231111111179' });
  await wait(
    "document.querySelector('#rx-access-key:enabled')?.value === '35261198765432000199550010000001231111111179'",
  );
  await evaluate("document.querySelector('#rx-access-key').form.requestSubmit()");
  await wait("!!document.querySelector('input[type=file]:enabled')");
  assert.equal(
    await evaluate("document.querySelector('#rx-access-key').value"),
    '35261198765432000199550010000001231111111179',
  );
  await evaluate(`{
    const field = document.querySelector('input[type=file]:enabled');
    const transfer = new DataTransfer();
    transfer.items.add(new File(['<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe35261198765432000199550010000001231111111179"/></NFe>'], 'nota.xml'));
    field.files = transfer.files;
    field.form.requestSubmit();
  }`);
  await wait("window.imported && document.querySelector('main')?.innerText.includes('NF-e 124')");
  await evaluate(
    "[...document.querySelectorAll('nav button')].find(b => b.textContent.trim() === 'Visão geral').click()",
  );
  await wait("document.querySelector('main h1')?.textContent === 'Visão geral'");
  assert.ok(
    (await evaluate('moduleTokens')).every((token) => token === 'Bearer fake-session-token'),
  );
  assert.deepEqual(
    await evaluate('authCalls'),
    Array(3).fill({ email: 'eduardo@login.importlaser.invalid', hasPassword: true }),
  );
  await evaluate(
    "[...document.querySelectorAll('.buy-shell aside nav button')].find(b=>b.textContent==='Pendências').click()",
  );
  await wait("document.querySelector('main h1')?.textContent==='Pendências de Compras'");
  await verifyLayout('compras', 'pendencias');
  await wait('!!document.querySelector(\'[aria-label="Alertas ativos de conferência"] button\')');
  await evaluate(
    'document.querySelector(\'[aria-label="Alertas ativos de conferência"] button\').click()',
  );
  await wait(
    "location.pathname==='/relatorios-conferencia' && document.querySelector('main h1')?.textContent==='Relatórios de conferência'",
  );
  console.log('HOM-10 bloqueio 429, credenciais inválidas, login e relatórios por setor');
  console.log(
    'UI OK: ambos os módulos em 1920, 1366, 1024, 390 e 320 px. Login, importação, rascunho, finalização e troca de módulo verificados.',
  );
} finally {
  page?.close();
  await browser.send('Target.disposeBrowserContext', { browserContextId });
  browser.close();
}
