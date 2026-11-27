import { Metadata } from 'next';
import { cache } from 'react';
import Navbar from '../../../../components/layout/Navbar';
import Footer from '../../../../components/layout/Footer';
import CartDrawer from '../../../../components/ui/CartDrawer';
import ProductPageClient from './ProductPageClient';
import { fetchServerApi } from '../../../../lib/serverApi';

type Props = { params: Promise<{ slug: string }> };

const getProductBySlugServer = cache(async (slug: string) => {
  const data = await fetchServerApi<{ product?: any }>(`/products/${slug}`, 60);
  return data?.product ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlugServer(slug);
  if (!product) return { title: 'Product – ENGRAVIA LABS' };
  return {
    title: product.seo?.metaTitle || `${product.name} – ENGRAVIA LABS`,
    description: product.seo?.metaDescription || product.shortDescription || product.description?.slice(0, 160),
    alternates: { canonical: `https://engravialabs.com/product/${slug}` },
    openGraph: {
      title: product.name,
      description: product.shortDescription,
      images: product.images?.[0] ? [{ url: product.images[0].url, alt: product.name }] : [],
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProductBySlugServer(slug);

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#0D0D0D] pt-20">
        <ProductPageClient slug={slug} initialProduct={product ?? undefined} />
      </main>
      <Footer />
      <CartDrawer />
    </>
  );
}
