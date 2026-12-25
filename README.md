# Erkek

Монорепозиторий с микросервисной архитектурой: Go API, Telegram-бот на Go, сайт и админ-панель на Angular, мобильное приложение на Kotlin Multiplatform (Android + iOS), Caddy как edge-proxy, автоматические бэкапы PostgreSQL, CI/CD на GitHub Actions.

```
                         ┌──────────────── docker network ────────────────┐
 Internet ──► Caddy ─────┤ DOMAIN/*          ─► web    (Angular SSR, Node)│
  (TLS, HTTP/3)          │ ADMIN_DOMAIN/*    ─► admin  (Angular, static)   │
                         │ */api/*           ─► api    (Go, gin) ──► postgres
                         │                                ▲   │            │
                         │   bot (Go) ── /internal/* ─────┘   └─► Resend SMTP
                         │    ▲  └── Telegram Bot API (long polling)        │
                         │    └──── /notify ◄── api                         │
                         │   backup (pg_dump + cron + rclone) ──► postgres  │
                         └────────────────────────────────────────────────┘
 Mobile app (KMP) ──► https://DOMAIN/api/v1
```

## Структура

| Путь                | Что это                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `services/api`      | REST API на Go + gin: авторизация (JWT), регистрация, подтверждение email, сброс пароля, статьи в стиле Medium (HTML чистится на сервере, картинки загружаются в том `uploads`), заметки, admin API (дашборд, пользователи и их прогресс, посты), внутренние эндпоинты для бота. Миграции встроены (`internal/db/migrations`).                                                                                                                                                                                                                                                                                                                                                                         |
| `services/bot`      | Telegram-бот на Go без внешних зависимостей: привязка аккаунта (`/start <код>`), `/me`, `/unlink`, `/stats` (для админов). HTTP `POST /notify` — API шлёт через него уведомления.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `web/`              | Angular workspace: `projects/web` (сайт: Home, Explore, Notifications, Profile, Quests, Level up, Settings, About), `projects/admin` (админ-панель: Dashboard, Users, Posts), `projects/shared` (общие модели, API-клиенты, auth-сервис, interceptor, guards, тема). UI-кит — PrimeNG с собственным пресетом (`shared/src/theme.ts`): цвета берутся из CSS-переменных `shared/styles/base.css` (темы Default / Dim / Lights out и шесть акцентных цветов, переключаются в Settings → Display; светлая/тёмная — ещё и в меню профиля). Сайт на четырёх языках (русский, английский, турецкий, кыргызский): тексты и переводы — в `projects/web/src/app/core/i18n/messages.ts`, ключ — английский текст. |
| `mobile/`           | Kotlin Multiplatform + Compose Multiplatform: `composeApp` (общий UI и Ktor-клиент), `iosApp` (оболочка на SwiftUI, проект генерируется XcodeGen).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `infra/caddy`       | Caddyfile edge-прокси (HTTPS, заголовки безопасности, маршрутизация).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `infra/backup`      | Образ бэкапов: `pg_dump` по cron, проверка архива, ротация, копия вне сервера через rclone, `restore.sh`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `scripts/deploy.sh` | Выполняется на сервере при деплое (pull → backup → up --wait).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `.github/workflows` | `ci.yml` (тесты), `deploy-staging.yml`, `deploy-production.yml`, `rollback-production.yml`, переиспользуемые `_build-images.yml` и `_deploy.yml`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Git flow

- Работа ведётся в feature-ветках → Pull Request в `main`. На PR запускаются все тесты (`ci.yml`).
- **`main` = staging.** Каждый merge в `main` → тесты → сборка образов (`:staging`, `:sha-<commit>`) → деплой на staging.
- **Production-релиз = git-тег `vX.Y.Z` на коммите из `main`:**
  ```bash
  git checkout main && git pull
  git tag -a v1.2.0 -m "v1.2.0"
  git push origin v1.2.0
  ```
  → проверка, что тег на `main` → тесты → образы `:v1.2.0`, `:latest` → бэкап БД → деплой на production → Android APK → GitHub Release с автоматическими release notes.
- **Откат:** `./rollback.sh` на сервере или Actions → _Rollback production_, см. [Аварийный откат](#аварийный-откат).

Рекомендуется включить защиту ветки `main` (обязательный PR и зелёный CI) и required reviewers для environment `production`.

## Локальная разработка

Требования: Docker, Go 1.25+, Node 22+, JDK 17 + Android Studio (для мобильного приложения), Xcode + XcodeGen (для iOS).

```bash
node scripts/dev.mjs setup     # проверяет инструменты, создаёт .env со случайными секретами, ставит зависимости
node scripts/dev.mjs up        # весь стек: https://localhost, https://admin.localhost, API :8080, почта Mailpit :8025
```

Команды одинаковы на macOS, Linux и Windows (`make` и bash не нужны). Ещё есть `doctor`, `down`, `logs`, `ps`.

Админ создаётся при первом запуске из `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Письма в dev-режиме попадают в Mailpit: http://localhost:8025.

Фронтенд с hot reload (API должен работать на :8080, проксируется через `web/proxy.conf.json`):

```bash
cd web && npm ci
npx ng serve web      # http://localhost:4200
npx ng serve admin    # http://localhost:4300
```

Сайт рендерится на сервере (Angular SSR) только для публичных страниц — истории (`/<user>/status/<id>`), профили (`/<user>`, `/<user>/with_replies`) и `/about`: их видят поисковики, со своими title, description, Open Graph и JSON-LD. Всё, что требует входа, рендерится в браузере (`projects/web/src/app/app.routes.server.ts`). В контейнере `web` работает Node на :4000; переменные: `API_ORIGIN` (куда сервер ходит за API), `PUBLIC_URL` (адрес для canonical-ссылок), `NG_ALLOWED_HOSTS` (разрешённые Host), `NG_TRUST_PROXY_HEADERS` (заголовки `X-Forwarded-*` от Caddy: если хоть один не доверен, Angular отдаёт страницу без SSR).

Тесты:

```bash
cd services/api && go test ./...
cd services/bot && go test ./...
cd web && npx ng test web --watch=false && npx ng test admin --watch=false
cd mobile && ./gradlew :composeApp:testDebugUnitTest
```

### Работа на двух компьютерах

На новом компьютере один раз (SSH-ключ этого компьютера должен быть добавлен в GitHub):

```bash
git clone git@github.com:elvn5/erkek.git
cd erkek
node scripts/dev.mjs setup
```

Дальше код переносится через `main`: перед работой `git pull --rebase`, перед уходом — коммит и `git push`. Каждый push в `main` деплоится на staging, поэтому незаконченное пушьте в отдельную ветку. Если после pull изменились зависимости, снова запустите `setup`: существующий `.env` он не трогает.

Через git не переносятся:

- **`.env`** — на каждом компьютере свой; копировать его не нужно, секреты локальные.
- **База и загруженные картинки** — лежат в Docker-томах, на каждом компьютере свои.
- **Telegram-бот** — один токен нельзя использовать на двух запущенных компьютерах сразу: заведите второго бота или оставьте `TELEGRAM_BOT_TOKEN` пустым.

### Мобильное приложение (Android)

Нужны JDK 17 и Android SDK (или Android Studio). Сборки различаются бэкендом (product flavor) и ставятся рядом друг с другом:

| Flavor       | applicationId           | API                                                               |
| ------------ | ----------------------- | ----------------------------------------------------------------- |
| `local`      | `com.erkek.app.local`   | `http://10.0.2.2:8080` — API на этой машине, видимый из эмулятора |
| `staging`    | `com.erkek.app.staging` | `https://staging.erkek.io` (`-Papi.stagingUrl=...`)               |
| `production` | `com.erkek.app`         | обязателен `-Papi.productionUrl=https://...`                      |

```bash
cd mobile
./gradlew :composeApp:installLocalDebug          # на эмулятор/телефон, API из docker compose
./gradlew :composeApp:installStagingDebug        # против staging
./gradlew :composeApp:testStagingDebugUnitTest :composeApp:lintStagingDebug
```

- Функционал как на вебе: лента (Для вас / Подписки), посты и ответы, лайки, репосты, профили и подписки, поиск и тренды, уведомления (с бейджем), настройки (имя пользователя, пароль, устройства, Telegram). Заметки в приложении больше не показываются (API остался).
- Токены хранятся зашифрованными ключом из Android Keystore и не попадают в бэкапы.
- Язык интерфейса: русский или английский по настройкам телефона (Android 13+: язык приложения отдельно). Строки — `composeApp/src/commonMain/composeResources/values*/strings.xml`.
- Каждый push в `main` собирает подписанный staging-APK: он в пре-релизе [android-staging](../../releases/tag/android-staging) (скачать на телефон и установить).
- Тег `vX.Y.Z` собирает подписанные APK и AAB для Google Play (R8, `versionCode` = номер запуска workflow) и прикладывает их к GitHub-релизу.

**Ключ подписи** (upload key) лежит в секретах репозитория `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; оригинал и пароль — у владельца вне репозитория. Его потеря означает, что обновлять приложение в Google Play можно будет только через сброс ключа в Play Console, так что храните копию в надёжном месте. Для Google Play включите Play App Signing: этот ключ станет upload-ключом.

iOS пока не доведён: `cd mobile/iosApp && xcodegen && open iosApp.xcodeproj` (API по умолчанию `http://localhost:8080`).

## API (кратко)

Полный контракт — [services/api/openapi/openapi.yaml](services/api/openapi/openapi.yaml), он же отдаётся по `GET /api/v1/openapi.yaml`.

| Метод                 | Путь                                                                                                                           | Доступ                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| POST                  | `/api/v1/auth/register`, `/auth/login`                                                                                         | все (rate limit)                                                    |
| POST                  | `/api/v1/auth/refresh` (новая пара токенов), `/auth/logout`                                                                    | все / пользователь                                                  |
| GET/DELETE            | `/api/v1/me/sessions[/:id]` — устройства, выход на одном или на всех остальных                                                 | пользователь                                                        |
| POST                  | `/api/v1/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`                                                   | все                                                                 |
| GET/PATCH             | `/api/v1/me`; POST `/me/password`; POST/DELETE `/me/telegram`                                                                  | пользователь                                                        |
| GET/POST/PUT/DELETE   | `/api/v1/notes[/:id]`                                                                                                          | пользователь                                                        |
| GET                   | `/api/v1/admin/dashboard`                                                                                                      | admin                                                               |
| GET/POST/PATCH/DELETE | `/api/v1/admin/users[/:id]`, `/admin/posts[/:id]` — списки с `?q=&page=&limit=`, у постов ещё `?kind=all\|story\|short\|reply` | admin                                                               |
| GET/PUT/DELETE        | `/api/v1/admin/users/:id/progress[/:questId]`                                                                                  | admin                                                               |
| GET                   | `/api/v1/admin/stats`, `/admin/tables`, `/admin/tables/:table`                                                                 | admin                                                               |
| GET/POST/PATCH/DELETE | `/api/v1/admin/tables/:table/rows[/:id]`                                                                                       | admin                                                               |
| POST                  | `/api/v1/admin/users/:id/notify`                                                                                               | admin (сообщение в Telegram)                                        |
| *                     | `/internal/*`                                                                                                                  | только бот, заголовок `X-Service-Token`; Caddy наружу не пропускает |

### Админ-панель

Три раздела, работают и на телефоне:

- **Dashboard** — пользователи (всего, новые, активные за 7 дней), посты, график по дням за две недели (UTC), прохождение квестов.
- **Users** — поиск, создание, правка, удаление. На странице пользователя — его прогресс по квестам (`quest_progress`): добавить, изменить, удалить. Квест завершается сам, когда прогресс достигает цели.
- **Posts** — истории, короткие посты и ответы: поиск, фильтр по типу, правка, удаление; публикация истории или короткого поста от имени пользователя. HTML историй чистится на сервере так же, как на сайте, упомянутые получают уведомления.

Правила, за которыми следит API: новый пароль завершает сессии пользователя; смена email отменяет ссылки, отправленные на старый адрес; свой аккаунт и аккаунт `ADMIN_EMAIL` нельзя удалить, понизить в роли или сменить им email — через него открывается вход в панель. Удаление пользователя удаляет и его посты с прогрессом.

Панель больше не показывает остальные таблицы. Универсальный API `/admin/tables` остался для скриптов (его использует smoke-тест в CI): имена таблиц и колонок проверяются по `pg_catalog`, `password_hash`/`token_hash`/`refresh_token_hash` никогда не отдаются, но правила выше он не применяет.

Новые миграции: `services/api/internal/db/migrations/000N_name.sql`, применяются автоматически при старте API.

### Авторизация

Access-токен (JWT, `JWT_TTL`, по умолчанию 15 минут) привязан к сессии в таблице `sessions` и проверяется на каждый запрос, поэтому выход, смена/сброс пароля и понижение роли действуют сразу. Refresh-токен (`REFRESH_TTL`, 30 дней) меняется при каждом `/auth/refresh`; повторное использование старого считается кражей — сессия отзывается целиком. Веб-клиенты и мобильное приложение обновляют пару сами при 401.

### Контракт, кодогенерация и проверки

| Что                                                         | Команда                                                | Где проверяется в CI |
| ----------------------------------------------------------- | ------------------------------------------------------ | -------------------- |
| OpenAPI → TypeScript (`web/projects/shared/src/api.gen.ts`) | `npm run gen:api` в `web`                              | `npm run check:api`  |
| Все маршруты gin описаны в спеке и наоборот                 | `go test ./internal/httpapi`                           | тесты API            |
| Валидность спеки                                            | `npx @redocly/cli lint openapi/openapi.yaml`           | job API              |
| Go-линтер (конфиг `.golangci.yml`)                          | `golangci-lint run --config ../../.golangci.yml ./...` | job golangci-lint    |
| ESLint / Prettier                                           | `npm run lint`, `npm run format`                       | job Web              |

Интеграционные тесты API работают с настоящим Postgres: `TEST_DATABASE_URL=postgres://... go test ./...` (на каждый тест создаётся отдельная БД с миграциями) или без своего сервера — `ERKEK_EMBEDDED_PG=1 go test ./...` (скачает встроенный Postgres). Без этих переменных интеграционные тесты пропускаются.

Доступ к БД — ORM [Bun](https://bun.uptrace.dev) поверх общего пула pgx: модели таблиц в `internal/store/models.go`, запросы в `internal/store/*.go`. Схемой владеют SQL-миграции, Bun таблицы не создаёт.

Порядок изменения API: миграция → модель/запрос в `internal/store` → хендлер → описание в `openapi.yaml` → `npm run gen:api`.

## Настройка серверов (staging и production)

1. Сервер с Docker Engine + compose plugin, открыты порты 80/443 (TCP) и 443/UDP. DNS: `DOMAIN` и `ADMIN_DOMAIN` → IP сервера.
2. Пользователь для деплоя в группе `docker`, каталог (например `/opt/erkek`), в нём `.env` по образцу `.env.example` с боевыми секретами (`APP_ENV=staging|production`).
3. Resend: подтвердите домен отправителя, создайте API key → `SMTP_PASSWORD`; `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465`, `SMTP_USER=resend`.
4. Telegram: создайте бота у @BotFather → `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`. Для staging и production нужны **разные** боты (long polling допускает одного потребителя на токен).
5. В GitHub → Settings → Environments создайте `staging` и `production`:

| Тип                 | Имя                                                                                                 | Значение                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| secret              | `SSH_PRIVATE_KEY`                                                                                   | приватный ключ деплой-пользователя                                                                                                                                                      |
| secret              | `SSH_KNOWN_HOSTS`                                                                                   | вывод `ssh-keyscan <host>`                                                                                                                                                              |
| secret              | `ADMIN_PASSWORD`                                                                                    | пароль входа в админ-панель (опц.): при деплое записывается в `.env` сервера, API при старте ставит его аккаунту `ADMIN_EMAIL` и завершает его старые сессии. Без одинарной кавычки `'` |
| var                 | `SSH_HOST`, `SSH_USER`                                                                              | адрес сервера и пользователь                                                                                                                                                            |
| var                 | `DEPLOY_PATH`                                                                                       | например `/opt/erkek`                                                                                                                                                                   |
| var                 | `APP_URL`                                                                                           | `https://staging.example.com` / `https://example.com` (smoke test и URL API для APK)                                                                                                    |
| secret (prod, опц.) | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | подпись release APK                                                                                                                                                                     |

### Общий сервер: edge-Caddy

Если на сервере живёт несколько проектов, порты 80/443 держит один общий Caddy из `infra/edge` (отдельный compose-проект, `network_mode: host`), а стек erkek слушает только `127.0.0.1:8300` с `CADDY_SITE_SCHEME=http://`. Каждый проект — один файл в `sites/*.caddy`; сертификаты Let's Encrypt Caddy выпускает и продлевает сам.

Образ собирается с плагином `caddy-ratelimit` (для `rate_limit` в конфигах сайтов). В репозитории лежит только сайт erkek; на staging-сервере в `/opt/edge/sites/` — сайты всех проектов.

```bash
cp -r infra/edge /opt/edge && cd /opt/edge && docker compose up -d --build
```

После правки `sites/`: `./reload.sh` (валидация + reload без разрыва соединений). Новый домен — новый файл в `sites/` и `./reload.sh`, сертификат выпустится автоматически.

Если проект один на сервере, edge не нужен: уберите `CADDY_*_BIND` и `CADDY_SITE_SCHEME` из `.env`, и Caddy стека сам займёт 80/443.

### Текущий staging

Staging живёт на общем сервере `131.222.133.200` рядом с другими проектами:

- каталог `/opt/erkek-staging`, compose-проект `erkek-staging`, секреты в `/opt/erkek-staging/.env` (сгенерированы на сервере);
- Caddy стека слушает только `127.0.0.1:8300` (`CADDY_HTTP_BIND`, `CADDY_SITE_SCHEME=http://`);
- TLS делает общий edge-Caddy в `/opt/edge`: сайт `/opt/edge/sites/erkek-staging.caddy`, сертификаты в томе `edge_data`;
- адреса: https://staging.erkek.io и https://admin.staging.erkek.io (DNS — A-записи `staging` и `admin.staging` в Namecheap; старые адреса `*.131.222.133.200.sslip.io` ещё работают: сайт проксируется, админка редиректит);

Пароль админа: `ssh root@131.222.133.200 "grep ^ADMIN_ /opt/erkek-staging/.env"`.

### Текущий production

Production живёт на том же сервере `131.222.133.200`, отдельным стеком со своей базой и секретами:

- каталог `/opt/erkek`, compose-проект `erkek`, секреты в `/opt/erkek/.env` (сгенерированы на сервере);
- Caddy стека слушает только `127.0.0.1:8310`;
- сайт edge-Caddy `/opt/edge/sites/erkek.caddy` (копия в `infra/edge/sites/erkek.caddy`), `www.erkek.io` редиректит на `erkek.io`;
- адреса: https://erkek.io и https://admin.erkek.io (A-записи `@`, `www`, `admin` в Namecheap);
- GitHub environment `production` деплоит только теги `v*.*.*`, ключ деплоя — отдельный (`github-actions erkek production` в `authorized_keys`);
- почта (Resend) и Telegram-бот пока выключены: заполните `SMTP_*` и `TELEGRAM_*` в `/opt/erkek/.env` и выполните `docker compose --env-file .env --env-file .release up -d`.

Пароль админа: `ssh root@131.222.133.200 "grep ^ADMIN_ /opt/erkek/.env"`.

Образы публикуются в GHCR (`ghcr.io/<owner>/<repo>/{api,bot,web,admin,backup}`); сервер логинится одноразовым `GITHUB_TOKEN` во время деплоя.

## Аварийный откат

Если новый релиз сломал production, верните предыдущую рабочую версию:

```bash
ssh -t root@131.222.133.200 /opt/erkek/rollback.sh
```

- Конкретная версия: `/opt/erkek/rollback.sh v0.2.2`; список сохранённых: `/opt/erkek/rollback.sh --list`. На staging то же самое в `/opt/erkek-staging`.
- Без терминала: Actions → _Rollback production_ → _Run workflow_. В «Use workflow from» выберите **тег** последнего релиза (с ветки `main` GitHub не пустит в production), версию можно не указывать.
- `deploy.sh` после каждого успешного деплоя сохраняет в `releases/<тег>/` `docker-compose.yml`, `Caddyfile` и адрес образов. Откат возвращает всё это вместе с образами, пересоздаёт Caddy и проверяет API, сайт и админку.
- База не откатывается: перед откатом делается бэкап, миграции остаются. Поэтому миграции должны быть совместимы с предыдущей версией (только добавлять таблицы и колонки). Восстановление из бэкапа теряет всё, что пользователи сделали после него, — только если повреждены сами данные.
- Android откатить нельзя: остановите раскатку в Google Play и выпустите исправление с новым номером версии.
- После отката исправьте ошибку в `main` и выпустите новый тег; тег сломанного релиза не переиспользуйте.

## Бэкапы

Сервис `backup` по расписанию `BACKUP_SCHEDULE` (cron, UTC) делает `pg_dump` в `DEPLOY_PATH/backups` и архив картинок статей `uploads_<время>.tar.gz` (том `uploads`), проверяет архивы, удаляет файлы старше `BACKUP_RETENTION_DAYS`. Перед каждым production-деплоем делается внеочередной бэкап.

- Копия вне сервера: задайте `RCLONE_REMOTE` и `RCLONE_CONFIG_<NAME>_*` (пример для S3/R2 в `.env.example`). **Настоятельно рекомендуется**: бэкап на том же диске не спасёт при потере сервера.
- Мониторинг: `BACKUP_HEALTHCHECK_URL` (например healthchecks.io) получает `/start`, успех и `/fail`.
- Вручную: `docker compose exec backup backup.sh`
- Список: `docker compose exec backup restore.sh --list`
- Восстановление (перед ним автоматически делается страховочный бэкап):
  `docker compose exec backup restore.sh /backups/erkek_20260101T030000Z.dump`, затем `docker compose restart api`.
- Картинки статей (том `uploads`, файлы только добавляются, поэтому распаковка поверх безопасна):
  `docker compose run --rm -v ./backups:/backups -v <проект>_uploads:/data/uploads --entrypoint sh backup -c 'tar -xzf /backups/uploads_20260101T030000Z.tar.gz -C /data/uploads && chown -R 65532:65532 /data/uploads'`

Проверяйте восстановление на staging хотя бы раз в месяц.
