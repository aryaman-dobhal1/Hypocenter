import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadArchive } from "@/lib/archive/load";
import { Investigation } from "@/components/archive/investigation";

export async function generateStaticParams() {
  return (await loadArchive()).map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = (await loadArchive()).find((e) => e.slug === slug);
  if (!item) return {};
  const year = new Date(item.record.usgs.time).getUTCFullYear();
  return { title: `${item.name}, ${year}`, description: item.significance };
}

export default async function InvestigationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const items = await loadArchive();
  const i = items.findIndex((e) => e.slug === slug);
  if (i < 0) notFound();
  return <Investigation item={items[i]} prev={items[i - 1] ?? null} next={items[i + 1] ?? null} />;
}
