import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { withPurchaseDatabase } from './purchase-test-db.mjs';
await withPurchaseDatabase(async ({ db, q, connect, migration, file }) => {
  await q(migration('20261217090000'));
  await q(file('supabase/tests/company_history.sql'));
  const [a, b, user, other, vendor, customer] = Array.from({ length: 6 }, () => id());
  for (const u of [user, other]) {
    await q('insert into auth.users(id) values($1)', [u]);
    await q("insert into user_profiles(id,full_name,role) values($1,'Teste','comprador')", [u]);
    await q('insert into company_memberships values($1,$2)', [u, a]);
  }
  await q('insert into companies(id) values($1),($2)', [a, b]);
  await q("insert into suppliers(id,legal_name) values($1,'Potencial')", [vendor]);
  await q("insert into customers(id,name) values($1,'Zé da Manga')", [customer]);
  async function request(rc, bc) {
    const batch = id(),
      req = id();
    await q(
      'insert into purchase_batches(id,supplier_id,company_id,confirmed_by) values($1,$2,$3,$4)',
      [batch, vendor, bc, user],
    );
    await q(
      "insert into purchase_requests(id,batch_id,supplier_id,customer_id,company_id,original_product_description,requested_quantity,customer_position,item_position) values($1,$2,$3,$4,$5,'Cartucho 122XL Black',12,1,1)",
      [req, batch, vendor, customer, rc],
    );
    return req;
  }
  for (const [r, batch] of [
    [a, a],
    [null, a],
    [null, b],
    [null, null],
    [a, b],
  ]) {
    await q(
      'insert into purchase_entries(purchase_request_id,supplier_id,quantity,unit_price,created_by) values($1,$2,7,51,$3)',
      [await request(r, batch), vendor, user],
    );
  }
  const one = await connect(user);
  assert.equal((await one.query('select * from purchase_entries')).rowCount, 2);
  assert.equal((await one.query('select * from list_company_purchases($1)', [a])).rowCount, 2);
  await assert.rejects(one.query('select * from list_company_purchases($1)', [b]), {
    code: '42501',
  });
  console.log('HIST-02 HIST-06 RLS e origens OK');
  assert.deepEqual((await q(file('scripts/count-company-purchases.sql'))).rows, [
    { status: 'active', recovered: '3', unresolved: '2' },
  ]);
  console.log('HIST-07 contagem OK');
  await q(migration('20261217091000'));
  const target = await request(a, a);
  const buy = (client, qty, price, key = id(), requestId = target) =>
    client.query('select record_company_purchase($1,$2,$3,$4) as id', [requestId, qty, price, key]);
  for (const qty of [0, 1.5, -1, 13, 'NaN', null])
    await assert.rejects(buy(one, qty, 1), /quantidade/i);
  for (const price of [0, -1, 0.0000001, 'NaN', 'Infinity', null])
    await assert.rejects(buy(one, 1, price), /valor/i);
  assert.equal(
    (await q('select * from purchase_entries where purchase_request_id=$1', [target])).rowCount,
    0,
  );
  await assert.rejects(buy(one, 1, 1, id(), await request(b, b)), { code: '42501' });
  await assert.rejects(
    one.query('update purchase_requests set requested_quantity=1 where id=$1', [target]),
    { code: '42501' },
  );
  const firstKey = id();
  await buy(one, 5, '51.000001', firstKey);
  assert.equal(
    (await q('select allocated_quantity from purchase_requests where id=$1', [target])).rows[0]
      .allocated_quantity,
    '0.0000',
  );
  await assert.rejects(
    one.query('update purchase_requests set requested_quantity=4 where id=$1', [target]),
    { code: '42501' },
  );
  console.log('BUY-08 separação de recebimento OK');
  const two = await connect(other);
  const replay = await buy(one, 5, '51.000001', firstKey);
  assert.equal(
    replay.rows[0].id,
    (await q('select id from purchase_entries where operation_group_id=$1', [firstKey])).rows[0].id,
  );
  await assert.rejects(buy(two, 5, '51.000001', firstKey), /operação/i);
  await assert.rejects(buy(one, 5, 52, firstKey), /operação/i);
  assert.equal(
    (await q('select unit_price from purchase_entries where purchase_request_id=$1', [target]))
      .rows[0].unit_price,
    '51.000001',
  );
  console.log('BUY-06 idempotência OK');
  await one.query('begin');
  try {
    await buy(one, 7, 51);
    const competing = assert.rejects(buy(two, 7, 51), /saldo/);
    const wait = await q('select pg_blocking_pids($1) as blockers', [two.processID]);
    if (!wait.rows[0].blockers.length) await q('select pg_sleep(0.1)');
    assert.ok(
      (
        await q('select pg_blocking_pids($1) as blockers', [two.processID])
      ).rows[0].blockers.includes(one.processID),
    );
    await one.query('commit');
    await competing;
  } finally {
    await one.query('rollback');
  }
  const saved = await q(
    'select quantity,total_amount from purchase_entries where purchase_request_id=$1 order by quantity',
    [target],
  );
  assert.deepEqual(saved.rows, [
    { quantity: '5.0000', total_amount: '255.00' },
    { quantity: '7.0000', total_amount: '357.00' },
  ]);
  await one.query('begin');
  const atomic = await request(a, a);
  await buy(one, 1, 50, id(), atomic);
  await one.query('rollback');
  assert.equal(
    (await q('select * from purchase_entries where purchase_request_id=$1', [atomic])).rowCount,
    0,
  );
  console.log('BUY-07 concorrência e rollback OK');
  const doc = id(),
    foreign = id();
  for (const [key, company] of [
    [doc, a],
    [foreign, b],
  ])
    await q(
      'insert into supplier_budgets select $1,$2,batch_id,supplier_id from purchase_requests where id=$3',
      [key, company, target],
    );
  async function code() {
    const res = await one.query(
      "select x->>'quoted_reference' as code from list_company_purchases($1) x where x->>'request'=$2",
      [a, target],
    );
    return res.rows.map((r) => r.code);
  }
  await q(
    "insert into supplier_budget_items values($1,$2,'accepted','OUTRA'),($3,$2,'pending','PENDENTE')",
    [foreign, target, doc],
  );
  assert.deepEqual(await code(), [null, null]);
  await q("insert into supplier_budget_items values($1,$2,'accepted','122XL')", [doc, target]);
  assert.deepEqual(await code(), ['122XL', '122XL']);
  await q("insert into supplier_budget_items values($1,$2,'corrected','DIFERENTE')", [doc, target]);
  assert.deepEqual(await code(), [null, null]);
  console.log('HIST-03 referência unívoca e isolada OK');
  console.log('BUY-01 BUY-02 limites OK');
});
