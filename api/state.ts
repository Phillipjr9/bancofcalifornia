import { neon } from "@neondatabase/serverless";

async function getSql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return null;
  const sql = neon(url);
  await sql`
    CREATE TABLE IF NOT EXISTS boc_app_state (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  return sql;
}

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");

  try {
    const sql = await getSql();
    if (!sql) {
      return res.status(503).json({ ok: false, error: "DATABASE_URL is not configured" });
    }

    if (req.method === "GET") {
      const key = typeof req.query?.key === "string" ? req.query.key : null;
      if (key) {
        const rows = await sql`SELECT value FROM boc_app_state WHERE key = ${key} LIMIT 1`;
        return res.status(200).json({ ok: true, key, value: rows[0]?.value ?? null });
      }
      const rows = await sql`SELECT key, value FROM boc_app_state`;
      const data: Record<string, unknown> = {};
      for (const row of rows) {
        data[row.key as string] = row.value;
      }
      return res.status(200).json({ ok: true, data });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const key = typeof body?.key === "string" ? body.key.trim() : "";
      if (!key || body?.value === undefined) {
        return res.status(400).json({ ok: false, error: "Both key and value are required" });
      }
      const payload = JSON.stringify(body.value);
      await sql`
        INSERT INTO boc_app_state (key, value, updated_at)
        VALUES (${key}, ${payload}::jsonb, NOW())
        ON CONFLICT (key)
        DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;
      return res.status(200).json({ ok: true, key });
    }

    if (req.method === "DELETE") {
      await sql`DELETE FROM boc_app_state`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message ?? "Database error" });
  }
}
