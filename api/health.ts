import { neon } from "@neondatabase/serverless";

export default async function handler(_req: any, res: any) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    return res.status(503).json({ ok: false, error: "DATABASE_URL is not configured" });
  }
  try {
    const sql = neon(url);
    const rows = await sql`SELECT NOW() AS now`;
    return res.status(200).json({
      ok: true,
      database: "neon-postgres",
      timestamp: rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message ?? "Database connection failed" });
  }
}
