// Таблицы архива в порядке, в котором их можно заливать (сначала те,
// на которые ссылаются другие). Используется db-export.ts и db-import.ts.
export const MODELS = [
  'user',
  'progress',
  'faction',
  'character',
  'lore',
  'location',
  'riddle',
  'achievement',
] as const

/** Поля-даты: в JSON они строки, обратно превращаем в Date. */
export const DATE_FIELDS = ['createdAt', 'updatedAt', 'lastSeenAt']
