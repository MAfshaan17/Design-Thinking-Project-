import { notFound } from "next/navigation";
import { Info } from "@/components/info";
export default async function Page({
  params,
}: {
  params: Promise<{ info: string }>;
}) {
  const { info } = await params;
  if (
    ![
      "how-it-works",
      "privacy",
      "accessibility",
      "guidelines",
      "about",
      "feedback",
    ].includes(info)
  )
    notFound();
  return <Info kind={info} />;
}
