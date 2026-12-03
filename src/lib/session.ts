import "server-only";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { storeMemberships, storeRoleEnum } from "@/db/schema";
import { auth } from "@/lib/auth";

export type StoreRole = (typeof storeRoleEnum.enumValues)[number];

export type StoreSessionContext = {
  userId: string;
  tenantId: number;
  role: StoreRole;
  name: string;
};

export async function getStoreSessionContext(): Promise<StoreSessionContext | null> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  const memberships = await db
    .select({
      tenantId: storeMemberships.tenantId,
      role: storeMemberships.role,
      name: storeMemberships.name,
    })
    .from(storeMemberships)
    .where(
      and(
        eq(storeMemberships.userId, session.user.id),
        eq(storeMemberships.isActive, true)
      )
    )
    .limit(2);

  if (memberships.length !== 1) {
    throw new Error(
      memberships.length === 0
        ? "Authenticated user has no active store membership"
        : "User belongs to multiple active stores; select an active store first"
    );
  }

  const [membership] = memberships;

  return {
    userId: session.user.id,
    tenantId: membership.tenantId,
    role: membership.role,
    name: membership.name,
  };
}

export async function requireStoreSession(): Promise<StoreSessionContext> {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    throw new Error("Authentication required");
  }

  return storeSession;
}

export async function requireOwnerSession(): Promise<StoreSessionContext> {
  const storeSession = await requireStoreSession();

  if (storeSession.role !== "owner") {
    throw new Error("Owner access required");
  }

  return storeSession;
}
