import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { mediaDir } from '@/lib/media'

export const dynamic = 'force-dynamic'

// GET /media/<путь> — картинки, загруженные через Мастерскую или перенесённые
// из Supabase Storage. Лежат вне папки сборки (MEDIA_DIR), поэтому переживают
// обновления сайта.

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const root = mediaDir()
  if (!root) return new NextResponse(null, { status: 404 })
  const parts = (await ctx.params).path
  const file = path.resolve(root, ...parts)
  // не выпускаем запрос за пределы папки медиа (../)
  if (!file.startsWith(root + path.sep)) return new NextResponse(null, { status: 404 })
  const type = TYPES[path.extname(file).toLowerCase()]
  if (!type) return new NextResponse(null, { status: 404 })
  try {
    const body = await readFile(file)
    return new NextResponse(body, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return new NextResponse(null, { status: 404 })
  }
}
