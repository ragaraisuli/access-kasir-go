import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PublicFeedbackForm } from "@/app/_components/public-feedback-form";
import { queryPublicFeedbackTenant } from "@/lib/voc-data";

type PublicFeedbackPageProps = {
  params: Promise<{ token: string }>;
};

export default function PublicFeedbackPage({
  params,
}: PublicFeedbackPageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat formulir kritik dan saran...</p>
        </main>
      }
    >
      <PublicFeedbackContent params={params} />
    </Suspense>
  );
}

async function PublicFeedbackContent({ params }: PublicFeedbackPageProps) {
  const { token } = await params;
  const tenant = await queryPublicFeedbackTenant(token);
  if (!tenant) {
    notFound();
  }

  return <PublicFeedbackForm token={token} storeName={tenant.name} />;
}
