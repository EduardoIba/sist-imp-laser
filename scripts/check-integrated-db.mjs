import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { withPurchaseDatabase } from './purchase-test-db.mjs';

// Stand-ins for Supabase infrastructure only. Run the application's migrations in order.
async function initialize(q, migration) {
  await q(`create role authenticated;create role anon; create role service_role;
create schema auth;create schema storage;create schema vault;
create table auth.users(id uuid primary key,email text,encrypted_password text,raw_user_meta_data jsonb,raw_app_meta_data jsonb,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
create function auth.role() returns text language sql as $$select current_user::text$$;
grant usage on schema auth to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner uuid,owner_id text,metadata jsonb);
create table vault.secrets(id uuid);
create table vault.decrypted_secrets(id uuid,decrypted_secret text);`);
  for (const name of readdirSync('supabase/migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    try {
      await q(
        migration(name).replace(
          'create extension if not exists supabase_vault with schema vault;',
          '',
        ),
      );
    } catch (e) {
      console.error(name, e.message, e.where);
      throw e;
    }
  }
}
await withPurchaseDatabase(async ({ q, connect }) => {
  const company = id(),
    supplier = id(),
    actor = id(),
    buyer = id(),
    seller = id();
  for (const [uid, role] of [
    [actor, 'conferente'],
    [seller, 'vendedor'],
    [buyer, 'comprador'],
  ]) {
    await q('insert into auth.users(id) values($1)', [uid]);
    await q('insert into user_profiles(id,full_name,role) values($1,$2,$2)', [uid, role]);
  }
  await q(
    "insert into companies(id,legal_name,cnpj,created_by) values($1,'Empresa','12345678000195',$2)",
    [company, buyer],
  );
  await q(
    'insert into company_memberships(user_id,company_id,granted_by) select id,$1,$2 from user_profiles',
    [company, buyer],
  );
  await q("insert into suppliers(id,legal_name) values($1,'Fornecedor')", [supplier]);
  await q("insert into salespeople(name,user_id) values('Vendedor',$1)", [seller]);
  const inspector = await connect(actor),
    sales = await connect(seller),
    purchases = await connect(buyer);
  const requests = [];
  for (const [name, quantity] of [
    ['A', 6],
    ['B', 10],
    ['C', 10],
  ]) {
    const submission = (
      await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
        company,
        name,
        JSON.stringify([{ description: 'Tinta 544 BK', quantity, unitPrice: 2.12 }]),
      ])
    ).rows[0].id;
    const target = (
      await q('select id from purchase_requests where seller_submission_id=$1', [submission])
    ).rows[0].id;
    requests.push(target);
    await purchases.query('select classify_seller_request($1,$2)', [target, supplier]);
  }
  const batch = (await q('select batch_id from purchase_requests where id=$1', [requests[0]]))
    .rows[0].batch_id;
  await purchases.query('select close_purchase_lot($1)', [batch]);
  const buy = (target, n, op = id(), client = purchases) =>
    client.query('select record_company_purchase($1,$2,2.123456,$3) id', [target, n, op]);
  await buy(requests[0], 6);
  await buy(requests[1], 4);
  const pending = () => inspector.query('select * from receiving_pending_requests($1)', [company]);
  assert.deepEqual(
    (await pending()).rows.map((r) => Number(r.pending_quantity)),
    [6, 4],
  );
  const note = id(),
    line = id();
  await q(
    `insert into invoices(id,company_id,access_key,invoice_number,series,supplier_id,issuer_cnpj,recipient_cnpj,issued_at,xml_storage_path,xml_import_method,validation_status)
values($1,$2,repeat('1',44),'42','1',$3,'98765432000199','12345678000195',now(),'fixture','manual','validated')`,
    [note, company, supplier],
  );
  await q(
    "insert into invoice_items(id,invoice_id,item_number,supplier_product_code,description,unit,invoiced_quantity,unit_price,total_amount) values($1,$2,1,'12761','Tinta X-Full C/ L504/544 Black 70ml','UN',10,2,20)",
    [line, note],
  );
  const review = async (db, key, rows, approved = null) =>
    (
      await db.query('select review_inspection($1,$2,$3) result', [
        key,
        JSON.stringify(rows),
        approved,
      ])
    ).rows[0].result;
  const save = (links, received, complete = false, db = inspector) =>
    complete
      ? review(db, note, [{ id: line, localRequests: links, received }])
      : db.query('select save_inspection($1,$2,null,$3) id', [
          note,
          JSON.stringify([{ id: line, localRequests: links, received }]),
          complete,
        ]);
  await assert.rejects(save(requests, 8), /incompatível/);
  await assert.rejects(save([], 8, false, purchases), { code: '42501' });
  await assert.rejects(inspector.query('select * from receiving_pending_requests($1)', [id()]), {
    code: '42501',
  });
  const links = requests.slice(0, 2);
  await q("update invoice_items set description='Cilindro 544 BK' where id=$1", [line]);
  await assert.rejects(save(links, 8, true), /incompatível/);
  assert.equal((await q('select * from receiving_inspections')).rowCount, 0);
  await q(
    "update invoice_items set description='Tinta X-Full C/ L504/544 Black 70ml' where id=$1",
    [line],
  );
  for (const [description, requested] of [
    ['Tinta 544 Verde', 'Tinta 544 Laranja'],
    ['Tinta 544 Light Magenta', 'Tinta 544 Magenta'],
    ['Tinta 544 Branco', 'Tinta 544 Cinza'],
    ['Tinta 544 LC', 'Tinta 544 CY'],
    ['Cilindro 544 BK', 'Tinta 544 BK'],
    ['Tinta 544 BK 735.2ML', 'Tinta 544 BK 2 ML'],
    ['Tinta 544 BK 735.2ML', 'Tinta 544 BK 735 ML'],
    ['Tinta 544 XL BK', 'Tinta 544 BK'],
  ]) {
    assert.equal(
      (await q('select compatible_purchase($1,$2) ok', [description, requested])).rows[0].ok,
      false,
    );
  }
  assert.equal(
    (await q("select compatible_purchase('Tinta 544 Verde','Tinta 544 Green') ok")).rows[0].ok,
    true,
  );
  await q('update invoice_items set invoiced_quantity=3 where id=$1', [line]);
  const capped = await save(links, 4, true);
  assert.deepEqual(
    capped.plan.rows.map((r) => Number(r.allocated_quantity)),
    [3],
  );
  await q('update invoice_items set invoiced_quantity=10 where id=$1', [line]);
  await save(links, '');
  assert.deepEqual(
    (await inspector.query('select local_links from receiving_inspections')).rows[0].local_links[
      line
    ],
    links,
  );
  assert.equal((await inspector.query('select * from inspection_items')).rowCount, 0);
  for (const received of ['1.5', '-1', 'NaN', '3e0'])
    await assert.rejects(save(links, received), /Quantidade/);
  await save(links, 8);
  await assert.rejects(
    inspector.query("select save_inspection($1,'[]',null,true)", [note]),
    /confirmação/,
  );
  await assert.rejects(inspector.query('select finalize_inspection($1)', [id()]), {
    code: '42501',
  });
  const input = [{ id: line, localRequests: links, received: 8 }];
  const preview = await save(links, 8, true);
  assert.equal(preview.saved, false);
  assert.equal((await q('select * from allocations')).rowCount, 0);
  assert.equal(
    (await review(inspector, note, input, { ...preview.plan, balances: [] })).refresh,
    true,
  );
  const changed = await review(inspector, note, input, { ...preview.plan, rows: [] });
  assert.equal(changed.saved, false);
  assert.deepEqual(changed.plan, preview.plan);
  const other = id();
  await q('insert into auth.users(id) values($1)', [other]);
  await q("insert into user_profiles(id,full_name,role) values($1,'Outro','conferente')", [other]);
  await q('insert into company_memberships(user_id,company_id,granted_by) values($1,$2,$3)', [
    other,
    company,
    buyer,
  ]);
  await assert.rejects(review(await connect(other), note, input, preview.plan), { code: '42501' });
  await Promise.all([
    review(inspector, note, input, preview.plan),
    review(await connect(actor), note, input, preview.plan),
  ]);
  await assert.rejects(save(links, 7), /finalizada/);
  assert.equal(
    (await q('select confirmed_by from receiving_inspections')).rows[0].confirmed_by,
    actor,
  );
  console.log('F09-10 F09-12 F09-13 F09-14 F09-16 concorrência, confirmação e proteção de RPC');
  const occurrences = (client, companyId) =>
    client.query('select * from purchase_occurrences($1)', [companyId]);
  await assert.rejects(occurrences(inspector, company), { code: '42501' });
  await assert.rejects(occurrences(purchases, id()), { code: '42501' });
  const alert = (await occurrences(purchases, company)).rows[0];
  assert.equal(alert.invoice_number, '42');
  assert.equal(alert.product_code, '12761');
  assert.equal(Number(alert.quantity), 2);
  assert.equal(alert.destinations.length, 2);
  assert.ok(alert.destinations.every((d) => d.customer && d.batch && /^SOL-/.test(d.code)));
  console.log('END-02 ocorrência por empresa, destinos comprovados e perfil');
  const dist = (await inspector.query('select * from distribution_items order by customer_name'))
    .rows;
  assert.deepEqual(
    dist.map((r) => [r.customer_name, Number(r.allocated_quantity)]),
    [
      ['A', 6],
      ['B', 2],
    ],
  );
  assert.deepEqual(
    (await pending()).rows.map((r) => Number(r.pending_quantity)),
    [2],
  );
  assert.equal((await sales.query('select * from distribution_items')).rowCount, 0);
  assert.equal((await q('select * from products')).rowCount, 0);
  console.log(
    'INT-04 Vendas → compra parcial → rascunho → finalização concorrente 6 + 2, saldo 2, RLS',
  );
  const budget = id();
  await q(
    "insert into supplier_budgets(id,company_id,supplier_id,batch_id,storage_path,original_filename,uploaded_by) values($1,$2,$3,$4,$5,'teste.pdf',$6)",
    [budget, company, supplier, batch, company + '/' + id() + '.pdf', buyer],
  );
  const parts = [
    { requestId: requests[0], quantity: 6 },
    { requestId: requests[1], quantity: 4 },
  ];
  const quote = (changes = {}, client = purchases) =>
    client.query('select confirm_supplier_budget_link($1,$2,$3) id', [
      budget,
      requests[0],
      JSON.stringify({
        sourceKey: '1:1:test',
        description: 'Tinta 544 Black',
        quantity: 10,
        unitPrice: 1.234567,
        splits: parts,
        ...changes,
      }),
    ]);
  await assert.rejects(quote({ description: 'Tinta 544 MG' }), /incompatível/);
  await assert.rejects(quote({ description: 'Cilindro 544 BK' }), /incompatível/);
  await assert.rejects(quote({ original: { unit: 'CX' } }), /incompatível/);
  await assert.rejects(quote({ quantity: 9 }), /rateio/i);
  await assert.rejects(quote({ splits: [parts[0], { requestId: id(), quantity: 4 }] }), /lote/);
  await assert.rejects(quote({}, inspector), { code: '42501' });
  await assert.rejects(quote({ description: 'Tinta 664 BK', supplierCode: '544' }), /incompatível/);
  const first = await quote();
  assert.equal((await quote()).rows[0].id, first.rows[0].id);
  assert.deepEqual((await q('select splits from supplier_budget_items')).rows, [{ splits: parts }]);
  await assert.rejects(quote({ sourceKey: 'other' }), /saldo/);
  assert.equal((await q('select * from purchase_entries')).rowCount, 2);
  console.log('INT-05 INT-06 INT-07 rateio isolado, incompatibilidade, repetição e saldo');
  const vendor = id();
  await q("insert into suppliers(id,legal_name) values($1,'Alternativo')", [vendor]);
  const mark = (target, reason, client = purchases) =>
    client.query('select purchase_followup($1,$2)', [target, reason]);
  await assert.rejects(mark(requests[2], '   '), /motivo/);
  await assert.rejects(mark(requests[2], 'sem estoque', inspector), { code: '42501' });
  await mark(requests[2], 'sem estoque');
  const details = async () =>
    (await purchases.query('select seller_request_details($1) r', [company])).rows.map((x) => x.r);
  assert.equal((await details()).find((x) => x.id === requests[2]).unavailable, 'sem estoque');
  assert.equal((await q('select * from purchase_entries')).rowCount, 2);
  await buy(requests[2], 6);
  console.log('INT-08 indisponibilidade sem compra fictícia, nova parcela e perfil');
  const reserve = (client = purchases) =>
    client.query('select purchase_followup($1,null,$2,3,3.45) id', [requests[2], vendor]);
  const parallel = await Promise.allSettled([reserve(), reserve(await connect(buyer))]);
  assert.equal(parallel.filter((r) => r.status === 'fulfilled').length, 1);
  const reservation = parallel.find((r) => r.status === 'fulfilled').value.rows[0].id;
  const source = () => details().then((rows) => rows.find((r) => r.id === requests[2]));
  const dest = (await source()).reservations[0];
  assert.equal(dest.quantity, 3);
  assert.equal(dest.batch_status, 'open');
  assert.equal((await source()).purchased_quantity, 6);
  await assert.rejects(buy(requests[2], 2), /saldo/);
  const op = id();
  const consume = () =>
    purchases.query('select record_reserved_purchase($1,3,3.45,$2,$3) id', [
      requests[2],
      op,
      reservation,
    ]);
  await assert.rejects(consume(), /fechar/);
  await purchases.query('select close_purchase_lot($1)', [dest.batch_id]);
  assert.equal((await consume()).rows[0].id, (await consume()).rows[0].id);
  assert.equal((await source()).purchased_quantity, 9);
  assert.equal((await source()).reservations[0].purchased_quantity, 3);
  const history = (
    await purchases.query('select list_company_purchases($1) row', [company])
  ).rows.map((x) => x.row);
  assert.equal(history.find((x) => x.supplier === 'Alternativo').batch_id, dest.batch_id);
  assert.deepEqual(
    (await pending()).rows
      .filter((r) => r.request_id === requests[2])
      .map((r) => Number(r.pending_quantity))
      .sort(),
    [3, 6],
  );
  assert.equal((await source()).quantity, 10);
  console.log(
    'INT-09 origem 10, compra 6, reserva 3, compra em lote fechado, saldo 1 e recebimento 0',
  );
  await assert.rejects(buy(requests[2], 2), /saldo/);
  await assert.rejects(buy(requests[2], 0.5), /inteira/);
  const last = id();
  const responses = await Promise.all([
    buy(requests[2], 1, last),
    buy(requests[2], 1, last, await connect(buyer)),
  ]);
  assert.equal(responses[0].rows[0].id, responses[1].rows[0].id);
  assert.equal((await source()).purchased_quantity, 10);
  assert.equal(
    (await q('select allocated_quantity::int n from purchase_requests where id=$1', [requests[2]]))
      .rows[0].n,
    0,
  );
  console.log('INT-11 reenvio concorrente retorna a mesma parcela e não registra recebimento');
  // The quantities mirror the observed lot. No fiscal XML or real identifiers.
  const alternate = id(),
    fixture = id();
  await q("insert into suppliers(id,legal_name) values($1,'Fornecedor da simulação')", [alternate]);
  const models = [
    'T974120 BK',
    'T974220 CY',
    'T974320 MG',
    'T974420 YL',
    '544 BK',
    '544 CY',
    '544 MG',
    '544 YL',
  ];
  const orders = [
    ['B', 4, 4, 0],
    ['B', 8, 10, 0],
    ['B', 9, 6, 0],
    ['C', 1, 1, 1],
    ['C', 4, 110, 110],
    ['C', 3, 2, 2],
    ['C', 2, 2, 2],
    ['C', 0, 2, 2],
    ['A', 2, 1, 1],
    ['A', 3, 1, 1],
    ['A', 4, 50, 0],
    ['A', 1, 2, 2],
    ['A', 0, 1, 1],
  ];
  let lot;
  for (const order of orders) {
    const [customer, index, quantity] = order;
    const submission = (
      await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
        company,
        'Cliente ' + customer,
        JSON.stringify([
          { description: 'Tinta ' + (models[index] ?? '664 CY'), quantity, unitPrice: 1 },
        ]),
      ])
    ).rows[0].id;
    const target = (
      await q('select id from purchase_requests where seller_submission_id=$1', [submission])
    ).rows[0].id;
    order.push(target);
    lot = (await purchases.query('select classify_seller_request($1,$2) id', [target, alternate]))
      .rows[0].id;
  }
  await purchases.query('select close_purchase_lot($1)', [lot]);
  for (const [, , , n, key] of orders) if (n) await buy(key, n);
  await q(
    `insert into invoices(id,company_id,access_key,invoice_number,series,supplier_id,issuer_cnpj,recipient_cnpj,issued_at,xml_storage_path,xml_import_method,validation_status)
values($1,$2,repeat('2',44),'361338','1',$3,'98765432000199','12345678000195',now(),'fixture-b','manual','validated')`,
    [fixture, company, alternate],
  );
  const { associate } = await import('../src/features/receiving/domain/inspectionPlan.js');
  const items = [];
  const eligible = (await pending()).rows.filter((r) => r.supplier_id === alternate);
  assert.equal(eligible.length, 9);
  for (const [i, qty] of [3, 3, 3, 3, 110, 10, 110, 110].entries()) {
    const row = (
      await q(
        "insert into invoice_items(invoice_id,item_number,supplier_product_code,description,unit,invoiced_quantity,unit_price,total_amount) values($1,$2,'TEST',$3,'UN',$4,1,$4) returning *",
        [
          fixture,
          i + 1,
          i === 4 ? 'Tinta X-Full C/ L504/544 BLACK 70ML' : 'Tinta ' + models[i],
          qty,
        ],
      )
    ).rows[0];
    items.push({
      id: row.id,
      received: qty,
      localRequests: associate({ ...row, company_id: company }, eligible, alternate).localRequests,
    });
  }
  const preview2 = await review(inspector, fixture, items);
  assert.equal((await review(inspector, fixture, items, preview2.plan)).saved, true);
  assert.equal(
    items.reduce((sum, item) => sum + item.received, 0) -
      preview2.plan.rows.reduce((sum, row) => sum + Number(row.allocated_quantity), 0),
    230,
  );
  console.log('F09-17 F09-21 distribuição e histórico');
  assert.deepEqual(
    (
      await inspector.query(
        'select customer_name,sum(allocated_quantity)::int n from distribution_items where invoice_id=$1 group by 1 order by 1',
        [fixture],
      )
    ).rows,
    [
      { customer_name: 'Cliente A', n: 5 },
      { customer_name: 'Cliente C', n: 117 },
    ],
  );
  assert.equal((await pending()).rows.filter((r) => r.supplier_id === alternate).length, 0);
  assert.equal(
    (await q('select sum(pending_quantity)::int n from purchase_requests where batch_id=$1', [lot]))
      .rows[0].n,
    70,
  );
  console.log(
    'INT-02 INT-04 SQL cenário 361338 sintético. A 5, B 0, C 117. Saldo a comprar 70. A receber 0.',
  );
  // Existing request with 10 ordered, 4 bought and 2 allocated, in the oldest lot.
  const target = requests[1];
  const state = async () => (await details()).find((row) => row.id === target);
  const baseline = await state();
  const { availableBalance } = await import('../src/features/purchases/domain/quoteMessage.js');
  const newReservation = async (n) => {
    const key = (
      await purchases.query('select purchase_followup($1,null,$2,$3,1.27) id', [target, vendor, n])
    ).rows[0].id;
    return (await state()).reservations.find((v) => v.id === key);
  };
  const cancel = (v, n, client = purchases, reason = 'Prazo alterado', companyId = company) =>
    client.query('select cancel_purchase_reservation($1,$2,$3,$4)::int released', [
      companyId,
      v.id,
      n,
      reason,
    ]);
  const close = (v) => purchases.query('select close_purchase_lot($1)', [v.batch_id]);
  const pay = (v, n, key = id()) =>
    purchases.query('select record_reserved_purchase($1,$2,1.27,$3,$4) id', [target, n, key, v.id]);
  const master = id();
  await q('insert into auth.users(id) values($1)', [master]);
  await q("insert into user_profiles(id,full_name,role) values($1,'Master','administrador')", [
    master,
  ]);
  await q('insert into company_memberships(user_id,company_id,granted_by) values($1,$2,$3)', [
    master,
    company,
    buyer,
  ]);
  const admin = await connect(master);
  const originalHistory = async () =>
    (
      await q(
        'select to_jsonb(d) history from distribution_items d order by d.item_id,d.purchase_request_id',
      )
    ).rows;
  const fiscalHistory = async () =>
    (
      await q(
        `select to_jsonb(n) as note,to_jsonb(h) as inspection,
    (select jsonb_agg(to_jsonb(i) order by i.id) from invoice_items i where i.invoice_id=n.id) as lines,
    (select jsonb_agg(to_jsonb(i) order by i.id) from inspection_items i where i.invoice_id=n.id) as counts,
    (select jsonb_agg(to_jsonb(o) order by o.id) from occurrences o where o.invoice_id=n.id) as alerts
    from invoices n join receiving_inspections h on h.invoice_id=n.id where n.id=$1`,
        [fixture],
      )
    ).rows[0];
  const snapshot = await fiscalHistory();
  assert.equal(snapshot.lines.length, 8);
  assert.equal(snapshot.inspection.status, 'completed');
  await assert.rejects(review(inspector, fixture, items), /finalizada/);
  const unknowns = (await occurrences(purchases, company)).rows.filter(
    (o) => o.invoice_number === '361338' && o.description === 'Produto sem vínculo interno',
  );
  assert.equal(unknowns.length, 3);
  assert.ok(unknowns.every((o) => o.product_name && o.product_code && o.destinations.length === 0));
  const before = await originalHistory();
  const open = await newReservation(6);
  assert.equal(availableBalance(await state()), 0);
  await assert.rejects(cancel(open, 6, inspector), { code: '42501' });
  await assert.rejects(cancel(open, 6, sales), { code: '42501' });
  await assert.rejects(cancel(open, 6, purchases, 'ok', id()), { code: '42501' });
  await assert.rejects(cancel(open, 6, purchases, '  \t '), /motivo/);
  await assert.rejects(cancel(open, 5), /Saldo/);
  await assert.rejects(purchases.query('select * from reservation_cancellations'), {
    code: '42501',
  });
  const otherBuyer = await connect(buyer);
  const both = await Promise.allSettled([cancel(open, 6), cancel(open, 6, otherBuyer)]);
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(availableBalance(await state()), 6);
  await close(open);
  await assert.rejects(pay(open, 1), /saldo reservado/);
  const partial = await newReservation(5);
  await close(partial);
  const closedSnapshot = async () =>
    (
      await q('select * from purchase_batches where id=any($1::uuid[]) order by id', [
        [batch, partial.batch_id],
      ])
    ).rows;
  const closedBefore = await closedSnapshot();
  const operation = id();
  const paid = (await pay(partial, 2, operation)).rows[0].id;
  await assert.rejects(cancel(partial, 5), /Saldo/);
  assert.equal((await cancel(partial, 3, admin)).rows[0].released, 3);
  assert.equal((await pay(partial, 2, operation)).rows[0].id, paid);
  await assert.rejects(pay(partial, 1), /saldo reservado/);
  await assert.rejects(cancel(partial, 3), /Saldo/);
  await assert.rejects(cancel(dest, 3), /Saldo/);
  const afterCancel = await state();
  assert.equal(availableBalance(afterCancel), 4);
  assert.equal(afterCancel.purchased_quantity, 6);
  assert.equal(afterCancel.request_code, baseline.request_code);
  assert.equal(afterCancel.batch_sequence, baseline.batch_sequence);
  assert.deepEqual(await closedSnapshot(), closedBefore);
  assert.deepEqual(
    (await pending()).rows
      .filter((r) => r.request_id === target)
      .map((r) => Number(r.pending_quantity)),
    [2, 2],
  );
  assert.equal(
    (
      await q(
        "select * from audit_logs where entity_type='reservation_cancellations' and entity_id=$1 and user_id=$2 and reason='Prazo alterado'",
        [partial.id, master],
      )
    ).rowCount,
    1,
  );
  const race = await newReservation(4);
  await close(race);
  const results = await Promise.allSettled([pay(race, 4), cancel(race, 4, otherBuyer)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const final = await state();
  assert.equal(availableBalance(final) + final.purchased_quantity, 10);
  assert.equal(final.purchased_quantity, results[0].status === 'fulfilled' ? 10 : 6);
  assert.deepEqual(await originalHistory(), before);
  assert.deepEqual(await fiscalHistory(), snapshot);
  console.log(
    'END-03 END-04 END-05 liberação integral e residual, concorrência, prioridade e histórico',
  );
  {
    const origin = id();
    await q("insert into suppliers(id,legal_name) values($1,'Origem')", [origin]);
    const submission = (
      await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
        company,
        'Teste lotes',
        JSON.stringify(
          ['TN217 BK', 'TN419 CY', 'TN419 BK'].map((description) => ({
            description,
            quantity: 10,
            unitPrice: 25.99,
          })),
        ),
      ])
    ).rows[0].id;
    const ids = (
      await q('select id from purchase_requests where seller_submission_id=$1 order by id', [
        submission,
      ])
    ).rows.map((r) => r.id);
    for (const request of ids)
      await purchases.query('select classify_seller_request($1,$2)', [request, origin]);
    const lot = (await q('select batch_id from purchase_requests where id=$1', [ids[0]])).rows[0]
      .batch_id;
    await purchases.query('select close_purchase_lot($1)', [lot]);
    const send = (lines, op = id(), client = purchases, bulk = lines.length > 1, org = company) =>
      client.query('select record_lot_purchases($1,$2,$3,$4,$5) id', [
        org,
        lot,
        op,
        JSON.stringify(lines),
        bulk,
      ]);
    const [a, b, c] = ids.map((request_id) => ({
      request_id,
      expected_balance: 10,
      supplier_id: vendor,
      quantity: 6,
      price: '27.50',
    }));
    const original = () =>
      q(
        'select batch_id,requested_quantity,quoted_unit_price,created_at from purchase_requests where id=$1',
        [ids[0]],
      ).then((r) => r.rows);
    const prior = await original();
    await assert.rejects(send([a, a]), /repetida/);
    await assert.rejects(send([a, b], id(), purchases, false), /incompatível/);
    await assert.rejects(send([a], id(), sales), /negado/);
    await assert.rejects(send([a], id(), inspector), /negado/);
    await assert.rejects(send([a], id(), purchases, false, id()), /negado/);
    await assert.rejects(purchases.query('select * from lot_purchase_operations'), /permission/);
    await assert.rejects(send([a, { ...b, price: '0' }]), /Linha 2/);
    assert.equal(
      (await q('select * from purchase_followups where request_id=$1', [ids[0]])).rowCount,
      0,
    );
    const key = id();
    for (const result of await Promise.all([send([a], key), send([a], key, otherBuyer)]))
      assert.equal(result.rows[0].id, key);
    await assert.rejects(send([b], key), /utilizada/);
    assert.deepEqual(await original(), prior);
    const paidRow = (
      await q(
        'select supplier_id,quantity*unit_price total,quantity from purchase_entries where purchase_request_id=$1',
        [ids[0]],
      )
    ).rows;
    assert.equal(paidRow.length, 1);
    assert.equal(Number(paidRow[0].total), 165);
    assert.equal(10 - paidRow[0].quantity, 4);
    assert.equal(paidRow[0].supplier_id, vendor);
    assert.equal(
      Number(
        (await pending()).rows.find((r) => r.request_id === ids[0] && r.supplier_id === vendor)
          .pending_quantity,
      ),
      6,
    );
    const group = [b, { ...c, quantity: 10, supplier_id: origin, price: '2.123456' }];
    const attempts = await Promise.allSettled([
      send(group),
      send(group.toReversed(), id(), otherBuyer),
    ]);
    assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1);
    await purchases.query("select purchase_followup($1,'indisponível')", [ids[1]]);
    const rest = { ...b, quantity: 4, expected_balance: 4, reviewed: true };
    await assert.rejects(send([rest], id(), purchases, true), /indisponibilidade/);
    await send([rest], id(), admin);
    console.log(
      'LOT-06 LOT-07 LOT-09 LOT-10 LOT-11 LOT-13 troca, atomicidade, recebíveis, concorrência e escopo',
    );
  }
  for (const [source, target, ok] of [
    ['TONER TN-217 BK', 'TN217 BK', true],
    ['TN217 BK', 'TONER TN 217 BK', true],
    ...[
      'CILINDRO PARA TONER TN-217 BK',
      'CHIP TN-217 BK',
      'TN-217 BK 2K',
      'TONER TN-217 BK 2000 PÁGINAS',
      'TN217 BK 10G',
      'TN217 BK / TN218 BK',
    ].map((name) => [name, 'TN217 BK', false]),
    ['TN217 BK', 'TN-217 CY', false],
    ['TONER TN217', 'CILINDRO TN217', false],
    ['TN-217 BK', 'TN218 BK', false],
    ['TN-217 BK', 'TN217 BK 10G', false],
    ['PTC-TONER COMPATIVEL HP Q2612-A DER 4', 'toner 2612', true],
  ]) {
    assert.equal(
      (await q('select compatible_purchase($1,$2) ok', [source, target])).rows[0].ok,
      ok,
      source + ' → ' + target,
    );
  }
  console.log('LOT-15 equivalência TN e conflitos SQL');
  const { checkReceiving } = await import('./check-receiving-links.mjs');
  await checkReceiving({ q, connect, company, inspector, sales, purchases, buy, review, buyer });
  const { checkBudgetLots } = await import('./check-budget-lots.mjs');
  await checkBudgetLots({ q, connect, buyer, company, sales, purchases, inspector });
  const { checkIdentification } = await import('./check-identification.mjs');
  await checkIdentification({
    q,
    connect,
    company,
    actor,
    inspector,
    sales,
    purchases,
    buy,
    review,
  });
}, initialize);
