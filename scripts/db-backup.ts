// Целостная копия SQLite-базы на ходу (сайт можно не останавливать).
//   bun scripts/db-backup.ts путь/к/копии.db
import { PrismaClient } from '@prisma/client'

const out = process.argv[2]
if (!out || /['"]/.test(out)) {
  console.error('Использование: bun scripts/db-backup.ts путь/к/копии.db')
  process.exit(1)
}
const db = new PrismaClient()
try {
  await db.$executeRawUnsafe(`VACUUM INTO '${out}'`)
  console.log(`✓ Копия: ${out}`)
} finally {
  await db.$disconnect()
}
