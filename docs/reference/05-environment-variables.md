# Environment Variables

All configuration is via environment variables in the `.env` file. Copy `.env.sample` to `.env` to get started.

> **Never commit the `.env` file.** It contains secrets and is gitignored.

## Discord Configuration

| Variable     | Required | Description                                                                            |
| ------------ | -------- | -------------------------------------------------------------------------------------- |
| `TOKEN`      | Yes      | Bot token from [Discord Developer Portal](https://discord.com/developers/applications) |
| `CLIENT_ID`  | Yes      | OAuth2 client ID                                                                       |
| `PUBLIC_KEY` | No       | Not read by the app. Present in `.env.sample` and set by `scripts/onboarding.sh` only  |
| `GUILD_ID`   | Dev only | Server ID for development command deployment                                           |

## Database

The app validates only `DATABASE_URL`. The `POSTGRES_*` and `PORT` variables are not read by app code, they are conveniences for the Postgres Docker image and for composing `DATABASE_URL` in `.env.sample` via interpolation. Set `DATABASE_URL` directly if you prefer.

| Variable            | Required | `.env.sample` value | Description                                                   |
| ------------------- | -------- | ------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`      | Yes      | Composed            | Full connection URL, the only database variable the app reads |
| `POSTGRES_USER`     | No       | `postgres`          | PostgreSQL username (Docker and `.env` interpolation)         |
| `POSTGRES_PASSWORD` | No       | `postgres`          | PostgreSQL password (Docker and `.env` interpolation)         |
| `POSTGRES_HOST`     | No       | `localhost`         | Database host (`db` for Docker production)                    |
| `POSTGRES_DB`       | No       | `discordbot`        | Database name (Docker and `.env` interpolation)               |
| `PORT`              | No       | `5432`              | PostgreSQL port (`.env` interpolation)                        |

## Observability (Production Only)

| Variable        | Required  | Description                          |
| --------------- | --------- | ------------------------------------ |
| `AXIOM_TOKEN`   | Prod only | [Axiom](https://axiom.co/) API token |
| `AXIOM_DATASET` | Prod only | Axiom dataset name                   |

## OpenTelemetry

| Variable                      | Required          | Default            | Description                                                                                                                                                            |
| ----------------------------- | ----------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENABLE_OTEL`                 | No                | `false`            | Enable OpenTelemetry trace collection (`z.stringbool()`: `true`/`false`, `1`/`0`, `yes`/`no` and similar)                                                              |
| `OTEL_DEBUG`                  | No                | `false`            | Enable OTel SDK diagnostic logging (same boolean parsing)                                                                                                              |
| `OTEL_SERVICE_NAME`           | No                | `vait-discord-bot` | Service name for trace attribution. Overridden per service in `docker-compose.production.yml`                                                                          |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | When OTel enabled | None               | OTLP HTTP base endpoint URL. The SDK appends signal-specific paths (`/v1/traces`, `/v1/logs`) automatically. Local dev: `http://localhost:4318` (otel-desktop-viewer). |

In production `AXIOM_TOKEN` and `AXIOM_DATASET` are required (traces and logs are exported to Axiom via the OTel pipeline).

## System

| Variable   | Required | Default               | Description                                                                                                                                                                                                                                               |
| ---------- | -------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV` | No       | `development`         | Environment mode (`development`, `production`, or `test`). Drives environment-specific validation: `GUILD_ID` is required in development, Axiom variables are required in production, and `OTEL_EXPORTER_OTLP_ENDPOINT` is required when OTel is enabled. |
| `TZ`       | No       | `Australia/Melbourne` | Timezone for the bot process                                                                                                                                                                                                                              |
