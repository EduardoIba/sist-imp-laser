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
});
