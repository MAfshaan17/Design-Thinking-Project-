import { IssueDetail } from "@/components/issues/explore";
export default async function Page({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = await params;
  return <IssueDetail publicId={publicId} />;
}
