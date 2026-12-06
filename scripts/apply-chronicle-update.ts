// Обновление досье (декабрь 2026) в базе из DATABASE_URL.
//   bun scripts/apply-chronicle-update.ts           — показать план, ничего не менять
//   bun scripts/apply-chronicle-update.ts --apply   — применить
// Перед записью затронутые строки сохраняются в backups/. Повторный запуск безопасен.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import {
  FALLEN_PF2E,
  GILA,
  GILA_IMAGE,
  MERIKA_ADDITION,
  MERIKA_CATEGORY,
  MERIKA_IMAGE,
  MOON_GUARDIAN,
  MOON_GUARDIAN_IMAGE,
} from '../prisma/chronicle-update'

const APPLY = process.argv.includes('--apply')
const db = new PrismaClient()

const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPA_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

/** Загружает арт в Supabase Storage (если настроен) и возвращает его адрес. */
async function publish(path: string): Promise<string> {
  if (!SUPA_URL || !SUPA_KEY) return `/${path}`
  const { createClient } = await import('@supabase/supabase-js')
  const supa = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } })
  const { error } = await supa.storage
    .from('images')
    .upload(path, readFileSync(join(process.cwd(), 'public', path)), {
      contentType: path.endsWith('.webp') ? 'image/webp' : 'image/png',
      upsert: true,
    })
  if (error) throw new Error(`Не удалось загрузить ${path}: ${error.message}`)
  return `${SUPA_URL}/storage/v1/object/public/images/${path}`
}

try {
  const fallen = await db.character.findMany({
    where: { system: 'PF2E', name: { in: FALLEN_PF2E } },
  })
  const merika = await db.lore.findFirst({ where: { system: 'PF2E', title: 'Мерика' } })
  const guardian = await db.lore.findFirst({ where: { system: 'DND', title: MOON_GUARDIAN.title } })
  const gila = await db.lore.findFirst({ where: { system: 'DND', title: GILA.title } })

  const missing = FALLEN_PF2E.filter((n) => !fallen.some((f) => f.name === n))
  if (!merika) missing.push('Мерика')
  if (missing.length || !merika) throw new Error(`В базе не найдены: ${missing.join(', ')}`)

  for (const f of fallen) console.log(`• ${f.name}: ${f.status} → DEAD`)
  const merikaDone = merika.description.includes(MERIKA_ADDITION.trim())
  console.log(`• Мерика (PF2e): новый арт, категория${merikaDone ? '' : ', дополнение к тексту'}`)
  console.log(`• ${MOON_GUARDIAN.title}: ${guardian ? 'уже есть, обновить' : 'создать'}`)
  console.log(`• ${GILA.title}: ${gila ? 'уже есть, обновить' : 'создать'}`)

  if (!APPLY) {
    console.log('\nНичего не изменено. Чтобы применить, добавь --apply')
  } else {
    mkdirSync('backups', { recursive: true })
    const file = join('backups', `before-chronicle-update-${Date.now()}.json`)
    writeFileSync(file, JSON.stringify({ fallen, merika, guardian, gila }, null, 2))
    console.log(`\n✓ Копия старых записей: ${file}`)

    const [merikaUrl, guardianUrl, gilaUrl] = await Promise.all(
      [MERIKA_IMAGE, MOON_GUARDIAN_IMAGE, GILA_IMAGE].map(publish),
    )
    const guardianData = { ...MOON_GUARDIAN, imageUrl: guardianUrl, userModified: true }
    const gilaData = { ...GILA, imageUrl: gilaUrl, userModified: true }

    await db.$transaction([
      db.character.updateMany({
        where: { id: { in: fallen.map((f) => f.id) } },
        data: { status: 'DEAD', userModified: true },
      }),
      db.lore.update({
        where: { id: merika.id },
        data: {
          category: MERIKA_CATEGORY,
          imageUrl: merikaUrl,
          description: merikaDone ? merika.description : merika.description + MERIKA_ADDITION,
          userModified: true,
        },
      }),
      guardian
        ? db.lore.update({ where: { id: guardian.id }, data: guardianData })
        : db.lore.create({ data: guardianData }),
      gila
        ? db.lore.update({ where: { id: gila.id }, data: gilaData })
        : db.lore.create({ data: gilaData }),
    ])
    console.log('✓ Досье обновлены')
  }
} catch (e) {
  console.error(`✗ ${(e as Error).message}`)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
