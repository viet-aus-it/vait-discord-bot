# Query Batching: Plan Review Notes

Scope: reviewed `plan.md` against branch `refactor/query-batching` diff vs `master`. No code edited. Tests not re-run in this pass.

## Verdict

Plan feasible, and mostly already landed on the branch (upsert `getOrCreateUser`, `giveRepToUsers` batch txn, broadcast fix, indexes, P2 one-statement rewrites). Remaining wins are the call sites that still loop or call `getOrCreateUser` twice sequentially.

## Still sequential (not batched yet)

- `give` slash cmd (`give-reputation.ts:13-20`): `plusRep` = 2x `getOrCreateUser` + `updateRep` (BEGIN, UPDATE, INSERT, COMMIT) = 6 trips. Reuse `giveRepToUsers(author, [target])` = 5 trips, same code path as message thanks, `plusRep` deleted.
- `take` (`take-reputation.ts:30-31`) and `set` (`set-reputation.ts:32-33`): 2x `getOrCreateUser` back to back.
- `take` reads rep, then decrements: read-then-write race. Fold the zero check into the UPDATE: `.where(and(eq(user.id, id), gt(user.reputation, 0)))`, empty result = already 0. Pure builder.
- `check` (`check-reputation.ts:14`): read-only command, but the no-op upsert now writes every call.

## Proposed changes (atomic, in order)

1. Split helper by intent in `src/member/utils.ts`:
   - `ensureUsers(ids: string[])`: `insert().values().onConflictDoNothing()`, no returning. For FK-only callers (reminder, birthday, referral, rep give). No write amplification for existing users.
   - `getOrCreateUsers(ids: string[])`: many-row upsert with `returning()`. For callers that need the row (take, set).
   - Keep `getOrCreateUser(id)` as thin wrapper or remove once call sites migrate.
2. `give` slash: delegate to `giveRepToUsers`, delete `plusRep`.
3. `take`: single conditional UPDATE, drop pre-read. `set`: `getOrCreateUsers([author, target])`, 1 trip instead of 2.
4. `check`: `findFirst`, default to 0 when no row. No write on read.

## Gotchas to handle in the many-row versions

- Dedupe ids first (`new Set`). `ON CONFLICT DO UPDATE` errors on duplicate keys in one statement ("cannot affect row a second time"). `DO NOTHING` tolerates it but dedupe anyway.
- Sort ids before multi-row upsert/UPDATE. Concurrent statements locking rows in different order (A,B vs B,A) can deadlock. Not a blocker at this volume, cheap to avoid.
- `giveRepToUsers` mention path already dedupes via `mentions.users` Collection. Slash path has a single target.

## Other review flags

- Migration adds unique index `ReferralCode_guildId_userId_service_key`. Plan has a dupe-check query, but nothing enforces it before deploy. Run it against prod first or the migration fails.
- Index list inferred from predicates, not `EXPLAIN`-verified (plan already notes).
- `DROP INDEX`/`CREATE INDEX` non-concurrent. Tables small, fine.
- Broadcast job: `Result.safe` wrapped at creation then `Promise.all`, good. Failed sends still get their reminder deleted via `removeReminders(remindersData)`. Decide if that is intended (drop vs retry next run).
- Birthday and AoC P3 items untouched. `getCurrentMemberIds` Discord API N+1 still out of scope.
- Only one plan found in repo (`.agents/tickets/query-batching/plan.md`). No second plan from another agent located.

## Raw `sql` budget

Current: rep increment, no-op upsert set. Proposal adds none (`gt()` and `onConflictDoNothing` are builder APIs).
