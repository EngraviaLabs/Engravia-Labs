'use client';
import { useParams } from 'next/navigation';
import AdminShell from '../../../components/AdminShell';
import ProductForm from '../../../components/ProductForm';

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  return (
    <AdminShell>
      <ProductForm productId={params.id} />
    </AdminShell>
  );
}
