import Database from "better-sqlite3"
import { mkdirSync } from "node:fs"
import path from "node:path"

// Separate table; shares the deployment's existing durable SQLite volume.
export class WalletStore {
  private run<T>(operation: (db: Database.Database) => T): T {
    const filename = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "tokens.db")
    mkdirSync(path.dirname(filename), { recursive: true })
    const db = new Database(filename)
    try {
      db.pragma("busy_timeout = 5000")
      db.exec("CREATE TABLE IF NOT EXISTS wallet_records (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER)")
      db.prepare("DELETE FROM wallet_records WHERE expires_at IS NOT NULL AND expires_at <= ?").run(Date.now())
      return operation(db)
    } finally { db.close() }
  }

  get<T>(key: string): T | null {
    return this.run(db => {
      const row = db.prepare("SELECT value FROM wallet_records WHERE key = ?").get(key) as { value: string } | undefined
      return row ? JSON.parse(row.value) as T : null
    })
  }

  set(key: string, value: unknown, options?: { nx?: boolean }) {
    return this.run(db => {
      const sql = options?.nx
        ? "INSERT OR IGNORE INTO wallet_records (key, value) VALUES (?, ?)"
        : "INSERT INTO wallet_records (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = NULL"
      return db.prepare(sql).run(key, JSON.stringify(value)).changes ? "OK" : null
    })
  }

  del(key: string) { this.run(db => db.prepare("DELETE FROM wallet_records WHERE key = ?").run(key)) }

  passes<T>(): Array<{ key: string; value: T }> {
    return this.run(db => {
      const rows = db.prepare("SELECT key, value FROM wallet_records WHERE key LIKE 'wallet:pass:%'").all() as Array<{ key: string; value: string }>
      return rows.map(row => ({ key: row.key, value: JSON.parse(row.value) as T }))
    })
  }

  incr(key: string): number {
    return this.run(db => db.transaction(() => {
      const row = db.prepare("SELECT value FROM wallet_records WHERE key = ?").get(key) as { value: string } | undefined
      const count = row ? Number(JSON.parse(row.value)) + 1 : 1
      db.prepare("INSERT INTO wallet_records (key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run(key, JSON.stringify(count), Date.now() + 660000)
      return count
    })())
  }

  expire(key: string, seconds: number) {
    this.run(db => db.prepare("UPDATE wallet_records SET expires_at = ? WHERE key = ?").run(Date.now() + seconds * 1000, key))
  }
}
