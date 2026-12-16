# Production Testing

Test the production Docker build locally before deploying.

## Steps

1. Create a production environment file:

```bash
cp .env.sample .env.production
```

2. Fill in `.env.production` with test bot credentials and a `DATABASE_URL` for a disposable PostgreSQL instance reachable from the container. The production Compose file expects an existing database.

3. Build the production image:

```bash
docker compose -f docker-compose.production.yml build bot
```

4. Apply migrations and start the bot:

```bash
docker compose -f docker-compose.production.yml run --rm db-migrate
docker compose -f docker-compose.production.yml up bot
```

For the birthday runner, see [Schedule It](../tutorials/developers/06-scheduled-background-tasks.md#step-4-schedule-it).

See [Environment Variables](../reference/05-environment-variables.md) for the full configuration reference.
