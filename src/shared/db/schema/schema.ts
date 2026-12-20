import { createId } from '@paralleldrive/cuid2';
import { sql, type InferSelectModel } from 'drizzle-orm';
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const aocLeaderboard = pgTable(
  'AocLeaderboard',
  {
    guildId: text().notNull(),
    result: jsonb().notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [uniqueIndex('AocLeaderboard_guildId_key').using('btree', table.guildId.asc().nullsLast())]
);

export const referralCode = pgTable(
  'ReferralCode',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => createId()),
    service: text().notNull(),
    code: text().notNull(),
    expiryDate: timestamp('expiry_date', { precision: 3, mode: 'date' }).notNull(),
    guildId: text().notNull(),
    userId: text().notNull(),
  },
  (table) => [
    index('ReferralCode_guildId_service_expiry_date_idx').using(
      'btree',
      table.guildId.asc().nullsLast(),
      table.service.asc().nullsLast(),
      table.expiryDate.asc().nullsLast()
    ),
    index('ReferralCode_userId_guildId_idx').using('btree', table.userId.asc().nullsLast(), table.guildId.asc().nullsLast()),
    uniqueIndex('ReferralCode_guildId_userId_service_key').using(
      'btree',
      table.guildId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.service.asc().nullsLast()
    ),
    foreignKey({ columns: [table.userId], foreignColumns: [user.id], name: 'ReferralCode_userId_fkey' })
      .onUpdate('cascade')
      .onDelete('restrict'),
  ]
);

export const reminder = pgTable(
  'Reminder',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => createId()),
    userId: text().notNull(),
    onTimestamp: integer().notNull(),
    message: text().notNull(),
    guildId: text().notNull(),
  },
  (table) => [
    index('Reminder_userId_guildId_onTimestamp_idx').using(
      'btree',
      table.userId.asc().nullsLast(),
      table.guildId.asc().nullsLast(),
      table.onTimestamp.asc().nullsLast()
    ),
    index('Reminder_onTimestamp_idx').using('btree', table.onTimestamp.asc().nullsLast()),
    foreignKey({ columns: [table.userId], foreignColumns: [user.id], name: 'Reminder_userId_fkey' })
      .onUpdate('cascade')
      .onDelete('restrict'),
  ]
);

export const reputationLog = pgTable(
  'ReputationLog',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => createId()),
    fromUserId: text().notNull(),
    toUserId: text().notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    operation: jsonb().default({}).notNull(),
  },
  (table) => [
    foreignKey({ columns: [table.fromUserId], foreignColumns: [user.id], name: 'ReputationLog_fromUserId_fkey' })
      .onUpdate('cascade')
      .onDelete('restrict'),
    foreignKey({ columns: [table.toUserId], foreignColumns: [user.id], name: 'ReputationLog_toUserId_fkey' })
      .onUpdate('cascade')
      .onDelete('restrict'),
  ]
);

export const serverChannelsSettings = pgTable(
  'ServerChannelsSettings',
  {
    guildId: text().notNull(),
    reminderChannel: text(),
    autobumpThreads: text()
      .array()
      .default(sql`ARRAY[]::text[]`),
    aocKey: text(),
    aocLeaderboardId: text(),
    honeypotChannel: text(),
    birthdayChannel: text(),
    birthdayProcessedDate: date(),
  },
  (table) => [
    uniqueIndex('ServerChannelsSettings_guildId_key').using('btree', table.guildId.asc().nullsLast()),
    uniqueIndex('ServerChannelsSettings_reminderChannel_key').using('btree', table.reminderChannel.asc().nullsLast()),
  ]
);

export const user = pgTable(
  'User',
  {
    id: text().primaryKey().notNull(),
    reputation: integer().default(0).notNull(),
  },
  (table) => [index('User_reputation_idx').using('btree', table.reputation.asc().nullsLast())]
);

export const reputationThreadAward = pgTable(
  'ReputationThreadAward',
  {
    threadId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.threadId, table.userId] })]
);

export const birthday = pgTable(
  'Birthday',
  {
    guildId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    day: integer().notNull(),
    month: integer().notNull(),
    birthYear: integer(),
    showAge: boolean().notNull().default(false),
    updatedAt: timestamp({ precision: 3, withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    check('birthday_day_check', sql`${table.day} between 1 and 31`),
    check('birthday_month_check', sql`${table.month} between 1 and 12`),
    check('birthday_year_check', sql`${table.birthYear} is null or ${table.birthYear} > 0`),
    check('birthday_age_visibility_check', sql`not ${table.showAge} or ${table.birthYear} is not null`),
  ]
);

export type UserSelect = InferSelectModel<typeof user>;
export type ReputationLogSelect = InferSelectModel<typeof reputationLog>;
export type ReferralCodeSelect = InferSelectModel<typeof referralCode>;
export type ReminderSelect = InferSelectModel<typeof reminder>;
export type ServerChannelsSettingsSelect = InferSelectModel<typeof serverChannelsSettings>;
export type AocLeaderboardSelect = InferSelectModel<typeof aocLeaderboard>;
