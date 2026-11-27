import { Metadata } from 'next';
import Navbar from '../../../../components/layout/Navbar';
import Footer from '../../../../components/layout/Footer';
import CartDrawer from '../../../../components/ui/CartDrawer';
import CollectionPageClient from './CollectionPageClient';
import { fetchServerApi } from '../../../../lib/serverApi';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const name = slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return {
    title: `${name} – ENGRAVIA LABS`,
    description: `Shop our premium ${name} collection. Handcrafted luxury stone engravings from Rajasthan.`,
    alternates: { canonical: `https://engravialabs.com/collection/${slug}` },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params;
  const initialData = await fetchServerApi(`/products?slug=${encodeURIComponent(slug)}&sort=-createdAt&page=1&limit=12`, 60);

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#0D0D0D] pt-20">
        <CollectionPageClient slug={slug} initialData={initialData ?? undefined} />
      </main>
      <Footer />
      <CartDrawer />
    </>
  );
}
