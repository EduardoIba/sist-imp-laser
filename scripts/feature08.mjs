import { fiscalFailure, fiscalRequest } from '../supabase/functions/meudanfe-lookup/errors.mjs';
test('FIS-07 mensagens específicas sem SQL ou detalhes desconhecidos', async () => {
  for (const [code, word] of Object.entries({
    F0801: 'destinatário',
    F0802: 'cadastrado',
    F0803: 'inativo',
    F0804: 'emitente',
    F0805: 'estrutura',
    F0806: 'incompleto',
    F0807: 'chave',
    F0808: 'autorização',
    F0812: 'sem número',
    F0813: 'inválido',
    F0814: 'repetido',
    F0815: 'conflitante',
    external: 'obter',
    42501: 'permissão',
  })) {
    const failure = fiscalFailure({ code, message: 'private detail' });
    assert.ok(failure.error.toLowerCase().includes(word), code);
    assert.ok(!JSON.stringify(failure).includes('private'));
  }
  for (const code of ['__proto__', '23502', undefined])
    await assert.rejects(
      fiscalRequest(async () => {
        throw { code, message: 'secret', reference: 'private' };
      }),
      (e) => e.message.includes('referência') && !/secret|private/.test(e.message),
    );
});
// Local integration suite. No network outside the disposable Postgres instance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { withPurchaseDatabase } from './purchase-test-db.mjs';

const readArchive = () =>
  JSON.parse(
    execFileSync(
      'python',
      [
        '-c',
        `
from pathlib import Path
import os,json,zipfile,xml.etree.ElementTree as ET
out=[]
with zipfile.ZipFile(os.environ.get('FEATURE08_ZIP',Path.home()/'Downloads/NFE-20261222-104559.zip')) as z:
 for name in z.namelist():
  raw=z.read(name)
  assert len(raw)<=10485760 and b'<!DOCTYPE' not in raw.upper()
  n=ET.fromstring(raw).find('.//{*}infNFe')
  rows=[]
  for i in n.findall('{*}det'):
   p=i.find('{*}prod')
   rows.append([int(i.findtext('{*}nItem'))]+[p.findtext('{*}'+k) for k in ['cProd','xProd','uCom','qCom','vUnCom','vProd']])
  out.append(dict(source=raw.decode('utf8'),key=n.attrib['Id'][3:],dest=n.findtext('{*}dest/{*}CNPJ'),number=n.findtext('{*}ide/{*}nNF'),rows=rows))
print(json.dumps(out))
`,
      ],
      { encoding: 'utf8' },
    ),
  );
const key = '35261198765432000199550010000001231111111110';
const company = randomUUID(),
  actor = randomUUID();
const item = (a = '', c = '') =>
  `<det ${a}>${c}<prod><cProd>001</cProd><xProd>Teste</xProd><uCom>UN</uCom><qCom>2</qCom><vUnCom>1.25</vUnCom><vProd>2.50</vProd></prod></det>`;
const xml = (lines = item('nItem="1"')) =>
  `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${key}"><ide><serie>1</serie><nNF>123</nNF><dhEmi>2026-12-01T12:00:00-03:00</dhEmi></ide><emit><CNPJ>${key.slice(6, 20)}</CNPJ></emit><dest><CNPJ>12345678000195</CNPJ></dest>${lines}</infNFe></NFe><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`;

test('Feature 08 PostgreSQL', async (t) =>
  withPurchaseDatabase(async ({ q, migration, connect }) => {
    const core = migration('20261119184918');
    await q(
      core.slice(
        core.indexOf('create table public.invoices'),
        core.indexOf('create table public.receiving_inspections'),
      ) +
        `
 alter table invoices add column company_id uuid;
 create table invoice_xml_sources(invoice_id uuid primary key references invoices,source text not null);
 create role service_role;create schema sefaz_private;
 create function auth.role() returns text language sql as $$ select current_setting('request.jwt.claim.role',true) $$;
 alter table companies add column cnpj text;
 insert into auth.users values('${actor}','x');
 insert into user_profiles(id,full_name,role) values('${actor}','Teste','conferente');
 insert into companies(id,cnpj) values('${company}','12345678000195');
 insert into company_memberships values('${actor}','${company}');
 insert into suppliers(legal_name,cnpj) values('Teste','${key.slice(6, 20)}');
 set request.jwt.claim.sub='${actor}';`,
    );
    const workflows = migration('20261126130000');
    await q(
      workflows.slice(
        workflows.indexOf('create function public.import_invoice_xml'),
        workflows.indexOf('create or replace function public.receiving_pending_requests'),
      ),
    );
    await q(migration('20261210120000'));
    await q(migration('20261222150000'));
    await q(migration('20261222151000'));
    await q(migration('20261222152000'));
    await t.test('FIS-09 regressão de permissões e protocolo da suíte SQL existente', async () => {
      await q(`alter table auth.users add column email text;
       alter table companies alter column id set default gen_random_uuid();
       alter table companies add column legal_name text,add column created_by uuid;
       alter table company_memberships add column is_default boolean, add column granted_by uuid`);
      const { readFileSync } = await import('node:fs');
      const results = await q(readFileSync('supabase/tests/meudanfe_lookup.sql', 'utf8'));
      assert.equal(results.at(-1).rows[0].result, 'meudanfe_lookup_ok');
    });
    const one = async (sql, args) => (await q(sql, args)).rows[0];
    const ingest = async (source, k = key) =>
      (await one('select import_meudanfe_xml($1,$2,$3) id', [source, company, k])).id;
    async function check(name, run) {
      await t.test(name, async () => {
        await q('begin');
        try {
          await run();
        } finally {
          await q('rollback');
        }
        assert.equal((await one('select count(*)::int n from invoices')).n, 0);
      });
    }
    await check('FIS-13 Master 14 e Potencial 8, repetição e fonte integral', async () => {
      const docs = readArchive();
      assert.deepEqual(
        docs.map((d) => d.rows.length).sort((a, b) => a - b),
        [8, 14],
      );
      for (const d of docs) {
        await q('update companies set cnpj=$1', [d.dest]);
        await q('insert into suppliers(legal_name,cnpj) values($1,$2)', [
          d.number,
          d.key.slice(6, 20),
        ]);
        const id = await ingest(d.source, d.key);
        assert.equal(await ingest(d.source, d.key), id);
        assert.ok(
          (
            await one('select source=$1 exact from invoice_xml_sources where invoice_id=$2', [
              d.source,
              id,
            ])
          ).exact,
        );
        const equal = await one(
          `select count(*)::int n from invoice_items i join jsonb_array_elements($2::jsonb) r
    on i.item_number=(r->>0)::int where invoice_id=$1 and supplier_product_code=r->>1 and description=r->>2 and unit=r->>3
    and invoiced_quantity=(r->>4)::numeric and unit_price=(r->>5)::numeric and total_amount=(r->>6)::numeric`,
          [id, JSON.stringify(d.rows)],
        );
        assert.equal(equal.n, d.rows.length);
      }
      assert.equal((await one('select count(*)::int n from invoice_items')).n, 22);
    });
    for (const line of [
      item('nItem="1"'),
      item('', '<nItem>1</nItem>'),
      item('nItem="1"', '<nItem>1</nItem>'),
    ]) {
      await check('FIS-11 representação equivalente ' + line.slice(0, 30), async () => {
        await ingest(xml(line));
        assert.deepEqual(
          await one(
            'select item_number,supplier_product_code,invoiced_quantity,total_amount from invoice_items',
          ),
          {
            item_number: 1,
            supplier_product_code: '001',
            invoiced_quantity: '2.0000',
            total_amount: '2.50',
          },
        );
      });
    }
    const first = item('nItem="1"');
    for (const [code, last] of [
      ['F0812', item()],
      ['F0813', item('nItem="0"')],
      ['F0813', item('', '<nItem>x</nItem>')],
      ['F0814', first],
      ['F0815', item('nItem="2"', '<nItem>3</nItem>')],
      ['F0815', item('', '<nItem>2</nItem><nItem>2</nItem>')],
    ]) {
      await check('FIS-06 último item inválido ' + code, async () =>
        assert.rejects(ingest(xml(first + last)), { code }),
      );
    }
    await check('FIS-05 destinatário divergente', async () =>
      assert.rejects(ingest(xml().replace('12345678000195', '12345678000196')), { code: 'F0801' }),
    );
    await check('FIS-05 protocolo divergente', async () =>
      assert.rejects(ingest(xml().replace('100</cStat>', '101</cStat>')), { code: 'F0808' }),
    );
    for (const [name, origin, role] of [
      ['import_invoice_xml', 'upload', 'authenticated'],
      ['import_sefaz_invoice_xml', 'sefaz', 'service_role'],
    ]) {
      await check('FIS-12 procedência e assinatura ' + origin, async () => {
        await q("select set_config('request.jwt.claim.role',$1,true)", [role]);
        const source = xml(item('', '<nItem>1</nItem>')).replace(
          '</NFe>',
          '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"/></NFe>',
        );
        await q('select ' + name + '($1,$2)', [source, company]);
        assert.deepEqual(
          await one('select source,origin,item_format,signature_state from invoice_xml_sources'),
          { source, origin, item_format: 'child', signature_state: 'present_unverified' },
        );
      });
    }
    await check('FIS-12 declaração direta não comprova canal nem assinatura', async () => {
      await ingest(xml());
      assert.deepEqual(
        await one('select origin,item_format,signature_state from invoice_xml_sources'),
        { origin: 'declared', item_format: 'attribute', signature_state: 'absent' },
      );
    });
    await check('FIS-09 SEFAZ exige serviço', async () =>
      assert.rejects(q('select import_sefaz_invoice_xml($1,$2)', [xml(), company]), {
        code: '42501',
      }),
    );
    for (const [setup, code] of [
      ['update suppliers set is_active=false', 'F0803'],
      ['update suppliers set cnpj=null', 'F0802'],
      ["update user_profiles set role='comprador'", '42501'],
      ['update company_memberships set company_id=gen_random_uuid()', '42501'],
    ]) {
      await check('FIS-09 vínculo e fornecedor ' + code, async () => {
        await q(setup);
        await assert.rejects(ingest(xml()), { code });
      });
    }
    const submit = async (source) =>
      (await one('select submit_invoice_xml($1,$2) result', [source, company])).result;
    await check(
      'FIS-08 identificador privado vincula sucesso e rejeição à chave do upload',
      async () => {
        assert.equal((await submit(xml(item()))).code, 'F0812');
        assert.ok((await submit(xml())).invoice_id);
        const row = await one(
          "select count(*)::int n from sefaz_private.fiscal_events where attempt_id is null and key_ref=sha256(convert_to(company_id::text||$1,'UTF8'))",
          [key],
        );
        assert.equal(row.n, 4);
      },
    );
    await check('FIS-06 reenvio de XML inválido não reutiliza uma nota sem validar', async () => {
      const first = await submit(xml());
      assert.ok(first.invoice_id);
      assert.equal((await submit(xml(item()))).code, 'F0812');
      assert.equal((await submit(xml())).invoice_id, first.invoice_id);
      assert.equal((await one('select count(*)::int n from invoice_items')).n, 1);
    });
    const reserve = async () =>
      (await one('select reserve_meudanfe_lookup($1,$2) result', [company, key])).result;
    const replay = async (source = null) =>
      (await one('select reprocess_meudanfe($1,$2,$3) result', [company, key, source])).result;
    await check('FIS-01 nota existente evita reserva', async () => {
      const id = await ingest(xml());
      assert.equal((await reserve()).invoice_id, id);
      assert.equal((await one('select count(*)::int n from sefaz_private.meudanfe_attempts')).n, 0);
    });
    await check('FIS-08 falha manual sem gravação parcial e com auditoria', async () => {
      const result = await submit(xml(item()));
      assert.equal(result.code, 'F0812');
      assert.deepEqual(
        await one(
          "select result,cost from sefaz_private.fiscal_events where operation_id=$1 and stage='import' order by id desc limit 1",
          [result.reference],
        ),
        { result: 'F0812', cost: 'none' },
      );
      assert.equal((await one('select count(*)::int n from invoices')).n, 0);
      assert.ok((await submit(xml())).invoice_id);
    });
    await check('FIS-02 cache privado permite corrigir cadastro sem reserva', async () => {
      await q(
        "insert into sefaz_private.meudanfe_state(access_key,company_id,phase,source,expires_at,received_at) values($1,$2,'received',$3,now()+interval '1 hour',now())",
        [key, company, xml()],
      );
      await q('update suppliers set is_active=false');
      assert.equal((await replay()).code, 'F0803');
      await q('update suppliers set is_active=true');
      assert.ok((await replay()).invoice_id);
      assert.equal((await one('select origin from invoice_xml_sources')).origin, 'edge');
      assert.equal(
        (await one('select source is null cleared from sefaz_private.meudanfe_state')).cleared,
        true,
      );
      assert.equal((await one('select count(*)::int n from sefaz_private.meudanfe_attempts')).n, 0);
    });
    await check('FIS-02 cópia vencida ou texto forjado não autoriza importação', async () => {
      await q(
        "insert into sefaz_private.meudanfe_state(access_key,company_id,phase,source,expires_at) values($1,$2,'received',$3,now()-interval '1 hour')",
        [key, company, xml()],
      );
      assert.equal((await replay()).status, 'miss');
      await assert.rejects(replay(xml()), { code: '42501' });
    });
    const advance = async (r, event, source = null) =>
      (
        await one('select advance_meudanfe($1,$2,$3,$4,$5) result', [
          r.attempt_id,
          r.owner,
          r.version,
          event,
          source,
        ])
      ).result;
    await check('FIS-03 disputa entre duas conexões e reserva duplicada', async () => {
      const first = await reserve();
      assert.equal(first.status, 'reserved');
      const other = await connect(actor);
      await other.query("begin;set local lock_timeout='200ms'");
      try {
        await assert.rejects(other.query('select reserve_meudanfe_lookup($1,$2)', [company, key]), {
          code: '55P03',
        });
      } finally {
        await other.query('rollback');
      }
      assert.equal((await reserve()).status, 'cooldown');
      assert.equal((await advance(first, 'send')).phase, 'sent');
      assert.equal((await advance(first, 'send')).phase, 'stale');
      assert.equal(
        (await one("select count(*)::int n from sefaz_private.fiscal_events where cost='possible'"))
          .n,
        1,
      );
    });
    await check('FIS-04 timeout após envio e expiração permitem apenas leitura', async () => {
      const first = await reserve();
      const sent = await advance(first, 'send');
      assert.equal((await advance({ ...first, ...sent }, 'failed')).phase, 'failed');
      await q("update sefaz_private.meudanfe_attempts set started_at=now()-interval '6 minutes'");
      const second = await reserve();
      assert.equal(second.mode, 'read');
      assert.equal((await advance(second, 'send')).phase, 'stale');
      assert.equal((await advance(second, 'received', xml())).phase, 'received');
      assert.ok((await replay(xml())).invoice_id);
      assert.equal(
        (await one("select count(*)::int n from sefaz_private.fiscal_events where cost='possible'"))
          .n,
        1,
      );
    });
    await check('FIS-10 aquisição simulada por acervo sem custo ou PUT', async () => {
      const r = await reserve();
      await q(
        'create or replace function sefaz_private.cache_enabled() returns boolean language sql as $$select true$$',
      );
      assert.equal((await advance(r, 'received', xml())).phase, 'received');
      await q('update suppliers set is_active=false');
      assert.equal((await replay()).code, 'F0803');
      await q('update suppliers set is_active=true');
      assert.ok((await replay()).invoice_id);
      assert.equal(
        (await one("select count(*)::int n from sefaz_private.fiscal_events where cost<>'none'")).n,
        0,
      );
    });
    await check('FIS-04 marcador permanece após expiração de XML sem PUT', async () => {
      const r = await reserve();
      await advance(r, 'received', xml());
      await q(
        "update sefaz_private.meudanfe_attempts set started_at=now()-interval '6 minutes';update sefaz_private.meudanfe_state set lease_until=now()-interval '1 minute',source=null",
      );
      const retry = await reserve();
      assert.equal(retry.mode, 'read');
      assert.equal((await advance(retry, 'send')).phase, 'stale');
    });
    await check(
      'FIS-04 Edge com PostgreSQL, timeout pós-envio e recuperação sem segundo PUT',
      async () => {
        let handler;
        const originalFetch = globalThis.fetch;
        const methods = [];
        let inArchive = false;
        globalThis.Deno = {
          serve(fn) {
            handler = fn;
          },
          env: { get: (k) => (k === 'SUPABASE_URL' ? 'https://test.invalid' : 'mock') },
        };
        globalThis.fetch = async (url, { method, body }) => {
          if (url.startsWith('https://api.meudanfe.com.br/')) {
            methods.push(method);
            if (method === 'PUT') throw new DOMException('timeout', 'TimeoutError');
            return inArchive
              ? Response.json({ type: 'NFE', format: 'XML', data: xml() })
              : new Response(null, { status: 404 });
          }
          assert.ok(url.startsWith('https://test.invalid/rest/v1/rpc/'));
          const name = url.split('/').at(-1);
          assert.ok(
            ['reprocess_meudanfe', 'reserve_meudanfe_lookup', 'advance_meudanfe'].includes(name),
          );
          const args = Object.entries(JSON.parse(body));
          const sql =
            'select public.' +
            name +
            '(' +
            args.map(([k], i) => k + '=> $' + (i + 1)).join(',') +
            ') response';
          return Response.json(
            (
              await one(
                sql,
                args.map(([, v]) => v),
              )
            ).response,
          );
        };
        try {
          await import('../supabase/functions/meudanfe-lookup/index.ts');
          const request = () =>
            handler(
              new Request('https://test.invalid', {
                method: 'POST',
                headers: { Authorization: 'Bearer mock' },
                body: JSON.stringify({ companyId: company, accessKey: key }),
              }),
            );
          const failed = await request();
          assert.equal((await failed.json()).code, 'pending');
          assert.equal((await request()).status, 429);
          await q(
            "update sefaz_private.meudanfe_attempts set started_at=now()-interval '6 minutes'",
          );
          inArchive = true;
          const id = (await (await request()).json()).invoice_id;
          assert.ok(id);
          assert.equal((await (await request()).json()).invoice_id, id);
          assert.deepEqual(methods, ['GET', 'PUT', 'GET']);
          assert.equal((await one('select count(*)::int n from invoice_items')).n, 1);
        } finally {
          globalThis.fetch = originalFetch;
          delete globalThis.Deno;
        }
      },
    );
    await check('FIS-03 posse vencida não aceita resposta tardia', async () => {
      const r = await reserve();
      await q("update sefaz_private.meudanfe_state set lease_until=now()-interval '1 minute'");
      assert.equal((await advance(r, 'received', xml())).phase, 'stale');
      assert.equal((await replay()).status, 'miss');
    });
  }));
