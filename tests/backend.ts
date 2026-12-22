import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';

// Stands in for Supabase in tests: a real Postgres database running the real setup file,
// with the same roles and the same way of calling functions.
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;`;
export const SETUP = readFileSync('supabase/setup.sql', 'utf8');

export interface Caller {
  /** a teacher's user id; leave out for someone who is not signed in */
  user?: string;
  /** network address */
  ip?: string;
}

export async function startBackend() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  await db.exec(SETUP);

  const as = <T>({ user, ip = '10.0.0.1' }: Caller, work: (q: (sql: string, values?: unknown[]) => Promise<Record<string, unknown>[]>) => Promise<T>) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`, [JSON.stringify(user ? { sub: user } : {}), JSON.stringify({ 'cf-connecting-ip': ip })]);
      await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
      return work(async (sql, values) => (await tx.query<Record<string, unknown>>(sql, values)).rows);
    });
  const types = new Map<string, Record<string, string>>();
  return {
    db,
    as,
    /** Calls a function the way Supabase's web address does: arguments and answer are JSON. */
    async rpc(name: string, args: Record<string, unknown> = {}, caller: Caller = {}): Promise<any> {
      if (!types.has(name)) {
        const { rows } = await db.query<{ name: string; type: string }>(
          `select unnest(proargnames) as name, format_type(unnest(proargtypes), null) as type from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [name]);
        types.set(name, Object.fromEntries(rows.map((r) => [r.name, r.type])));
      }
      const known = types.get(name)!;
      const names = Object.keys(args);
      for (const n of names) if (!known[n]) throw new Error(`${name} has no argument ${n}`);
      const from = names.length ? ` from json_to_record($1::json) as r(${names.map((n) => `${n} ${known[n]}`).join(', ')})` : '';
      const rows = await as(caller, (q) => q(`select public.${name}(${names.map((n) => `${n} => r.${n}`).join(', ')}) as answer${from}`, names.length ? [JSON.stringify(args)] : []));
      return rows[0]?.answer ?? null;
    },
    async teacher(email: string, approved = true, confirmed = true): Promise<string> {
      if (approved) await db.query('insert into quest.approved_teachers values ($1) on conflict do nothing', [email.toLowerCase()]);
      const { rows } = await db.query<{ id: string }>(`insert into auth.users (email, email_confirmed_at) values ($1, $2) on conflict (email) do update set email = excluded.email returning id`, [email, confirmed ? new Date() : null]);
      return rows[0]!.id;
    },
  };
}
export type Backend = Awaited<ReturnType<typeof startBackend>>;
