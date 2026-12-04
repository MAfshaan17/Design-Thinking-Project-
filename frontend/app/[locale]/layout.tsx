import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import en from "@/messages/en.json";
import kn from "@/messages/kn.json";
import { PublicShell } from "@/components/layout/public-shell";
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!["en", "kn"].includes(locale)) notFound();
  setRequestLocale(locale);
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Kolkata"
      messages={locale === "kn" ? kn : en}
    >
      <PublicShell>{children}</PublicShell>
    </NextIntlClientProvider>
  );
}
