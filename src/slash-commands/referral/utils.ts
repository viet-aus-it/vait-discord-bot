import { and, eq, lt } from 'drizzle-orm';

import { getDbClient } from '../../clients';
import { referralCode } from '../../clients/db/schema/schema';
import { getOrCreateUser } from '../reputation/utils';

export type CreateReferralInput = {
  userId: string;
  guildId: string;
  service: string;
  code: string;
  expiryDate: Date;
};
export async function createReferralCode({ userId, guildId, service, code, expiryDate }: CreateReferralInput) {
  const db = getDbClient();
  await getOrCreateUser(userId);
  const [row] = await db.insert(referralCode).values({ userId, guildId, service, code, expiryDate }).returning();
  return row;
}

export type FindExistingReferralCodeInput = {
  userId: string;
  guildId: string;
  service: string;
};
export async function findExistingReferralCode({ userId, guildId, service }: FindExistingReferralCodeInput) {
  const db = getDbClient();
  return db.query.referralCode.findFirst({ where: { userId, guildId, service } });
}

export type GetAllReferralCodesForServiceInput = {
  guildId: string;
  service: string;
};
export async function getAllReferralCodesForService({ guildId, service }: GetAllReferralCodesForServiceInput) {
  const db = getDbClient();
  return db.query.referralCode.findMany({
    where: { guildId, service, expiryDate: { gte: new Date() } },
  });
}

export async function cleanupExpiredCode() {
  const db = getDbClient();
  const currentDate = new Date();
  return db.delete(referralCode).where(lt(referralCode.expiryDate, currentDate));
}

export type GetUserReferralCodesInput = {
  userId: string;
  guildId: string;
};
export async function getUserReferralCodes({ userId, guildId }: GetUserReferralCodesInput) {
  const db = getDbClient();
  return db.query.referralCode.findMany({
    where: { userId, guildId, expiryDate: { gte: new Date() } },
    orderBy: { service: 'asc' },
  });
}

export type UpdateReferralCodeInput = {
  service: string;
  userId: string;
  guildId: string;
  code?: string;
  expiryDate?: Date;
};
export async function updateReferralCode({ service, userId, guildId, code, expiryDate }: UpdateReferralCodeInput) {
  const db = getDbClient();
  const result = await db
    .update(referralCode)
    .set({
      ...(code && { code }),
      ...(expiryDate && { expiryDate }),
    })
    .where(and(eq(referralCode.service, service), eq(referralCode.userId, userId), eq(referralCode.guildId, guildId)));

  return { count: result.rowCount ?? 0 };
}

export type DeleteReferralCodeInput = {
  service: string;
  userId: string;
  guildId: string;
};
export async function deleteReferralCode({ service, userId, guildId }: DeleteReferralCodeInput) {
  const db = getDbClient();
  const result = await db
    .delete(referralCode)
    .where(and(eq(referralCode.service, service), eq(referralCode.userId, userId), eq(referralCode.guildId, guildId)));

  return { count: result.rowCount ?? 0 };
}
