#!/usr/bin/env ts-node
/**
 * RLS audit — fails CI if any table in `public` doesn't have RLS enabled.
 *
 * Why: it's far too easy to add a `create table public.foo (...)` migration
 * and forget the `alter table foo enable row level security`. Without RLS,
 * the `anon` JWT (which the client uses) can read/write everything.
 * This script is the safety net.
 *
 * Run locally:
 *   SUPABASE_DB_URL='postgres://postgres:<pwd>@db.<ref>.supabase.co:5432/postgres' \
 *     npx ts-node scripts/audit-rls.ts
 *
 * Run in CI:
 *   Set the secret SUPABASE_DB_URL in GitHub repo settings.
 *   The workflow `.github/workflows/ci.yml` calls this on every PR.
 */
import { Client } from 'pg';

const DB_URL = process.env.SUPABASE_DB_URL;

// Tables we deliberately allow without RLS. Empty for now.
const ALLOWLIST: string[] = [];

async function main() {
  if (!DB_URL) {
    console.warn(
      '[audit-rls] SUPABASE_DB_URL not set — skipping audit (CI must set it).',
    );
    process.exit(0);
  }

  const client = new Client({
    connectionString: DB_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  try {
    const { rows } = await client.query<{
      tablename: string;
      rls_enabled: boolean;
    }>(
      `select tablename, rowsecurity as rls_enabled
       from pg_tables
       where schemaname = 'public'
       order by tablename`,
    );

    if (rows.length === 0) {
      console.error('[audit-rls] no tables found in public — schema not applied?');
      process.exit(1);
    }

    const violations = rows.filter(
      (r) => !r.rls_enabled && !ALLOWLIST.includes(r.tablename),
    );

    console.log(`[audit-rls] checked ${rows.length} tables in public`);
    for (const r of rows) {
      console.log(
        `  ${r.rls_enabled ? '✓' : '✗'} ${r.tablename}${ALLOWLIST.includes(r.tablename) ? ' (allowlisted)' : ''}`,
      );
    }

    if (violations.length > 0) {
      console.error(
        `\n[audit-rls] FAIL — ${violations.length} table(s) without RLS:`,
      );
      violations.forEach((v) => console.error(`  - public.${v.tablename}`));
      console.error(
        '\nFix: add `alter table public.<name> enable row level security;` to the relevant migration, plus appropriate policies.',
      );
      process.exit(1);
    }

    // Also check that every RLS-enabled table has at least one policy
    const { rows: tablePolicyCounts } = await client.query<{
      tablename: string;
      policy_count: number;
    }>(
      `select t.tablename, count(p.policyname)::int as policy_count
       from pg_tables t
       left join pg_policies p
         on p.schemaname = t.schemaname and p.tablename = t.tablename
       where t.schemaname = 'public'
         and t.rowsecurity = true
       group by t.tablename
       order by t.tablename`,
    );

    const noPolicy = tablePolicyCounts.filter((r) => r.policy_count === 0);
    if (noPolicy.length > 0) {
      console.error(
        `\n[audit-rls] WARN — ${noPolicy.length} RLS-enabled table(s) with NO policies (will deny all access):`,
      );
      noPolicy.forEach((r) => console.error(`  - public.${r.tablename}`));
      // Warning, not failure — sometimes intentional during a migration in flight.
    }

    console.log(`\n[audit-rls] PASS — RLS enforced on all public tables.`);
    process.exit(0);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[audit-rls] unexpected error:', err);
  process.exit(2);
});
