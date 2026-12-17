# Development Workflow

Day-to-day development practices for contributing to the VAIT Discord Bot.

## Create a Branch

Create a new branch from `master` for every task:

```bash
git checkout -b feature/referral-link
```

Use a short, descriptive name with a prefix such as `feature/`, `fix/`, `docs/` or `chore/`.

## Make Commits

```bash
git add src/slash-commands/your-command/
git commit -m "feat: add referral link command"
```

Keep commits small and atomic, and follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).

## Run Quality Checks

Before pushing:

```bash
pnpm run lint
pnpm run typecheck
pnpm run test
```

To auto-format:

```bash
pnpm run format
```

See [pnpm Scripts](../reference/02-pnpm-scripts.md) for the full list.

## Submit a Pull Request

1. Rebase onto the latest `master`:

```bash
git fetch origin
git rebase origin/master
```

2. Push your branch:

```bash
git push -u origin feature/referral-link
```

3. Open a pull request on [GitHub](https://github.com/viet-aus-it/vait-discord-bot/pulls).

See [Project Structure](../reference/03-project-structure.md) for naming conventions and directory layout.
