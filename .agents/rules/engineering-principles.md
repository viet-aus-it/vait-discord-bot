# Rule: Engineering Principles (Always Apply)

## Clean Code

- **Single Responsibility**: Each function/module does one thing well
- **DRY (Don't Repeat Yourself)**: Extract common logic into utilities
- **KISS (Keep It Simple)**: Prefer simple, readable solutions over clever code
- **YAGNI (You Aren't Gonna Need It)**: Don't add functionality until needed

## Error Handling

> See also: [`docs/reference/08-error-handling.md`](../../docs/reference/08-error-handling.md)

- **Use oxide.ts Results**: Either wrap a throwing promise with `Result.safe` from oxide.ts or return `Ok()`/`Err()` explicitly (both encouraged), and branch on `isErr()`. Raw promise chains are banned by oxlint `promise/prefer-await-to-then`. try/catch/finally is not used in `src/` and `bin/` (a convention, not lint-enforced; colocated tests are exempt), with one documented exception: `src/shared/discord/auto-dismiss.ts`, where `span.end()` must run after a fire-and-forget timer callback whatever the outcome and errors are never surfaced to a user. Process-level handlers in `bin/main.ts` (`uncaughtException`, `unhandledRejection`, `SIGTERM`) are event listeners, not try/catch.
- **Record span errors**: Use `recordSpanError` to attach errors to OTel spans
- **Log errors**: Log real failures with the winston logger at `error`, paired with `recordSpanError`. Business conditions (not found, expired, not configured) use `warn`/`info` with no error span
- **User feedback**: Every user-facing failure reply is ephemeral (`flags: MessageFlags.Ephemeral`) and generic, so internals are not leaked. Informational empty states stay public. One exception: after a public `deferReply()` the ephemeral state is fixed at defer time, so the error is a public `editReply(text)` with a generic message (never raw error text). Used by aoc-leaderboard, quote-of-the-day and xkcd. Handlers needing private errors must `deferReply({ flags: MessageFlags.Ephemeral })` up front, which makes the success reply ephemeral too
- **Graceful degradation**: Bot should continue running even if one command fails

## Security

- **Environment variables**: Never hardcode secrets, use `.env` file
- **Permission checks**: Verify user permissions before executing commands
- **Input validation**: Validate all user inputs with Zod schemas
- **Rate limiting**: Be mindful of Discord API rate limits

## Performance

- **Async/Await**: Use for all I/O operations
- **Database queries**: Optimize queries, use indexes, avoid N+1 queries
- **Caching**: Cache frequently accessed data when appropriate
- **Batch operations**: Batch database operations when possible

## Decision Framework

When evaluating technical choices, consider:

1. **Community Value**: Does this feature serve the VAIT community?
2. **Code Quality**: Is the code clean, tested, and maintainable?
3. **Performance**: Will this scale with community growth?
4. **Security**: Are we protecting user data and bot credentials?
5. **Maintainability**: Can future contributors understand and modify this?

## Code Review & Analysis Approach

- **Command structure**: Follow existing patterns in `/src/`
- **Type safety**: Ensure strict TypeScript compliance
- **Error handling**: Check for proper Result type usage and error logging
- **Testing**: Verify tests exist and cover edge cases
- **Documentation**: Ensure comments explain why, not what
- **Discord best practices**: Proper interaction handling, permission checks
