import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { buildView, type OrderView, type Stage } from '../src/domain/order.ts'

const examples = ['order.json', 'order-100101.json', 'order-100102.json']
export const sessionSeconds = 30 * 24 * 60 * 60

// Одна ревизия связывает исходные позиции с конкретным документом.
// При замене JSON или PDF отметки прежней ревизии в новую не переходят.
function seed(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO snapshots (id, data, pdf) VALUES (?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  const active = new Map<string, string>()
  const orders = examples.map(file => {
    const source = readFileSync(resolve(import.meta.dirname, '../src/data', file), 'utf8')
    const data = JSON.parse(source)
    const { number, processedCount, totalCount, invoice } = buildView(data, 'D')
    if (active.has(number)) throw new Error('В примерах повторяется номер заявки')

    // buildView проверяет учебный характер документа и допустимое имя PDF.
    const pdf = readFileSync(resolve(import.meta.dirname, '../public/materials', invoice.filename))
    if (pdf.toString('ascii', 0, 5) !== '%PDF-') throw new Error('Некорректный файл счёта')
    const json = JSON.stringify(data)
    const id = createHash('sha256').update(json).update(pdf).digest('hex')
    insert.run(id, json, pdf)
    active.set(number, id)
    return { number, processedCount, totalCount }
  })
  return { active, orders }
}

export function openStore(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS snapshots (
        id TEXT PRIMARY KEY, data TEXT NOT NULL, pdf BLOB NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS reviews (
        session TEXT REFERENCES sessions(id) ON DELETE CASCADE,
        snapshot TEXT REFERENCES snapshots(id),
        item INTEGER NOT NULL,
        PRIMARY KEY (session, snapshot, item)
      ) STRICT;
      DELETE FROM sessions WHERE expires <= unixepoch();
    `)
    const { active, orders } = seed(db)
    const getData = db.prepare('SELECT data FROM snapshots WHERE id = ?')
    const getPdf = db.prepare('SELECT pdf FROM snapshots WHERE id = ?')
    const hasSession = db.prepare('SELECT 1 FROM sessions WHERE id = ? AND expires > unixepoch()')
    const addSession = db.prepare('INSERT INTO sessions VALUES (?, unixepoch() + ?)')
    const checked = db.prepare('SELECT item FROM reviews WHERE session = ? AND snapshot = ? ORDER BY item')
    const add = db.prepare('INSERT INTO reviews VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    const remove = db.prepare('DELETE FROM reviews WHERE session = ? AND snapshot = ? AND item = ?')

    return {
      orders,
      close: () => db.close(),

      view(number: string, stage: Stage) {
        const id = active.get(number)
        if (!id) return
        const data = getData.get(id)!.data as string
        return buildView(JSON.parse(data), stage)
      },

      pdf(number: string) {
        return Buffer.from(getPdf.get(active.get(number)!)!.pdf as Uint8Array)
      },

      hasSession(cookie: string | undefined): cookie is string {
        return !!cookie && !!hasSession.get(cookie)
      },

      createSession() {
        const id = randomBytes(32).toString('base64url')
        addSession.run(id, sessionSeconds)
        return id
      },

      review(session: string, number: string, item: number, value: boolean) {
        const statement = value ? add : remove
        statement.run(session, active.get(number)!, item)
      },

      checkedIds(session: string, view: OrderView) {
        const visible = new Set(view.items.filter(i => i.status === 'matched').map(i => i.id))
        return checked.all(session, active.get(view.number)!)
          .map(row => Number(row.item))
          .filter(id => visible.has(id))
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}
