# Database Schema

[Drizzle](https://orm.drizzle.team/) schema and relationships for the VAIT Discord Bot. The schema is defined in `src/shared/db/schema/schema.ts`.

## Models

### User

Core user model, keyed by Discord user ID.

| Field        | Type        | Description                   |
| ------------ | ----------- | ----------------------------- |
| `id`         | String (PK) | Discord user ID               |
| `reputation` | Int         | Reputation score (default: 0) |

**Indexes:** primary key on `id`, plus a btree on `reputation` for leaderboard ordering.

**Drizzle relations** (`relations.ts`): `reminders` (Reminder[]), `referralCodes` (ReferralCode[]). `ReputationLog`, `ReputationThreadAward` and `Birthday` link to `User` through foreign keys only, with no relational query builder relation defined.

### ReputationLog

Audit trail for reputation changes.

| Field        | Type        | Description                                                         |
| ------------ | ----------- | ------------------------------------------------------------------- |
| `id`         | String (PK) | Auto-generated CUID                                                 |
| `fromUserId` | String (FK) | User who initiated the change                                       |
| `toUserId`   | String (FK) | User whose reputation changed                                       |
| `operation`  | Json        | Operation details (increment/decrement/set), not null, default `{}` |
| `createdAt`  | DateTime    | `timestamp(3)` (default: now)                                       |

Both user foreign keys cascade on update and restrict on delete.

### ReputationThreadAward

Records successful `/rep give-thread` awards.

| Field       | Type            | Description                   |
| ----------- | --------------- | ----------------------------- |
| `threadId`  | String (PK)     | Discord thread ID             |
| `userId`    | String (PK, FK) | Discord ID of the giver       |
| `createdAt` | DateTime        | `timestamp(3)` (default: now) |

The composite primary key is `(threadId, userId)`. The user foreign key cascades on update and restricts on delete.

### ReferralCode

User-submitted referral codes.

| Field        | Type        | Description                                                  |
| ------------ | ----------- | ------------------------------------------------------------ |
| `id`         | String (PK) | Auto-generated CUID                                          |
| `service`    | String      | Service name (e.g. "Uber", "GoGet")                          |
| `code`       | String      | The referral code or link                                    |
| `expiryDate` | DateTime    | When the code expires (column `expiry_date`, `timestamp(3)`) |
| `guildId`    | String      | Discord server ID                                            |
| `userId`     | String (FK) | Owner's Discord user ID                                      |

The user foreign key cascades on update and restricts on delete.

**Indexes:** unique on `(guildId, userId, service)` (one code per user and service per server), plus `(guildId, service, expiryDate)` for lookups and cleanup and `(userId, guildId)` for a user's codes.

### Reminder

Scheduled reminders for users.

| Field         | Type        | Description                     |
| ------------- | ----------- | ------------------------------- |
| `id`          | String (PK) | Auto-generated CUID             |
| `userId`      | String (FK) | Owner's Discord user ID         |
| `onTimestamp` | Int         | Unix timestamp for when to fire |
| `message`     | String      | Reminder message content        |
| `guildId`     | String      | Discord server ID               |

**Indexes:** `(userId, guildId, onTimestamp)` for a user's reminders and `onTimestamp` for the broadcast scan. The user foreign key cascades on update and restricts on delete.

### Birthday

Member birthday registration scoped to a server.

| Field       | Type             | Description                                                                |
| ----------- | ---------------- | -------------------------------------------------------------------------- |
| `guildId`   | String (PK)      | Discord server ID                                                          |
| `userId`    | String (PK, FK)  | Owner's Discord user ID, references `User.id`                              |
| `day`       | Int              | Day of birth, 1–31                                                         |
| `month`     | Int              | Month of birth, 1–12                                                       |
| `birthYear` | Int?             | Private birth year, positive when supplied                                 |
| `showAge`   | Boolean          | Public age preference (default: false), requires a birth year when enabled |
| `updatedAt` | `timestamptz(3)` | Last registration change (default: now)                                    |

**Primary key:** `(guildId, userId)`. The user foreign key restricts deletion and cascades ID updates. The database checks field ranges and requires a birth year for age display. The command validates calendar dates. Age is calculated for each celebration.

### ServerChannelsSettings

Per-server configuration.

| Field                   | Type            | Description                                             |
| ----------------------- | --------------- | ------------------------------------------------------- |
| `guildId`               | String (unique) | Discord server ID                                       |
| `reminderChannel`       | String?         | Channel ID for reminder notifications                   |
| `honeypotChannel`       | String?         | Channel ID for the honeypot trap                        |
| `autobumpThreads`       | String[]        | Thread IDs to automatically bump (default: empty array) |
| `aocKey`                | String?         | Advent of Code session key                              |
| `aocLeaderboardId`      | String?         | Advent of Code leaderboard ID                           |
| `birthdayChannel`       | String?         | Announcement channel ID (null disables announcements)   |
| `birthdayProcessedDate` | Date?           | Last successfully processed Sydney calendar date        |

**Indexes:** unique on `guildId` and unique on `reminderChannel` (one server per reminder channel).

The additive [birthday migration](../../drizzle/20261216003237_birthday/migration.sql) creates `Birthday` and adds the two nullable birthday settings. See the [scheduled task guide](../tutorials/developers/06-scheduled-background-tasks.md#step-4-schedule-it) for deployment.

### AocLeaderboard

Cached Advent of Code leaderboard data.

| Field       | Type            | Description                 |
| ----------- | --------------- | --------------------------- |
| `guildId`   | String (unique) | Discord server ID           |
| `result`    | Json            | Cached leaderboard response |
| `updatedAt` | DateTime        | Last cache update time      |

**Indexes:** unique on `guildId`.

## Entity Relationship Diagram

```
User 1──* ReputationLog (fromUserId)
User 1──* ReputationLog (toUserId)
User 1──* ReputationThreadAward (userId)
User 1──* Reminder
User 1──* ReferralCode
User 1──* Birthday

ServerChannelsSettings (standalone, keyed by guildId)
AocLeaderboard (standalone, keyed by guildId)
```
