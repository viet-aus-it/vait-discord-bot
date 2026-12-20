# Query Optimisation And Batching Plan

## Goal

Cut wasted DB round trips and bad indexes. No batching layer. Drizzle query builder first, raw `sql` last resort. 3 fixes, 5 new indexes, 3 dropped, few one-statement rewrites.

## Start state

- Most commands already one query. Two real N+1 paths: `thankUserInMessage`, reminder broadcast job.
- Shared helper `getOrCreateUser` select-then-insert. Sits on every write path.
- Several items correctness bugs too: partial rep grants, reminders deleted before sends land, read-then-write races.
- Schema: `src/shared/db/schema/schema.ts`. Migrations: `drizzle/`. Tests: real Postgres via testcontainers, seed `test/fixtures/db-seed.ts`.
- Repo rule (`patterns.md`) already allows `sql` only where builder falls short: incrementing values, `array_append`.

## P0

### 1. `thankUserInMessage`: 6 to 8 trips per mention

Files: `src/reputation/give-reputation.ts:29-44`, `src/reputation/utils.ts:19-38`.

Per mention today, sequential:

- `getOrCreateUser(author)`: 1 SELECT, 2 if new. Repeats every mention.
- `getOrCreateUser(target)`: 1 to 2.
- `updateRep`: BEGIN, UPDATE, INSERT log, COMMIT = 4.

5 mentions = 30 to 40 trips, separate transactions. Midway failure = partial grants.

Fix: one transaction, 3 statements, 5 trips total, any mention count. Drizzle API throughout:

```ts
await db.transaction(async (tx) => {
  await tx
    .insert(user)
    .values([authorId, ...targetIds].map((id) => ({ id })))
    .onConflictDoNothing();

  const updated = await tx
    .update(user)
    .set({ reputation: sql`${user.reputation} + 1` })
    .where(inArray(user.id, targetIds))
    .returning({ id: user.id, reputation: user.reputation });

  await tx.insert(reputationLog).values(targetIds.map((toUserId) => ({ fromUserId: authorId, toUserId, operation: { operation: 'increment', value: 1 } })));
});
```

- Only raw `sql`: the `+ 1` expression. Allowed exception, no builder equivalent without read-then-write race.
- `mentions.users` Collection keyed by id. Duplicates already collapsed.
- Keep `updateRep` for give/take/set. One batch function for this path only.
- Delete dead branch `give-reputation.ts:31-35`. Line 25 already filters author out.
- Test: 3 mentions, assert 3 log rows, rep +1 each. Failure test: no partial grant.

### 2. Reminder broadcast

File: `bin/broadcast-reminder.ts:35-73`.

- `channel.send()` promises land in `jobs`, never awaited. `removeReminders` runs, then `process.exit`. Reminders deletable before messages send. Fix: `await Promise.allSettled(jobs)` before delete. Log rejects via `recordSpanError`.
- `getReminderChannel` line 42 runs per reminder. Same guild row reselected. Fix: one `findMany` for distinct guild ids into `Map` before loop.
- Delete already batched (`inArray`). Leave.

### 3. `getOrCreateUser`

File: `src/member/utils.ts:6-16`.

Select-then-insert: 2 trips first touch, race window on concurrent insert (unique violation). Fix: one upsert.

```ts
const [row] = await db
  .insert(user)
  .values({ id: userId })
  .onConflictDoUpdate({ target: user.id, set: { reputation: sql`${user.reputation}` } })
  .returning();

return row;
```

- Only raw `sql`: no-op set expression. Pure-builder alternative is worse: `onConflictDoNothing().returning()` + fallback `findFirst` = 2 trips for existing users. Existing users are common case. Reject.
- Trade-off: no-op update writes row version every call. Read becomes write. Fine at this volume. Kills race.

## P1: indexes

Broadcast job scans `Reminder` every run. `onTimestamp` unindexed.

| Table          | Add                                                                 | Covers                          |
| -------------- | ------------------------------------------------------------------- | ------------------------------- |
| `Reminder`     | replace `Reminder_userId_idx` with `(userId, guildId, onTimestamp)` | `getUserReminders`              |
| `Reminder`     | `(onTimestamp)`                                                     | `getReminderByTime`, cron scan  |
| `ReferralCode` | `(guildId, service, expiry_date)`                                   | `random`, autocomplete, cleanup |
| `ReferralCode` | `(userId, guildId)`                                                 | `list`, update, delete          |
| `User`         | `(reputation)`                                                      | leaderboard                     |

- `User` index plain column, not partial. Partial `WHERE reputation > 0` needs `sql` in index builder. Leaderboard uses backward index scan plus filter. Small table, fine. Partial optional later.
- All via pg-core `index()` in `schema.ts`. No raw index SQL.

Drop 3 redundant, write-only cost:

- `Reminder_id_idx` = primary key duplicate.
- `AocLeaderboard_guildId_idx` = unique index duplicate (`schema.ts:15-16`).
- `ServerChannelsSettings_guildId_idx` = unique index duplicate (`schema.ts:100-101`).

Skip `ReputationLog` FK indexes. Insert-only table. FK checked only on `User` delete or id update. Neither happens.

## P2: read-then-write -> one statement

Each kills race too. All pure Drizzle, no `sql`.

- `updateReminder` (`src/reminder/utils.ts:35-57`): drop pre-read. Set only provided fields, no `COALESCE` needed:

```ts
const [row] = await db
  .update(reminder)
  .set({ ...(message !== undefined ? { message } : {}), ...(timestamp !== undefined ? { onTimestamp: timestamp } : {}) })
  .where(and(eq(reminder.id, reminderId), eq(reminder.userId, userId), eq(reminder.guildId, guildId)))
  .returning();

if (!row) throw new Error('Reminder not found');
```

Guard: both fields undefined -> caller `update.ts:24` already rejects. Keep defensive throw.

- `removeAutobumpThread` (`src/autobump/utils.ts:22-36`): pure Drizzle version, row lock, race-safe:

```ts
await db.transaction(async (tx) => {
  const [settings] = await tx.select().from(serverChannelsSettings).where(eq(serverChannelsSettings.guildId, guildId)).for('update');
  if (!settings) throw new Error('ServerChannelsSettings not found');

  const [updated] = await tx
    .update(serverChannelsSettings)
    .set({ autobumpThreads: (settings.autobumpThreads ?? []).filter((t) => t !== threadId) })
    .where(eq(serverChannelsSettings.guildId, guildId))
    .returning();

  return updated.autobumpThreads ?? [];
});
```

4 trips, rare admin command, fine. One-`sql` alternative: `array_remove(autobumpThreads, $2)` in single `UPDATE ... RETURNING`, mirrors `array_append`, 1 trip. Take transaction unless trip count matters.

- `referral-new` (`src/referral/referral-new.ts:73,88`): unique index `(guildId, userId, service)` + `.onConflictDoNothing().returning()`. Empty result = exists. Pure Drizzle. Dupe check pre-migration:

```sql
SELECT "guildId", "userId", service, count(*) FROM "ReferralCode"
GROUP BY 1,2,3 HAVING count(*) > 1;
```

## P3: touch file anyway

- `birthday/set.ts:85`: pre-read only for span attribute. Drop, or infer from upsert.
- `aoc/command.ts:61,81`: cache miss selects leaderboard then settings, same table. One join. 15-min TTL, low value.
- `listBirthdays` full fetch, JS filter: `announcements.ts:122`, `upcoming.ts:17`, `stats.ts:17`. Not worth SQL.

## Skip

- No batching layer, queue, DataLoader. Volume Discord-command sized.
- No settings cache. Already one indexed lookup.
- No pool tuning. Default `max: 10` fine.
- No give/take/set merge into batch function. 2 trips after item 3.

## Sequencing

1. `getOrCreateUser` (smallest diff, widest fan-out)
2. thanks batch transaction
3. broadcast: await sends, then settings map
4. index migration (`pnpm run drizzle:generate`, `pnpm run drizzle:migrate`)
5. P2 one-statement rewrites

## Risks

- `getOrCreateUser` change touches many tests.
- Rep tests assert only `channel.send` called. Add DB-state assertions.
- Index list inferred from predicates. Not measured with `EXPLAIN`.
- No-op upsert trades read for write per call.
- Raw `sql` left in exactly 3 spots: rep increment, no-op upsert set, optional `array_remove`.
- Out of scope: `getCurrentMemberIds` (`src/birthday/utils.ts:96-99`) calls `members.fetch({ force: true })` per missing id. Discord API N+1. Likely slow part of announcements.
