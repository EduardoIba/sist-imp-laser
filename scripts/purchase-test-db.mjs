// Local only. Install pg and @embedded-postgres/windows-x64 under .specs/tools.

import { readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID as id } from 'node:crypto';
import { createRequire } from 'node:module';
const { Client } = createRequire(resolve('.specs/tools/package.json'))('pg');
const bin =
  process.env.TEST_PG_BIN ||
  resolve('.specs/tools/node_modules/@embedded-postgres/windows-x64/native/bin');

const run = (name, ...args) =>
  execFileSync(join(bin, name), args, { windowsHide: true, stdio: 'ignore' });
const file = (path) => readFileSync(path, 'utf8');
const migration = (prefix) =>
  file(
    'supabase/migrations/' + readdirSync('supabase/migrations').find((n) => n.startsWith(prefix)),
  );
export async function withPurchaseDatabase(check, initialize) {
  const dir = mkdtempSync(join(tmpdir(), 'compras-'));
  const password = id(),
    port = 51000 + Math.floor(Math.random() * 12000);
  const clients = [];
  async function connect(user) {
    const db = new Client({
      host: '127.0.0.1',
      port,
      user: 'postgres',
      database: 'postgres',
      password,
    });
    await db.connect();
    clients.push(db);
    if (user) await db.query("set role authenticated;set request.jwt.claim.sub='" + user + "'");
    return db;
  }
  let started = false;
  try {
    writeFileSync(join(dir, 'pw'), password);
    const data = join(dir, 'db');
    run(
      'initdb',
      '-D',
      data,
      '-U',
      'postgres',
      '-A',
      'scram-sha-256',
      '--pwfile=' + join(dir, 'pw'),
      '--locale=C',
      '-E',
      'UTF8',
    );
    run(
      'pg_ctl',
      '-D',
      data,
      '-l',
      join(dir, 'log'),
      '-o',
      '-h 127.0.0.1 -p ' + port,
      '-w',
      'start',
    );
    started = true;
    const db = await connect();
    const q = (sql, params) => db.query(sql, params);
    if (initialize) {
      await initialize(q, migration);
      return await check({ db, q, connect, migration, file });
    }
    await q(
      `create role authenticated;create role anon;create schema auth;
create table auth.users(id uuid primary key,encrypted_password text);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
` +
        migration('20261119184918').split('create index purchase_entry_request')[0] +
        `alter table user_profiles add column managed_invite boolean default false;
alter table purchase_requests add column company_id uuid;
alter table purchase_batches add column company_id uuid;
alter table customers add column company_id uuid;
create table companies(id uuid primary key,is_active boolean default true);
create table company_memberships(user_id uuid,company_id uuid);
alter table purchase_entries enable row level security;
grant select on purchase_entries to authenticated;` +
        migration('20261211120000')
          .split('create or replace function public.current_profile_role()')
          .slice(1)
          .map(
            (s) =>
              'create or replace function public.current_profile_role()' +
              s.split('create function public.add_managed_memberships')[0],
          )
          .join(''),
    );
    await q(
      'create table supplier_budgets(id uuid primary key,company_id uuid,batch_id uuid,supplier_id uuid);create table supplier_budget_items(budget_id uuid,matched_request_id uuid,decision text,supplier_code text)',
    );
    await check({ db, q, connect, migration, file });
  } finally {
    await Promise.all(clients.map((c) => c.end()));
    if (started) run('pg_ctl', '-D', join(dir, 'db'), '-m', 'fast', '-w', 'stop');
    rmSync(dir, { recursive: true });
  }
}
