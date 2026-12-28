import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
export async function checkBudgetLots({ q, connect, buyer, company, sales, purchases, inspector }) {
  assert.ok(
    (
      await q(
        "select budget_compatible('Tinta universal EPSON CANON HP BROTHER Black 100ml','Tinta universal preta Black 100ml',null) ok",
      )
    ).rows[0].ok,
  );
  for (const value of ['1.5K', '1,5K', '1,5 K']) {
    const { rows } = await q(
      "select budget_compatible($1,'Toner TN217 Black 5K',null) bad, budget_compatible($1,'Toner TN217 Black 1.5K',null) ok",
      ['Toner TN217/213 Black ' + value],
    );
    assert.deepEqual(rows, [{ bad: false, ok: true }]);
  }
  const { commercialDescription } =
    await import('../src/features/purchases/domain/budgetIdentity.js');
  const original = 'CART DE TONER COMPATIVEL C/ TN217/213 BLACK 3K BYQUALY';
  for (const requested of ['Toner TN217 BK', 'Toner 217 Black']) {
    const test = await q("select budget_compatible($1,$2,'8331') ok", [
      commercialDescription(original),
      requested,
    ]);
    assert.equal(test.rows[0].ok, true);
  }
  console.log('PDFR-02 descrição comercial compatível com as duas solicitações');
  const vendor = id();
  await q("insert into suppliers(id,legal_name) values($1,'Potencial teste')", [vendor]);
  const row = {
    id: id(),
    importId: id(),
    supplier: 'Potencial teste',
    seller: 'Eduardo',
    client: 'Petroski',
    sku: 'Toner TN217',
    quantity: 3,
    status: 'Comprado',
    purchasedQty: 3,
    unitCost: 20.6,
    purchaseDate: '2026-12-28',
    purchasedAt: '2026-12-28T12:00:00Z',
  };
  const save = (rev) =>
    purchases.query('select save_buyer_workspace($1,$2)', [
      rev,
      JSON.stringify({
        requests: [row],
        imports: [{ id: row.importId, sequence: 1 }],
        suppliers: [row.supplier],
        sellers: [row.seller],
      }),
    ]);
  const rev = Number((await q('select revision from buyer_workspace')).rows[0].revision);
  await save(rev);
  row.notes = 'Revisado';
  await save(rev + 1);
  await assert.rejects(save(rev + 1), { code: '40001' });
  assert.deepEqual(
    (
      await q(
        'select total_amount::text value from purchase_entries where purchase_request_id=$1',
        [row.id],
      )
    ).rows.map((r) => Number(r.value)),
    [61.8],
  );
  console.log('BUD-01 cadastro, edição, revisão e histórico financeiro');
  const lots = [],
    splits = [];
  for (const quantity of [3, 2]) {
    const submission = (
      await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
        company,
        'Teste TN ' + quantity,
        JSON.stringify([
          {
            description: quantity === 3 ? 'Toner Brother TN-217' : 'Toner 217 Black',
            quantity,
            unitPrice: 20.6,
          },
        ]),
      ])
    ).rows[0].id;
    const requestId = (
      await q('select id from purchase_requests where seller_submission_id=$1', [submission])
    ).rows[0].id;
    const lot = (
      await purchases.query('select classify_seller_request($1,$2) id', [requestId, vendor])
    ).rows[0].id;
    await purchases.query('select close_purchase_lot($1)', [lot]);
    lots.push(lot);
    splits.push({ requestId, quantity });
  }
  const path = company + '/' + id() + '.pdf';
  await q(
    `insert into storage.objects(bucket_id,name,metadata) values('supplier-budgets',$1,'{"mimetype":"application/pdf"}')`,
    [path],
  );
  const register = (list, db = purchases, scope = company) =>
    db.query("select register_budget_lots($1,$2,$3,$4,'teste.pdf') id", [
      scope,
      vendor,
      list,
      path,
    ]);
  await assert.rejects(register(lots, inspector), { code: '42501' });
  await assert.rejects(register(lots, purchases, id()), { code: '42501' });
  await assert.rejects(register([lots[0], lots[0]]), /Lote/);
  const doc = (await register(lots)).rows[0].id;
  const link = (changes = {}, db = purchases) =>
    db.query('select confirm_supplier_budget_link($1,$2,$3) id', [
      doc,
      splits[0].requestId,
      JSON.stringify({
        sourceKey: 'pdf:1',
        description: 'Toner TN217/213 Black 3K Byqualy',
        quantity: 5,
        unitPrice: 20.6,
        lineTotal: 103,
        splits,
        ...changes,
      }),
    ]);
  for (const description of ['Toner TN218 Black', 'Toner TN217 Cyan', 'Toner HP TN217 Black'])
    await assert.rejects(link({ description }), /incompatível/);
  await assert.rejects(link({ quantity: 4 }), /Rateio/);
  const n = async () => Number((await q('select count(*) n from purchase_entries')).rows[0].n);
  const before = await n();
  await purchases.query('begin');
  try {
    const source = {
      description: original,
      unit: 'UN',
      supplierCode: '8331',
      quantity: '5',
      unitPrice: '21.278',
      lineTotal: '106.39',
    };
    const { rows } = await link({
      ...source,
      description: commercialDescription(original),
      original: source,
    });
    const saved = (
      await purchases.query(
        'select source_values, splits, line_total, unit_price from supplier_budget_items where id=$1',
        [rows[0].id],
      )
    ).rows[0];
    assert.deepEqual(saved.source_values, source);
    assert.deepEqual(saved.splits, splits);
    assert.equal(Number(saved.line_total), 106.39);
    assert.equal(Number(saved.unit_price), 21.278);
    console.log('PDFR-02 RPC de confirmação preserva original, valores e parcelas');
  } finally {
    await purchases.query('rollback');
  }
  const ids = await Promise.all([link(), link({}, await connect(buyer))]);
  assert.equal(ids[0].rows[0].id, ids[1].rows[0].id);
  await assert.rejects(link({ sourceKey: 'pdf:2' }), /saldo/);
  assert.equal(await n(), before);
  assert.equal(
    (await inspector.query('select * from supplier_budgets where id=$1', [doc])).rowCount,
    0,
  );
  assert.equal(
    Number(
      (await q('select sum(line_total) n from supplier_budget_items where budget_id=$1', [doc]))
        .rows[0].n,
    ),
    103,
  );
  console.log('BUD-02 lotes 3+2, RLS, concorrência, precisão e conflitos');
}
