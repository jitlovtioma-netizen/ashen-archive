# Свой сервер (akella-ttrpg.space)

Сайт работает на том же сервере, что Foundry и карточная игра, и их не трогает:

| Что | Где |
|---|---|
| Адрес | https://archive.akella-ttrpg.space |
| Процесс | pm2 `ashen-archive`, порт 30200 (только 127.0.0.1) |
| Веб-сервер | Angie, файл `/etc/angie/sites-enabled/archive.akella-ttrpg.space.conf` |
| Код | `~/ashen/releases/…`, активная версия — `~/ashen/current` |
| База | SQLite `~/ashen/shared/data/archive.db` |
| Картинки из Мастерской | `~/ashen/shared/media` (адрес `/media/…`) |
| Настройки | `~/ashen/shared/.env` |
| Копии базы | `~/ashen/shared/backups`, каждую ночь, 14 последних |

Всё живёт в домашней папке `akella`, root нужен только для файла Angie.

## Обычные действия (на сервере, под akella)

| Команда | Что делает |
|---|---|
| `~/ashen/bin/ashen-update` | выкатить свежий `main` из GitHub; при сбое вернётся прошлая версия |
| `pm2 logs ashen-archive` | логи сайта |
| `pm2 restart ashen-archive` | перезапуск |
| `cd ~/ashen/current && bun scripts/set-password.ts логин пароль` | сменить пароль стража |

Пуш в `main` сам сайт не обновляет: после него запусти `ashen-update`.

## Восстановить базу из копии

```bash
pm2 stop ashen-archive
cp ~/ashen/shared/backups/archive-ГГГГММДД.db ~/ashen/shared/data/archive.db
pm2 start ashen-archive
```
