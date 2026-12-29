import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { descriptions, codes, fresh } from '../src/features/receiving/domain/matching.fixture.js';
import { associate, inspectPlan } from '../src/features/receiving/domain/inspectionPlan.js';
import { memoryFor } from '../src/features/purchases/domain/budgetIdentity.js';
import { compareExtractedBudgetLines } from '../src/features/purchases/domain/budgetComparison.js';

const issuer = '01149110000182';
function xml() {
  const base = '412612' + issuer + '55001000827638112345678';
  let digit =
    11 - ([...base].reverse().reduce((sum, n, i) => sum + Number(n) * (2 + (i % 8)), 0) % 11);
  const key = base + (digit >= 10 ? 0 : digit);
  assert.equal(key.length, 44);
  const lines = descriptions
    .map(
      (description, i) =>
        `<det nItem="${i + 1}"><prod><cProd>${codes[i]}</cProd><xProd>${description}</xProd><uCom>UN</uCom><qCom>${fresh[i][1]}</qCom><vUnCom>2</vUnCom><vProd>${fresh[i][1] * 2}</vProd></prod></det>`,
    )
    .join('');
  return `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${key}"><ide><serie>1</serie><nNF>827638</nNF><dhEmi>2026-12-01T12:00:00-03:00</dhEmi></ide><emit><CNPJ>${issuer}</CNPJ></emit><dest><CNPJ>12345678000195</CNPJ></dest>${lines}</infNFe></NFe><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`;
}

export async function checkIdentification({
  q,
  connect,
  company,
  actor,
  inspector,
  sales,
  purchases,
  buy,
  review,
}) {
  for (const [fiscal, requested, ok] of [
    [descriptions[4], 'toner ce285', true],
    [descriptions[4], 'Toner CE285X', false],
    [descriptions[4], 'Toner Brother CE285A', false],
    [descriptions[5], 'Lâmina DB HP1010', true],
    [descriptions[5], 'Lâmina WB HP1010', false],
    [descriptions[1], 'Toner CB 542 C', false],
  ]) {
    assert.equal(
      (await q('select compatible_receiving_link($1,$2,null) ok', [fiscal, requested])).rows[0].ok,
      ok,
    );
  }
  for (const [offer, request] of [
    ['Toner CB542-X Y', 'Toner CB542 Y'],
    ['Toner CB542 Y C', 'Toner CB542 Y'],
    ['Toner CE285A V2', 'Toner CE285A'],
  ]) {
    const { rows } = await q(
      'select compatible_receiving_link($1,$2,null) fiscal,budget_compatible($1,$2,null) commercial',
      [offer, request],
    );
    assert.deepEqual(rows, [{ fiscal: false, commercial: false }]);
  }
  const vendor = id();
  await q("insert into suppliers(id,legal_name,cnpj) values($1,'Master simulada',$2)", [
    vendor,
    issuer,
  ]);
  const expected = new Map();
  for (const client of ['A', 'B']) {
    const lines = fresh.map(([description, n], i) => ({
      description: client === 'B' && i === 4 ? 'Toner CE285A' : description,
      quantity: n / 2,
      unitPrice: 2,
    }));
    const submission = (
      await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
        company,
        'Novo ' + client,
        JSON.stringify(lines),
      ])
    ).rows[0].id;
    const orders = (
      await q(
        'select id,original_product_description name from purchase_requests where seller_submission_id=$1',
        [submission],
      )
    ).rows;
    assert.equal(orders.length, 7);
    let batch;
    for (const row of orders) {
      batch = (await purchases.query('select classify_seller_request($1,$2) id', [row.id, vendor]))
        .rows[0].id;
      const index = lines.findIndex((l) => l.description === row.name);
      expected.set(row.id, { index, client, n: lines[index].quantity });
    }
    await purchases.query('select close_purchase_lot($1)', [batch]);
    for (const { id: key } of orders) {
      const { n } = expected.get(key);
      if (n === 23) {
        await buy(key, 3);
        await buy(key, 20);
      } else await buy(key, n);
    }
  }
  const history = async (client = inspector, scope = company, kind = 'inspection') =>
    (await client.query('select association_memory($1,$2) data', [scope, kind])).rows[0].data;
  const memory = async () => memoryFor(await history(), company, vendor);
  assert.deepEqual(await memory(), []);
  await assert.rejects(history(sales), { code: '42501' });
  await assert.rejects(history(inspector, id()), { code: '42501' });
  await assert.rejects(history(purchases), { code: '42501' });
  await assert.rejects(inspector.query('select * from confirmed_product_matches'), {
    code: '42501',
  });
  const balances = async () =>
    (
      await inspector.query(
        'select to_jsonb(r) entry from receiving_details($1) r where supplier_id=$2 order by batch_sequence desc',
        [company, vendor],
      )
    ).rows.map((x) => x.entry);
  const pending = await balances();
  assert.equal(pending.length, 14);
  assert.equal(new Set(pending.map((x) => x.batch_sequence)).size, 2);
  assert.equal(
    pending.reduce((a, r) => a + Number(r.pending_quantity), 0),
    74,
  );
  const result = (
    await inspector.query('select submit_invoice_xml($1,$2) result', [xml(), company])
  ).rows[0].result;
  assert.ok(result.invoice_id, JSON.stringify(result));
  const note = result.invoice_id;
  const lines = (
    await inspector.query('select * from invoice_items where invoice_id=$1 order by item_number', [
      note,
    ])
  ).rows;
  assert.equal(lines.length, 7);
  assert.equal(
    lines.reduce((a, row) => a + Number(row.invoiced_quantity), 0),
    74,
  );
  const suggest = (history) =>
    lines.map((row, index) =>
      associate(
        {
          ...row,
          company_id: company,
          received: String(index === 4 ? 45 : row.invoiced_quantity * 1),
        },
        pending,
        vendor,
        history,
      ),
    );
  const xs = suggest([]);
  assert.deepEqual(
    xs.map((x) => x.localRequests.length),
    Array(7).fill(2),
  );
  const input = xs.map(({ id, received, localRequests }) => ({ id, received, localRequests }));
  const { rows, issues } = inspectPlan(xs, pending, [], vendor);
  assert.deepEqual(
    issues.map((i) => [i.type, i.quantity]),
    [
      ['shortage', 1],
      ['waiting', 1],
    ],
  );
  const check = (rows) => {
    assert.equal(rows.length, 14);
    assert.equal(new Set(rows.map((r) => r.purchase_request_id)).size, 14);
    for (const r of rows) {
      const { index, client, n } = expected.get(r.purchase_request_id);
      assert.equal(lines[index].id, r.item_id);
      assert.equal(Number(r.allocated_quantity), n - Number(client === 'B' && index === 4));
    }
    assert.equal(
      rows.reduce((a, r) => a + Number(r.allocated_quantity), 0),
      73,
    );
  };
  check(rows);
  const { plan } = await review(inspector, note, input);
  check(plan.rows);
  assert.deepEqual(await memory(), []);
  await inspector.query('begin');
  try {
    const zero = input.map((r) => ({ ...r, received: '0' }));
    const empty = (await review(inspector, note, zero)).plan;
    assert.ok((await review(inspector, note, zero, empty)).saved);
    assert.deepEqual(await memory(), []);
  } finally {
    await inspector.query('rollback');
  }
  const saved = await Promise.all([
    review(inspector, note, input, plan),
    review(await connect(actor), note, input, plan),
  ]);
  assert.ok(saved.every((r) => r.saved));
  check(
    (await inspector.query('select * from distribution_items where invoice_id=$1', [note])).rows,
  );
  assert.deepEqual(
    (await balances()).map((r) => [expected.get(r.request_id).client, Number(r.pending_quantity)]),
    [['B', 1]],
  );
  assert.equal(
    (
      await q("select * from occurrences where invoice_id=$1 and occurrence_type='shortage'", [
        note,
      ])
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await q('select * from confirmed_product_matches where supplier_id=$1 and confirmed_by=$2', [
        vendor,
        actor,
      ])
    ).rowCount,
    14,
  );
  console.log(
    'MAT-03 XML 827638 sintético, 2 lotes, 14 compras, 7/7, 73/73, falta 1, 37+36, zero trocas, concorrência',
  );
  // Replay the exact migration seed against existing confirmations, in an empty temporary target.
  const migration = readFileSync('supabase/migrations/20261229180000_product_matching.sql', 'utf8');
  const seed = migration
    .slice(migration.indexOf('-- Seed only'))
    .replaceAll('public.confirmed_product_matches', 'pg_temp.seed_matches');
  await q('create temp table seed_matches (like public.confirmed_product_matches including all)');
  await q(seed);
  await q(seed);
  assert.equal(
    (
      await q('select * from seed_matches where supplier_id=$1 and confirmed_by=$2', [
        vendor,
        actor,
      ])
    ).rowCount,
    14,
  );
  assert.ok((await q("select * from seed_matches where origin='budget'")).rowCount >= 2);
  assert.equal(
    (
      await q(
        'select company_id,supplier_id,origin,line_id,request_id,confirmed_by from confirmed_product_matches except select company_id,supplier_id,origin,line_id,request_id,confirmed_by from seed_matches',
      )
    ).rowCount,
    0,
  );
  const before = await memory();
  assert.equal(before.length, 8);
  const budgets = await history(purchases, company, 'budget');
  assert.ok(budgets.length >= 2);
  // Exclusively the disposable cluster of check-integrated-db. Preserve validated evidence, including across CASCADE.
  const db = await connect();
  await db.query('begin');
  try {
    await db.query('truncate purchase_requests,invoices,supplier_budgets cascade');
    const audit = await db.query(
      'select count(*) from confirmed_product_matches where supplier_id=$1',
      [vendor],
    );
    assert.equal(Number(audit.rows[0].count), 14);
    await db.query('set local role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
    const after = memoryFor(await history(db), company, vendor);

    assert.deepEqual(after, before);
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [
      (await purchases.query('select auth.uid() id')).rows[0].id,
    ]);
    const preserved = await history(db, company, 'budget');
    assert.deepEqual(preserved, budgets);
    const renewed = pending.map((p) => ({ ...p, request_id: id() }));
    for (const item of xs) {
      const match = associate(item, renewed, vendor, after);
      assert.match(match.reason, /anteriormente/);
      assert.equal(match.localRequests.length, 2);
    }
    const offer = preserved.find((x) => x.original === 'Tinta 544 Black');
    assert.ok(offer);
    const budgetMatch = compareExtractedBudgetLines(
      [{ description: offer.original }],
      [{ id: id(), description: offer.requested }],
      memoryFor(preserved, company, offer.supplier_id),
    )[0];
    assert.match(budgetMatch.matchReason, /anteriormente/);
    await db.query('reset role');
    await db.query('update confirmed_product_matches set revoked_at=now() where supplier_id=$1', [
      vendor,
    ]);
    await db.query('set local role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
    assert.equal(memoryFor(await history(db), company, vendor).length, 0);
  } finally {
    await db.query('rollback');
  }
  console.log(
    'MAT-02 sem acesso cruzado, sem memória de prévia ou zero e reutilização após limpeza de compras, notas e orçamentos',
  );
}
