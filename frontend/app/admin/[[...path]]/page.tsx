import { AdminPortal } from "@/components/admin/portal";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path } = await params;
  return <AdminPortal path={path ?? ["dashboard"]} />;
}
