import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import {
  localCandidates,
  previewDistribution,
} from '../src/features/receiving/domain/receivingWorkflow.js';

// Synthetic invoices, no XML, no provider. Each run uses a separate supplier.
const products = [
  ['CB541/CE321/211 C', 'CB541/Ciano', 1],
  ['CB542/CE322/212 Y', 'CB542/ Yellow', 1],
  ['CB543/CE323/213 M', 'CB543/ Magenta', 1],
  ['CB540/CE320/210 BK', 'CB540/ Black', 1],
  ['CE285-A', '285A', 23],
  ['LAMINA TONER DB HP 1010 (2612)', 'Lâmina DB 1010', 5],
  ['LAMINA TONER DB SAMSUNG D203/204/205/305', 'Lâmina DB  D203', 5],
].map(([fiscal, name, quantity], i) => ({
  fiscal: (i < 5 ? 'PTC-TONER COMPATIVEL HP ' : '') + fiscal + ' DER 4',
  description: (i < 5 ? 'Toner ' : '') + name,
  quantity,
}));

export async function checkReceiving({
  q,
  connect,
  company,
  inspector,
  sales,
  purchases,
  buy,
  review,
  buyer,
}) {
  const otherCompany = id();
  await q(
    "insert into companies(id,legal_name,cnpj,created_by) values($1,'Outra empresa','11222333000181',$2)",
    [otherCompany, buyer],
  );
  const outsider = id();
  await q('insert into auth.users(id) values($1)', [outsider]);
  await q("insert into user_profiles(id,full_name,role) values($1,'Isolado','conferente')", [
    outsider,
  ]);
  await q('insert into company_memberships(user_id,company_id,granted_by) values($1,$2,$3)', [
    outsider,
    otherCompany,
    buyer,
  ]);
  const foreign = await connect(outsider);
  const conflicts = [
    ['LAMINA TONER DB HP 1010 (2612)', 'Lâmina WB 1010'],
    ['TONER CE285-A', 'Toner 285A pó de toner'],
    ['TONER CE285-A', 'Toner 285A película'],
  ];
  for (const [source, target] of [
    ...conflicts,
    ['Lâmina WB 1010', 'LAMINA DB 1010'],
    ['LAMINA TONER DB HP 1010', 'Lâmina DB WB 1010'],
    ['TONER CE285-A', 'Toner CE285X'],
    ['TONER CE285-X', 'Toner 285A'],
    ['TONER CE285-A BK', 'Toner CE285A CY'],
    ['TONER CE285-A 2K', 'Toner 285A 3K'],
    ['LAMINA TONER DB 1010', 'Toner 1010'],
    ['LAMINA TONER DB 1010', 'Lâmina DB 1020'],
    ['LAMINA TONER DB 1010', 'Cilindro 1010'],
    ['CHIP TONER CE285-A', 'Toner 285A'],
  ]) {
    assert.deepEqual(
      localCandidates(
        { description: source, unit: 'UN' },
        [{ supplier_id: 's', product_name: target, pending_quantity: 1 }],
        's',
      ),
      [],
      source + ' vs ' + target,
    );
    assert.equal(
      (await q('select compatible_receiving_link($1,$2,null) ok', [source, target])).rows[0].ok,
      false,
      source + ' vs ' + target,
    );
  }
  await assert.rejects(inspector.query("select compatible_receiving_link('a','b',null)"), {
    code: '42501',
  });
  console.log('REC-07 rejeita conflitos técnicos e acesso direto à função interna');
  for (const physical of [46, 45, 36]) {
    const vendor = id();
    await q('insert into suppliers(id,legal_name) values($1,$2)', [vendor, 'Fixture ' + physical]);
    const orders = [];
    let lot;
    for (const client of ['A', 'B']) {
      const lines = products.map(({ description, quantity }, i) => ({
        description: client === 'A' ? description : i === 4 ? 'Toner CE285A -' : description + ' -',
        quantity,
        unitPrice: 2,
      }));
      const submission = (
        await sales.query("select save_seller_submission($1,null,$2,$3,'{}') id", [
          company,
          'Teste ' + client,
          JSON.stringify(lines),
        ])
      ).rows[0].id;
      const { rows } = await q(
        'select id,requested_quantity n from purchase_requests where seller_submission_id=$1',
        [submission],
      );
      assert.equal(rows.length, 7);
      for (const row of rows) {
        lot = (await purchases.query('select classify_seller_request($1,$2) id', [row.id, vendor]))
          .rows[0].id;
        orders.push({ ...row, client });
      }
    }
    await purchases.query('select close_purchase_lot($1)', [lot]);
    for (const order of orders) {
      if (order.client === 'A' && Number(order.n) === 23) {
        await buy(order.id, 4);
        await buy(order.id, 19);
      } else await buy(order.id, Number(order.n));
    }
    // Match PostgREST's JSON timestamp precision and representation, including sub-millisecond priority.
    const pending = async () =>
      (
        await inspector.query(
          'select to_jsonb(r) as row from receiving_details($1) r where supplier_id=$2 order by created_at,request_id',
          [company, vendor],
        )
      ).rows.map((r) => r.row);
    const balances = await pending();
    assert.equal(balances.length, 14);
    assert.equal(
      balances.reduce((sum, r) => sum + Number(r.pending_quantity), 0),
      74,
    );
    const makeNote = async (number, items) => {
      const note = id();
      await q(
        `insert into invoices(id,company_id,access_key,invoice_number,series,supplier_id,issuer_cnpj,recipient_cnpj,issued_at,xml_storage_path,xml_import_method,validation_status)
values($1,$2,lpad($3,44,'9'),$3,'1',$4,'98765432000199','12345678000195',now(),$5,'manual','validated')`,
        [note, company, number, vendor, 'fixture-' + number],
      );
      const input = [];
      for (const [i, { fiscal, quantity }] of items.entries()) {
        const row = (
          await q(
            "insert into invoice_items(invoice_id,item_number,supplier_product_code,description,unit,invoiced_quantity,unit_price,total_amount) values($1,$2,$3,$4,'UN',$5,1,$5) returning *",
            [note, i + 1, 'TEST' + i, fiscal, quantity * 2],
          )
        ).rows[0];
        const candidates = localCandidates(
          { ...row, company_id: company },
          await pending(),
          vendor,
        );
        input.push({
          ...row,
          received: String(items.length === 7 && i === 4 ? physical : quantity * 2),
          localRequests: candidates.map((r) => r.request_id),
        });
      }
      return { note, input };
    };
    const { note, input } = await makeNote('82' + physical, products);
    assert.deepEqual(
      input.map((i) => i.localRequests.length),
      Array(7).fill(2),
    );
    const payload = input.map(({ id, received, localRequests }) => ({
      id,
      received,
      localRequests,
    }));
    const snapshot = async () =>
      (
        await q(
          `select
 (select count(*) from receiving_inspections where invoice_id=$1) inspections,
 (select count(*) from inspection_items) items,(select count(*) from audit_logs) events,
 (select count(*) from occurrences where invoice_id=$1) issues,
 (select count(*) from allocations) allocations,
 (select sum(allocated_quantity) from purchase_requests) distributed,
 (select status from invoices where id=$1) status`,
          [note],
        )
      ).rows[0];
    const before = await snapshot();
    await assert.rejects(review(foreign, note, payload), { code: '42501' });
    const preview = await review(inspector, note, payload);
    assert.equal(preview.saved, false);
    assert.deepEqual(await snapshot(), before);
    const compact = (rows) =>
      rows.map((r) => [r.item_id, r.purchase_request_id, Number(r.allocated_quantity)]).sort();
    assert.deepEqual(
      compact(preview.plan.rows),
      compact(previewDistribution(input, balances, [], vendor)),
    );
    const broken = structuredClone(payload);
    broken[6].localRequests = [payload[4].localRequests[0]];
    await assert.rejects(review(inspector, note, broken), /Item 7.*incompatível.*285A/i);
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(await pending(), balances);
    if (physical === 36) {
      const split = await makeNote(
        '8555',
        [1, 2].map(() => ({ ...products[4], quantity: 11.5 })),
      );
      const lines = split.input.map(({ id, localRequests }, i) => ({
        id,
        localRequests,
        received: i ? '16' : '20',
      }));
      await inspector.query('begin');
      const splitPlan = (await review(inspector, split.note, lines)).plan;
      assert.equal((await review(inspector, split.note, lines, splitPlan)).saved, true);
      const shares = async () =>
        (
          await inspector.query(
            "select * from receiving_movements($1) where invoice_id=$2 and kind='shortage' order by quantity",
            [company, split.note],
          )
        ).rows;
      const [first, last] = await shares();
      assert.deepEqual([Number(first.quantity), Number(last.quantity)], [3, 7]);
      await inspector.query("select record_late_receipt($1,$2,$3,3,3,'Entrega',null,$4)", [
        company,
        first.event_id,
        first.request_id,
        id(),
      ]);
      assert.deepEqual(await shares(), [last]);
      await inspector.query('rollback');
    }
    const saved = await review(inspector, note, payload, preview.plan);
    assert.equal(saved.saved, true);
    const after = await snapshot();
    assert.equal(after.status, 'received');
    assert.ok(Number(after.events) > Number(before.events));
    assert.equal((await review(inspector, note, payload, preview.plan)).saved, true);
    assert.deepEqual(await snapshot(), after);
    const { rows } = await inspector.query(
      'select customer_name,sum(allocated_quantity)::int n from distribution_items where invoice_id=$1 group by 1 order by 1',
      [note],
    );
    assert.deepEqual(
      rows.map((r) => [r.customer_name, r.n]),
      [
        ['Teste A', 37],
        ['Teste B', physical - 9],
      ],
    );
    const left = await pending();
    assert.equal(left.length, Number(physical < 46));
    assert.equal(
      (
        await q("select * from occurrences where invoice_id=$1 and occurrence_type='shortage'", [
          note,
        ])
      ).rowCount,
      Number(physical < 46),
    );
    const movements = async () =>
      (
        await inspector.query('select * from receiving_movements($1) where invoice_id=$2', [
          company,
          note,
        ])
      ).rows;
    if (physical === 36) {
      const initial = await movements();
      const missing = initial.find((m) => m.kind === 'shortage');
      assert.equal(Number(missing.quantity), 10);
      assert.equal(missing.customer_name, 'Teste B');
      const post = (
        db,
        n,
        expected = 10,
        key = id(),
        obs = 'Entrega',
        request = missing.request_id,
      ) =>
        db.query('select record_late_receipt($1,$2,$3,$4,$5,$6,$7,$8)', [
          company,
          missing.event_id,
          request,
          n,
          expected,
          obs,
          'Pedido 12',
          key,
        ]);
      for (const db of [foreign, sales, purchases]) {
        await assert.rejects(post(db, 1), { code: '42501' });
        await assert.rejects(db.query('select * from receiving_movements($1)', [company]), {
          code: '42501',
        });
      }
      await assert.rejects(inspector.query('select * from late_receipts'), { code: '42501' });
      for (const n of [0, -1, null, 0.00001, 0.0001, 1.5, 11, 'NaN'])
        await assert.rejects(post(inspector, n), /quantidade|saldo/i);
      for (const blank of ['   ', '\u00a0', '\u202f\u3000\t', null])
        await assert.rejects(post(inspector, 1, 10, id(), blank), /observação/);
      await assert.rejects(post(inspector, 1, 10, id(), 'Teste', id()), /Saldo/);
      await inspector.query('begin');
      await post(inspector, 10);
      assert.equal((await movements()).filter((m) => m.kind === 'shortage').length, 0);
      await inspector.query('rollback');
      assert.deepEqual(await movements(), initial);
      assert.deepEqual(await snapshot(), after);
      const key = id();
      const second = await connect((await inspector.query('select auth.uid() id')).rows[0].id);
      const results = await Promise.allSettled([
        post(inspector, 6, 10, key),
        post(second, 6, 10, key),
      ]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      await assert.rejects(post(inspector, 1, 4, key), /já registrada/);
      await assert.rejects(post(inspector, 1, 10), /Saldo/);
      assert.equal(Number((await pending())[0].pending_quantity), 4);
      assert.equal(Number((await movements()).find((m) => m.kind === 'shortage').quantity), 4);
      await post(inspector, 4, 4);
      await assert.rejects(post(inspector, 1, 1), /resolvida/);
      assert.deepEqual(await pending(), []);
      const all = await movements();
      assert.equal(
        all.reduce((s, m) => s + Number(m.quantity), 0),
        74,
      );
      assert.equal(
        all.filter((m) => m.kind === 'late' && m.order_reference === 'Pedido 12').length,
        2,
      );
      assert.equal((await snapshot()).allocations, after.allocations);
      assert.deepEqual(
        (await q('select confirmed_plan from receiving_inspections where invoice_id=$1', [note]))
          .rows[0].confirmed_plan,
        preview.plan,
      );
      console.log(
        'LATE-01 LATE-02 LATE-03 LATE-06 10 = 6+4, concorrência, RLS, auditoria, rollback',
      );
    }
    if (physical === 36) {
      const product = id();
      await q("insert into products(id,internal_code,name,unit) values($1,'KG1','Pó preto','KG')", [
        product,
      ]);
      const request = (
        await q(
          `insert into purchase_requests(product_id,company_id,customer_id,original_product_description,requested_quantity,customer_position,item_position,created_by,salesperson_id)
      select $1,company_id,customer_id,'Pó preto',2,1,1,created_by,salesperson_id from purchase_requests where id=$2 returning id`,
          [product, orders[0].id],
        )
      ).rows[0].id;
      const kgLot = (
        await purchases.query('select classify_seller_request($1,$2) id', [request, vendor])
      ).rows[0].id;
      await purchases.query('select close_purchase_lot($1)', [kgLot]);
      await buy(request, 2);
      const kg = await makeNote('8556', [{ fiscal: 'Pó preto', quantity: 1 }]);
      await q(
        "update invoice_items set unit='KG',product_id=$1,matching_status='matched' where id=$2",
        [product, kg.input[0].id],
      );
      const lines = [{ id: kg.input[0].id, productId: product, received: '1.5' }];
      const plan = (await review(inspector, kg.note, lines)).plan;
      assert.equal((await review(inspector, kg.note, lines, plan)).saved, true);
      const shortage = (
        await inspector.query(
          "select * from receiving_movements($1) where invoice_id=$2 and kind='shortage'",
          [company, kg.note],
        )
      ).rows[0];
      assert.equal(Number(shortage.quantity), 0.5);
      await inspector.query("select record_late_receipt($1,$2,$3,0.5,0.5,'Entrega KG',null,$4)", [
        company,
        shortage.event_id,
        request,
        id(),
      ]);
      assert.deepEqual(await pending(), []);
      console.log('LATE-02 UN inteiro, KG fracionado, observação Unicode');
    }
    if (physical === 45) {
      assert.equal(Number(left[0].pending_quantity), 1);
      assert.equal(left[0].customer_name, 'Teste B');
      const late = await makeNote('8299', [{ ...products[4], quantity: 1 }]);
      const lateInput = late.input.map(({ id, received, localRequests }) => ({
        id,
        received,
        localRequests,
      }));
      const plan = (await review(inspector, late.note, lateInput)).plan;
      assert.deepEqual(
        plan.rows.map((r) => Number(r.allocated_quantity)),
        [1],
      );
      assert.equal((await review(inspector, late.note, lateInput, plan)).saved, true);
      assert.deepEqual(await pending(), []);
      assert.ok(!(await movements()).some((m) => m.kind === 'shortage'));
      const extra = await makeNote('8300', [{ ...products[4], quantity: 1 }]);
      await assert.rejects(
        review(inspector, extra.note, [
          { id: extra.input[0].id, received: '1', localRequests: lateInput[0].localRequests },
        ]),
        /Item 1.*saldo/i,
      );
      assert.equal(
        (await q('select * from receiving_inspections where invoice_id=$1', [extra.note])).rowCount,
        0,
      );
      const submission = (
        await sales.query("select save_seller_submission($1,null,'Conflitos',$2,'{}') id", [
          company,
          JSON.stringify(
            conflicts.map(([, description]) => ({ description, quantity: 1, unitPrice: 1 })),
          ),
        ])
      ).rows[0].id;
      const invalid = (
        await q(
          'select id,original_product_description description from purchase_requests where seller_submission_id=$1',
          [submission],
        )
      ).rows;
      assert.equal(invalid.length, 3);
      for (const request of invalid) {
        lot = (
          await purchases.query('select classify_seller_request($1,$2) id', [request.id, vendor])
        ).rows[0].id;
      }
      await purchases.query('select close_purchase_lot($1)', [lot]);
      for (const [index, [fiscal, description]] of conflicts.entries()) {
        const request = invalid.find((r) => r.description === description);
        await buy(request.id, 1);
        const conflict = await makeNote(String(8400 + index), [{ fiscal, quantity: 0.5 }]);
        const state = await snapshot();
        await assert.rejects(
          review(inspector, conflict.note, [
            { id: conflict.input[0].id, received: '1', localRequests: [request.id] },
          ]),
          /Item 1.*incompatível/i,
        );
        assert.deepEqual(await snapshot(), state);
        assert.equal(
          (await q('select * from receiving_inspections where invoice_id=$1', [conflict.note]))
            .rowCount,
          0,
        );
      }
    }
    console.log(
      physical === 46
        ? 'REC-01 REC-04 REC-05 REC-06 integral 37+37, duas parcelas, reenvio, isolamento e rollback'
        : 'REC-02 REC-03 falta 37+36 e posterior limitado a uma unidade',
    );
  }
}
