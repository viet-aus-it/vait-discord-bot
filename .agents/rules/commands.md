# Rule: Commands Reference

> Full reference: [`docs/reference/02-pnpm-scripts.md`](../../docs/reference/02-pnpm-scripts.md)

## Quick Reference

- `pnpm run start`: run bot with migrations
- `pnpm run test`: run all tests (watch mode locally)
- `pnpm run lint:fix:unsafe`: apply all lint fixes, including unsafe ones (review the diff)
- `pnpm run lint`: run type-aware `oxlint --type-aware`
- `pnpm run ci`: run `lint` and `oxfmt --check` only (no typecheck, build or tests)
- `pnpm run deploy:command`: deploy Discord commands (use sparingly!)
