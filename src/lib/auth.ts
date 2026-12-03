import "server-only";

import { config } from "dotenv";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { Resend } from "resend";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/db/schema";
import { db } from "@/db";

config({ path: ".env.local" });

const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL;

if (!secret) {
  throw new Error("BETTER_AUTH_SECRET must be set in .env.local");
}

if (!baseURL) {
  throw new Error("BETTER_AUTH_URL must be set in .env.local");
}

export const auth = betterAuth({
  appName: "Access Kasir Go",
  baseURL,
  secret,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: authUsers,
      session: authSessions,
      account: authAccounts,
      verification: authVerifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      const apiKey = process.env.RESEND_API_KEY;
      const from = process.env.RESEND_FROM_EMAIL;

      if (!apiKey || !from) {
        console.warn(
          "[auth] Password reset email not sent: Resend configuration is missing."
        );
        throw new Error("Password reset email delivery is unavailable");
      }

      try {
        const { error } = await new Resend(apiKey).emails.send({
          from,
          to: user.email,
          subject: "Reset password Access Kasir Go",
          text: `Gunakan tautan berikut untuk membuat password baru. Tautan berlaku selama satu jam:\n\n${url}\n\nJika Anda tidak meminta reset password, abaikan email ini.`,
        });

        if (error) {
          throw new Error("Password reset email delivery failed");
        }
      } catch {
        console.warn("[auth] Password reset email delivery failed.");
        throw new Error("Password reset email delivery failed");
      }
    },
  },
});
