# Database Schema

[Drizzle](https://orm.drizzle.team/) schema and relationships for the VAIT Discord Bot. The schema is defined in `src/clients/db/schema/schema.ts`.

## Models

### User

Core user model, keyed by Discord user ID.

| Field        | Type        | Description                   |
| ------------ | ----------- | ----------------------------- |
| `id`         | String (PK) | Discord user ID               |
| `reputation` | Int         | Reputation score (default: 0) |

**Relations:** `thankTo` (ReputationLog[]), `thankBy` (ReputationLog[]), `reminders` (Reminder[]), `referralCodes` (ReferralCode[])

### ReputationLog

Audit trail for reputation changes.

| Field        | Type        | Description                                 |
| ------------ | ----------- | ------------------------------------------- |
| `id`         | String (PK) | Auto-generated CUID                         |
| `fromUserId` | String (FK) | User who initiated the change               |
| `toUserId`   | String (FK) | User whose reputation changed               |
| `operation`  | Json        | Operation details (increment/decrement/set) |
| `createdAt`  | DateTime    | Timestamp (default: now)                    |

### ReferralCode

User-submitted referral codes.

| Field        | Type        | Description                         |
| ------------ | ----------- | ----------------------------------- |
| `id`         | String (PK) | Auto-generated CUID                 |
| `service`    | String      | Service name (e.g. "Uber", "GoGet") |
| `code`       | String      | The referral code or link           |
| `expiryDate` | DateTime    | When the code expires               |
| `guildId`    | String      | Discord server ID                   |
| `userId`     | String (FK) | Owner's Discord user ID             |

### Reminder

Scheduled reminders for users.

| Field         | Type        | Description                     |
| ------------- | ----------- | ------------------------------- |
| `id`          | String (PK) | Auto-generated CUID             |
| `userId`      | String (FK) | Owner's Discord user ID         |
| `onTimestamp` | Int         | Unix timestamp for when to fire |
| `message`     | String      | Reminder message content        |
| `guildId`     | String      | Discord server ID               |

**Indexes:** `id`, `userId`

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

**Primary key:** `(guildId, userId)`. Age is calculated for each celebration.

### ServerChannelsSettings

Per-server configuration.

| Field                   | Type            | Description                                           |
| ----------------------- | --------------- | ----------------------------------------------------- |
| `guildId`               | String (unique) | Discord server ID                                     |
| `reminderChannel`       | String?         | Channel ID for reminder notifications                 |
| `honeypotChannel`       | String?         | Channel ID for the honeypot trap                      |
| `autobumpThreads`       | String[]        | Thread IDs to automatically bump                      |
| `aocKey`                | String?         | Advent of Code session key                            |
| `aocLeaderboardId`      | String?         | Advent of Code leaderboard ID                         |
| `birthdayChannel`       | String?         | Announcement channel ID (null disables announcements) |
| `birthdayLanguage`      | String          | Announcement language, `en` (default) or `vi`         |
| `birthdayProcessedDate` | Date?           | Last processed Sydney calendar date                   |

### AocLeaderboard

Cached Advent of Code leaderboard data.

| Field       | Type            | Description                 |
| ----------- | --------------- | --------------------------- |
| `guildId`   | String (unique) | Discord server ID           |
| `result`    | Json            | Cached leaderboard response |
| `updatedAt` | DateTime        | Last cache update time      |

## Entity Relationship Diagram

```
User 1──* ReputationLog (fromUserId)
User 1──* ReputationLog (toUserId)
User 1──* Reminder
User 1──* ReferralCode
User 1──* Birthday

ServerChannelsSettings (standalone, keyed by guildId)
AocLeaderboard (standalone, keyed by guildId)
```
