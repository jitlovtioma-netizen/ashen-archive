// Залить выгрузку db-export.ts в ПУСТУЮ базу (DATABASE_URL).
//   bun scripts/db-import.ts файл.json
// Схему перед этим создаёт: bun x prisma db push
// Если в базе уже есть записи, скрипт ничего не трогает и останавливается.
import { readFileSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'
import { DATE_FIELDS, MODELS } from './db-models'

const file = process.argv[2]
if (!file) {
  console.error('Использование: bun scripts/db-import.ts файл.json')
  process.exit(1)
}

const { dump } = JSON.parse(readFileSync(file, 'utf-8')) as {
  dump: Record<string, Record<string, unknown>[]>
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = new PrismaClient() as any

try {
  for (const m of MODELS) {
    if ((await db[m].count()) > 0) throw new Error(`таблица ${m} не пустая — импорт отменён`)
  }
  for (const m of MODELS) {
    const rows = (dump[m] ?? []).map((r) => {
      const row = { ...r }
      for (const f of DATE_FIELDS) if (typeof row[f] === 'string') row[f] = new Date(row[f] as string)
      return row
    })
    // по одной строке: SQLite не умеет createMany в старых версиях Prisma,
    // а записей в архиве — сотни, не миллионы
    for (const row of rows) await db[m].create({ data: row })
    console.log(`  ${m}: ${rows.length}`)
  }
  console.log('✓ База залита')
} catch (e) {
  console.error(`✗ ${(e as Error).message}`)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
