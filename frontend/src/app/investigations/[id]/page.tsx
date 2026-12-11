import { redirect } from 'next/navigation';

export default async function RedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/reports/case-reports?case_id=${encodeURIComponent(id)}`);
}
