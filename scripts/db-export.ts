// Выгрузить всю базу (DATABASE_URL) в JSON — для переезда или резервной копии.
//   bun scripts/db-export.ts путь/к/файлу.json
// В файле есть хеши паролей: храни его так же бережно, как саму базу.
import { writeFileSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'
import { MODELS } from './db-models'

const out = process.argv[2]
if (!out) {
  console.error('Использование: bun scripts/db-export.ts файл.json')
  process.exit(1)
}

const db = new PrismaClient()
try {
  const dump: Record<string, unknown[]> = {}
  for (const m of MODELS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dump[m] = await (db as any)[m].findMany()
    console.log(`  ${m}: ${dump[m].length}`)
  }
  writeFileSync(out, JSON.stringify({ exportedAt: new Date().toISOString(), dump }))
  console.log(`✓ Сохранено: ${out}`)
} finally {
  await db.$disconnect()
}
