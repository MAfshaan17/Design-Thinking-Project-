import { redirect } from "next/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const query = await searchParams;
  redirect(
    "/en/report" +
      (query.location ? "?location=" + encodeURIComponent(query.location) : ""),
  );
}
