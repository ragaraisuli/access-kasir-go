This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Product and store image storage

Product photos and store logos are stored in Vercel Blob. Create a Blob store
and set its `BLOB_READ_WRITE_TOKEN` in `.env.local` for local development and
in the deployment environment. Image uploads are unavailable until this token
is set. Store logos are resized to a maximum 512 px edge and 1 MB before upload.

## POS, receivables, membership, and promotions database schema

POS checkout stores the cash received and change alongside each transaction.
Debt payment records store their payment method and an idempotency key so
settlements remain auditable and retries cannot apply a payment twice.
Membership checkout stores promo and point discounts, member/promo references,
and point-ledger entries atomically with the transaction. VOC stores a unique
public feedback token per store and owner-managed status and follow-up notes.
After applying schema changes, sync the database with `npx drizzle-kit push`
using the intended `DATABASE_URL`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
