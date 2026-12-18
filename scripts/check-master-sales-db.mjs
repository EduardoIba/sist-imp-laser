import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { withPurchaseDatabase } from './purchase-test-db.mjs';
await withPurchaseDatabase(async ({ q, connect, migration }) => {
  function fn(prefix, name) {
    const sql = migration(prefix);
    const start = sql.indexOf('function public.' + name + '(');
    assert.ok(start >= 0);
    return 'create or replace ' + sql.slice(start, sql.indexOf('end $$;', start) + 7);
  }
  await q(
    `
alter table user_profiles drop constraint user_profiles_role_check;
alter table purchase_requests alter column batch_id drop not null, add column created_by uuid,add column buyer_data jsonb default '{}';
alter table purchase_batches alter column confirmed_by drop not null,add column created_by uuid;
alter table purchase_batches drop constraint purchase_batches_status_check;
create table audit_logs(user_id uuid,entity_type text,entity_id uuid,action text,previous_data jsonb,new_data jsonb,reason text);
` +
      fn('20261119184925', 'record_audit') +
      `
create trigger audit_change after insert or update or delete on purchase_requests for each row execute function record_audit();
` +
      fn('20261126130000', 'create_or_update_seller_request') +
      fn('20261126130000', 'seller_request_list') +
      fn('20261211120000', 'cancel_seller_request') +
      migration('20261210123000') +
      fn('20261210124000', 'seller_request_details') +
      fn('20261210124000', 'guard_closed_lot_request') +
      `
create trigger guard_closed_lot_request before update or delete on purchase_requests for each row execute function guard_closed_lot_request();
`,
  );
  await q(migration('20261217150000'));
  const a = id(),
    b = id(),
    inactive = id();
  await q('insert into companies values($1,true),($2,true),($3,false)', [a, b, inactive]);
  async function profile(role) {
    const uid = id();
    await q('insert into auth.users(id) values($1)', [uid]);
    await q('insert into user_profiles(id,full_name,role) values($1,$2,$2)', [uid, role]);
    if (role !== 'administrador')
      await q('insert into company_memberships values($1,$2)', [uid, a]);
    if (role === 'vendedor')
      await q('insert into salespeople(name,user_id) values($1,$2)', [uid, uid]);
    return { client: await connect(uid), uid };
  }
  const master = await profile('administrador'),
    seller = await profile('vendedor');
  const line = (description, extra = {}) => ({
    description,
    quantity: 2,
    unitPrice: 2.78,
    ...extra,
  });
  const save = async (actor, company, group, items, removed = []) =>
    (
      await actor.client.query("select save_seller_submission($1,$2,'Cliente',$3,$4) as id", [
        company,
        group,
        JSON.stringify(items),
        removed,
      ])
    ).rows[0].id;
  const list = async (actor, company) =>
    (
      await actor.client.query('select h as item from seller_request_details($1) h', [company])
    ).rows.map((row) => row.item);
  for (const role of ['comprador', 'conferente']) {
    const blocked = await profile(role);
    await assert.rejects(save(blocked, a, null, [line('x')]), { code: '42501' });
    await assert.rejects(blocked.client.query('select * from list_seller_suppliers($1)', [a]), {
      code: '42501',
    });
  }
  await assert.rejects(save(seller, b, null, [line('x')]), { code: '42501' });
  await assert.rejects(save(master, inactive, null, [line('x')]), { code: '42501' });
  const own = await save(master, a, null, [line('A'), line('B')]);
  const ownRows = await list(master, a);
  assert.equal(ownRows.length, 2);
  assert.ok(ownRows.every((r) => r.submission_id === own && r.author_name === 'administrador'));
  assert.deepEqual(await list(master, b), []);
  assert.deepEqual(await list(seller, a), []);
  assert.equal(
    (await q('select count(*)::int n from purchase_requests where created_by=$1', [master.uid]))
      .rows[0].n,
    2,
  );
  console.log('VEN-02 VEN-03 permissões e autoria OK');

  await q(migration('20261217151000'));
  const cancel = (actor, company, key) =>
    actor.client.query('select cancel_seller_request($1,$2)', [key, company]);
  const cancelAll = (actor, company, group) =>
    actor.client.query('select cancel_seller_submission($1,$2)', [company, group]);
  const group = await save(seller, a, null, [line('original'), line('outro')]);
  const [first, second] = await list(seller, a);
  const before = (
    await q('select created_by,salesperson_id from purchase_requests where id=$1', [first.id])
  ).rows[0];
  await assert.rejects(cancel(master, b, first.id), { code: '42501' });
  await assert.rejects(master.client.query('select cancel_seller_request($1)', [first.id]), {
    code: '42501',
  });
  await assert.rejects(cancelAll(master, b, group), { code: '42501' });
  await assert.rejects(cancelAll(seller, a, group), { code: '42501' });
  await assert.rejects(save(master, b, group, [line('cross')]), { code: '42501' });
  await assert.rejects(save(seller, a, own, [line('invasão')]), { code: '42501' });
  assert.ok((await list(seller, a)).every((r) => r.status === 'open'));
  console.log('VEN-02 R1 sem cancelamento cruzado ou por assinatura antiga');
  await save(master, a, group, [line('editado', { id: first.id })]);
  await cancel(master, a, second.id);
  assert.deepEqual(
    (await q('select created_by,salesperson_id from purchase_requests where id=$1', [first.id]))
      .rows[0],
    before,
  );
  const edited = await list(seller, a);
  assert.equal(edited.find((r) => r.id === first.id).description, 'editado');
  assert.equal(edited.find((r) => r.id === second.id).status, 'cancelled');
  assert.equal(
    (
      await q(
        "select * from audit_logs where user_id=$1 and entity_id in ($2,$3) and action='UPDATE' and new_data->>'created_by'=$4",
        [master.uid, first.id, second.id, seller.uid],
      )
    ).rowCount,
    2,
  );
  const legacy = (
    await seller.client.query('select create_or_update_seller_request($1,$2) as id', [
      a,
      { customerName: 'Legado', description: 'Inicial', quantity: 1 },
    ])
  ).rows[0].id;
  const previous = (
    await q('select salesperson_id,created_by from purchase_requests where id=$1', [legacy])
  ).rows[0];
  const legacyEdit = (key) =>
    master.client.query('select create_or_update_seller_request($1,$2)', [
      a,
      { id: key, customerName: 'Cliente', description: 'Legado alterado', quantity: 3 },
    ]);
  await legacyEdit(legacy);
  assert.deepEqual(
    (await q('select salesperson_id,created_by from purchase_requests where id=$1', [legacy]))
      .rows[0],
    previous,
  );
  await assert.rejects(legacyEdit(first.id), { code: '42501' });
  await assert.rejects(cancel(seller, a, ownRows[0].id), { code: '42501' });
  console.log('VEN-04 autor e auditoria preservados');
  const vendor = id();
  await q("insert into suppliers(id,legal_name) values($1,'Loja')", [vendor]);
  const entry = (req, qty = 1) =>
    q(
      'insert into purchase_entries(purchase_request_id,supplier_id,quantity,unit_price,created_by) values($1,$2,$3,51,$4)',
      [req, vendor, qty, master.uid],
    );
  await entry(ownRows[1].id);
  await assert.rejects(cancelAll(master, a, own), /bloqueado/);
  assert.ok(
    (await list(master, a))
      .filter((r) => r.submission_id === own)
      .every((r) => r.status === 'open'),
  );
  await assert.rejects(cancel(master, a, ownRows[1].id), /bloqueado/);
  await assert.rejects(
    save(master, a, own, [line('alterado', { id: ownRows[1].id })]),
    /bloqueado/,
  );
  await cancel(master, a, ownRows[0].id);
  assert.equal((await list(master, a)).find((r) => r.id === ownRows[0].id).status, 'cancelled');
  console.log('VEN-05 VEN-06 cancelamento integral bloqueado sem efeito parcial');
  const race = await save(seller, a, null, [line('corrida'), line('corrida 2')]);
  await master.client.query('begin');
  try {
    await cancelAll(master, a, race);
    const pending = assert.rejects(save(seller, a, race, [line('reabertura')]), { code: '42501' });
    let waiting = false;
    for (let i = 0; i < 50 && !waiting; i++) {
      waiting = (
        await q('select pg_blocking_pids($1) as pids', [seller.client.processID])
      ).rows[0].pids.includes(master.client.processID);
      if (!waiting) await q('select pg_sleep(0.02)');
    }
    assert.ok(waiting);
    await master.client.query('commit');
    await pending;
  } finally {
    await master.client.query('rollback');
  }
  const cancelled = (await list(seller, a)).filter((r) => r.submission_id === race);
  assert.equal(cancelled.length, 2);
  assert.ok(cancelled.every((r) => r.status === 'cancelled'));
  console.log('VEN-06 R2 inclusão em espera recusada após cancelamento');

  await q(migration('20261217090000'));
  const stock = await save(seller, a, null, [line('Um'), line('Dois')]);
  const stockIds = (await list(seller, a))
    .filter((r) => r.submission_id === stock)
    .map((r) => r.id);
  await entry(stockIds[0]);
  await entry(stockIds[0]);
  await entry(stockIds[1]);
  await entry(legacy);
  const snapshot = async () =>
    (
      await q(
        'select (select jsonb_agg(r order by id) from purchase_requests r) requests,(select jsonb_agg(e order by id) from purchase_entries e) entries',
      )
    ).rows;
  const beforeCodes = await snapshot();
  await q(migration('20261217152000'));
  assert.deepEqual(await snapshot(), beforeCodes);
  await assert.rejects(master.client.query('select * from request_codes'), { code: '42501' });
  console.log('SOL-03 sem alteração comercial nem leitura direta');
  const history = async (company) =>
    (
      await master.client.query('select h as item from list_company_purchases($1) h', [company])
    ).rows.map((r) => r.item);
  const old = await history(a);
  assert.equal(old.length, 5);
  assert.equal(new Set(old.map((r) => r.request_code)).size, 3);
  assert.ok(old.every((r) => /^SOL-[0-9]{6,}$/.test(r.request_code)));
  const stockRows = old.filter((r) => stockIds.includes(r.request));
  assert.equal(stockRows.length, 3);
  assert.equal(new Set(stockRows.map((r) => r.request_code)).size, 1);
  assert.deepEqual(await history(b), []);
  console.log('SOL-01 dados sintéticos locais: cinco parcelas, três origens, UUID preservado');
  const duplicate = (
    await seller.client.query('select create_or_update_seller_request($1,$2) as id', [
      a,
      {
        customerId: (await q('select customer_id from purchase_requests where id=$1', [legacy]))
          .rows[0].customer_id,
        description: 'Legado alterado',
        quantity: 3,
      },
    ])
  ).rows[0].id;
  await entry(duplicate);
  const codes = async () => new Map((await history(a)).map((r) => [r.request, r.request_code]));
  assert.notEqual((await codes()).get(duplicate), (await codes()).get(legacy));
  assert.match((await codes()).get(duplicate), /^SOL-[0-9]{6,}$/);
  console.log('SOL-04 legados independentes');
  await q('alter table request_codes alter column number restart with 1000000');
  const groups = await Promise.all([
    save(master, a, null, [line('X')]),
    save(seller, a, null, [line('Y')]),
  ]);
  const concurrent = (await list(master, a)).filter((r) => groups.includes(r.submission_id));
  assert.equal(concurrent.length, 2);
  for (const r of concurrent) await entry(r.id);
  const after = await codes();
  const generated = concurrent.map((r) => after.get(r.id));
  assert.ok(generated.every((v) => /^SOL-[0-9]{7}$/.test(v)));
  assert.equal(new Set(generated).size, 2);
  for (const r of old) assert.equal(after.get(r.request), r.request_code);
  console.log('SOL-02 concorrência e estabilidade acima de seis dígitos');
});
