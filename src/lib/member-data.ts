import "server-only";

import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { members, tenants } from "@/db/schema";
import type {
  MemberFilters,
  MemberListData,
} from "@/lib/member-types";
import type { StoreRole } from "@/lib/session";

const PAGE_SIZE = 50;

export async function queryMemberList(
  tenantId: number,
  role: StoreRole,
  filters: MemberFilters
): Promise<MemberListData> {
  const conditions = [eq(members.tenantId, tenantId)];

  if (filters.status === "active") {
    conditions.push(eq(members.isActive, true));
  } else if (filters.status === "inactive") {
    conditions.push(eq(members.isActive, false));
  }

  if (filters.search) {
    conditions.push(
      or(
        ilike(members.name, `%${filters.search}%`),
        ilike(members.phone, `%${filters.search}%`)
      )!
    );
  }

  const [rows, settingsRows] = await Promise.all([
    db
      .select({
        id: members.id,
        name: members.name,
        phone: members.phone,
        totalPoints: members.totalPoints,
        isActive: members.isActive,
        joinedAt: members.joinedAt,
      })
      .from(members)
      .where(and(...conditions))
      .orderBy(asc(members.name), asc(members.id))
      .limit(PAGE_SIZE + 1)
      .offset((filters.page - 1) * PAGE_SIZE),
    role === "owner"
      ? db
          .select({
            pointsPerAmount: tenants.pointsPerAmount,
            pointsEarned: tenants.pointsEarned,
            pointValueRupiah: tenants.pointValueRupiah,
          })
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1)
      : Promise.resolve(null),
  ]);

  const hasMore = rows.length > PAGE_SIZE;
  const settings = settingsRows?.[0] ?? null;

  return {
    members: rows.slice(0, PAGE_SIZE).map((member) => ({
      ...member,
      joinedAt: member.joinedAt.toISOString(),
    })),
    hasMore,
    page: filters.page,
    pointSettings: settings,
  };
}
