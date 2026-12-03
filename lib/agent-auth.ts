import { currentUser } from "@clerk/nextjs/server";

export interface AgentUserContext {
  userId: string;
  admin: string;
  email: string;
  fullname: string;
}

export interface ClerkLikeUser {
  id: string;
  fullName?: string | null;
  username?: string | null;
  primaryEmailAddress?: { emailAddress?: string | null } | null;
  emailAddresses?: Array<{ emailAddress?: string | null }>;
}

/**
 * Derives a consistent admin identity matching Dashboard / Collection Form / Embed routes.
 */
export function deriveAdminIdentity(user: ClerkLikeUser): AgentUserContext {
  const email =
    user.primaryEmailAddress?.emailAddress ||
    user.emailAddresses?.[0]?.emailAddress ||
    "";
  const admin = user.fullName || user.username || email || user.id;
  const fullname =
    user.fullName ||
    user.username ||
    (email ? email.split("@")[0] : "User");

  return {
    userId: user.id,
    admin,
    email,
    fullname,
  };
}

/**
 * Resolves the currently signed-in user from Clerk on the server.
 * Returns null if the request is unauthenticated.
 */
export async function getVerifiedAgentUser(): Promise<AgentUserContext | null> {
  const user = await currentUser();
  if (!user) return null;
  return deriveAdminIdentity(user);
}
