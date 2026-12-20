import { redirect } from "next/navigation";

export default async function RegisterRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  const { examId } = await searchParams;
  if (examId) {
    redirect(`/signup?examId=${encodeURIComponent(examId)}`);
  }
  redirect("/signup");
}
