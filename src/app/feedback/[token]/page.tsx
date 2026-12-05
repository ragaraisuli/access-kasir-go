import { notFound } from "next/navigation";
import { PublicFeedbackForm } from "@/app/_components/public-feedback-form";
import { queryPublicFeedbackTenant } from "@/lib/voc-data";

export default async function PublicFeedbackPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tenant = await queryPublicFeedbackTenant(token);
  if (!tenant) {
    notFound();
  }

  return <PublicFeedbackForm token={token} storeName={tenant.name} />;
}
