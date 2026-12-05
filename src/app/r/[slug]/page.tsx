import { notFound } from 'next/navigation';
import { OUTLETS, outletBySlug } from '../../../domain/outlets';
import { ClientApp } from '../../../ui/ClientApp';

/** /r/<restaurant>: that restaurant's register, kitchen, orders, shift and menu (hash routes #/register, …). */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!outletBySlug(slug)) notFound();
  return <ClientApp outlet={slug} />;
}

export function generateStaticParams() {
  return OUTLETS.map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const o = outletBySlug((await params).slug);
  return { title: o ? `${o.name} · Counter Demo` : 'Counter Demo' };
}
