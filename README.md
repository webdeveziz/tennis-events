# Tennis Events

Платформа любительских теннисных турниров: организатор публикует событие, игрок находит его,
записывается и оплачивает участие.

```
apps/web      React 19 · TypeScript · MobX · Ant Design · Tailwind · Three.js · Vite
apps/api      Node · Express 5 · TypeScript · Prisma · PostgreSQL · Zod
packages/shared   Домен, Zod-схемы и типы, общие для обеих сторон
```

## Быстрый старт

```bash
yarn install
cp apps/api/.env.example apps/api/.env   # заполнить DATABASE_URL и секреты
yarn db:migrate
yarn db:seed
yarn dev
```

Фронтенд поднимется на `http://localhost:5173`, API — на `http://localhost:4000`.

Подробно — [docs/01-setup.md](docs/01-setup.md).

## Документация

| Файл | О чём |
|---|---|
| [docs/01-setup.md](docs/01-setup.md) | Установка, переменные окружения, база |
| [docs/02-architecture.md](docs/02-architecture.md) | Слои, зависимости, почему так |
| [docs/03-domain.md](docs/03-domain.md) | Предметная область: события, брони, деньги |
| [docs/04-conventions.md](docs/04-conventions.md) | Соглашения по коду |
| [docs/05-api.md](docs/05-api.md) | Справочник HTTP-API |
| [docs/06-scene.md](docs/06-scene.md) | 3D-сцена главной страницы |

Правила для ИИ-агента — [CLAUDE.md](CLAUDE.md).
