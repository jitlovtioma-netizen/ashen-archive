import path from 'node:path'

/**
 * Папка для картинок на своём сервере (вне папки сборки), например
 * /home/akella/ashen/shared/media. Раздаётся по адресу /media/…
 * Не задана — значит, сайт работает без неё (Vercel / Supabase Storage).
 */
export function mediaDir(): string | null {
  const dir = process.env.MEDIA_DIR?.trim()
  return dir ? path.resolve(dir) : null
}
