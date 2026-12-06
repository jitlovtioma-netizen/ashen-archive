// Переезд картинок с Supabase Storage на свой сервер.
// Каждая ссылка вида https://<проект>.supabase.co/storage/v1/object/public/images/<путь>
// заменяется на /<путь>, если такой файл уже лежит в public/ репозитория,
// иначе файл скачивается в MEDIA_DIR и ссылка становится /media/<путь>.
//   bun scripts/migrate-images.ts            — показать план
//   bun scripts/migrate-images.ts --apply    — скачать и переписать ссылки
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'

const APPLY = process.argv.includes('--apply')
const MEDIA = process.env.MEDIA_DIR ? resolve(process.env.MEDIA_DIR) : null
const STORAGE = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\/(.+)$/i
const TABLES = [
  ['character', 'name'],
  ['lore', 'title'],
] as const

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = new PrismaClient() as any
let fails = 0
try {
  if (!MEDIA) throw new Error('не задан MEDIA_DIR')
  for (const [table, nameField] of TABLES) {
    const rows = await db[table].findMany({ where: { imageUrl: { contains: '.supabase.co/' } } })
    for (const r of rows) {
      const m = STORAGE.exec(r.imageUrl)
      if (!m) {
        console.log(`? ${r[nameField]}: непонятная ссылка ${r.imageUrl}`)
        continue
      }
      const rel = decodeURIComponent(m[1])
      const inRepo = existsSync(join(process.cwd(), 'public', rel))
      const url = inRepo ? `/${rel}` : `/media/${rel}`
      console.log(`• ${r[nameField]}: ${url}${inRepo ? '' : ' (скачать)'}`)
      if (!APPLY) continue
      if (!inRepo) {
        const res = await fetch(r.imageUrl)
        if (res.status === 400 || res.status === 404) {
          // файла нет и в Supabase (на сайте вместо арта уже показывался символ)
          console.log('  = арта нет и в Supabase — битая ссылка убрана')
          await db[table].update({ where: { id: r.id }, data: { imageUrl: null } })
          continue
        }
        if (!res.ok) {
          console.log(`  ✗ не скачалось (${res.status}) — ссылка оставлена как есть`)
          fails++
          continue
        }
        const target = join(MEDIA, rel)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, Buffer.from(await res.arrayBuffer()))
      }
      await db[table].update({ where: { id: r.id }, data: { imageUrl: url } })
    }
  }
  console.log(APPLY ? `✓ Готово${fails ? `, не скачалось: ${fails}` : ''}` : '\nНичего не изменено. Чтобы применить, добавь --apply')
  if (fails) process.exitCode = 1
} catch (e) {
  console.error(`✗ ${(e as Error).message}`)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
