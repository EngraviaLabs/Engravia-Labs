'use client';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import api from '../lib/api';
import { getImageUrl } from '../lib/utils';
import toast from 'react-hot-toast';

interface CustomField {
  name: string;
  type: string;
  label: string;
  placeholder?: string;
  options?: string[];
  required: boolean;
  maxLength?: number;
}

interface SpecificationItem {
  key: string;
  value: string;
}

interface Props {
  productId?: string;
}

const PRESET_COLORS: { label: string; hex: string }[] = [
  { label: 'Gold', hex: '#D4AF37' },
  { label: 'Silver', hex: '#C0C0C0' },
  { label: 'Rose Gold', hex: '#E0BFB8' },
  { label: 'White', hex: '#F5F5F5' },
  { label: 'Black', hex: '#1A1A1A' },
  { label: 'Copper', hex: '#B87333' },
  { label: 'Bronze', hex: '#CD7F32' },
];

const PRESET_SPECS = [
  'Material',
  'Thickness',
  'Finish',
  'Engraving Depth',
  'Weather Resistance',
  'Mounting',
  'Processing Time',
];

function parseColorOption(opt: string): { label: string; hex: string } {
  const trimmed = (opt || '').trim();
  if (trimmed.includes('|')) {
    const [label, hex] = trimmed.split('|');
    return { label: label.trim(), hex: hex?.trim() || '#D4AF37' };
  }
  const found = PRESET_COLORS.find(c => c.label.toLowerCase() === trimmed.toLowerCase());
  return { label: trimmed, hex: found?.hex || '#D4AF37' };
}

function normalizeStringList(raw: any): string[] {
  const result: string[] = [];
  const walk = (item: any) => {
    if (Array.isArray(item)) {
      item.forEach(walk);
    } else if (typeof item === 'string') {
      const trimmed = item.trim();
      if (!trimmed) return;
      if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
        try {
          walk(JSON.parse(trimmed));
          return;
        } catch {}
      }
      result.push(trimmed);
    }
  };
  walk(raw);
  return result;
}

function slugifyFieldName(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export default function ProductForm({ productId }: Props) {
  const router = useRouter();
  const isEdit = !!productId;
  const [loading, setLoading] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<any[]>([]);

  const { data: categories = [] } = useQuery({
    queryKey: ['admin-categories-all'],
    queryFn: async () => (await api.get('/categories/admin/all')).data.categories,
  });

  const [form, setForm] = useState({
    name: '', category: '', description: '', shortDescription: '',
    price: '', salePrice: '', stock: '0', material: '', colors: '', sizes: '',
    isFeatured: false, isBestSeller: false, isCustomizable: false,
    features: '', tags: '',
  });
  const [specifications, setSpecifications] = useState<SpecificationItem[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [colorDrafts, setColorDrafts] = useState<Record<number, { label: string; hex: string }>>({});
  const [selectOptionDrafts, setSelectOptionDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    if (isEdit && productId) {
      api.get(`/products/admin/${productId}`).then(({ data }) => {
        const p = data.product;
        if (p) {
          setForm({
            name: p.name || '',
            category: p.category?._id || p.category || '',
            description: p.description || '',
            shortDescription: p.shortDescription || '',
            price: String(p.price ?? ''),
            salePrice: p.salePrice ? String(p.salePrice) : '',
            stock: String(p.stock ?? 0),
            material: normalizeStringList(p.material).join(', '),
            colors: normalizeStringList(p.colors).join(', '),
            sizes: normalizeStringList(p.sizes).join(', '),
            isFeatured: Boolean(p.isFeatured),
            isBestSeller: Boolean(p.isBestSeller),
            isCustomizable: Boolean(p.isCustomizable),
            features: (p.features || []).join('\n'),
            tags: (p.tags || []).join(', '),
          });
          setSpecifications(Array.isArray(p.specifications) ? p.specifications : []);
          setCustomFields(Array.isArray(p.customizationFields) ? p.customizationFields : []);
          setExistingImages(Array.isArray(p.images) ? p.images : []);
        }
      }).catch(() => {
        toast.error('Failed to load product details');
      });
    }
  }, [isEdit, productId]);

  const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value }));
  };

  // Specifications handlers
  const addSpecification = (presetKey = '') => {
    setSpecifications(s => [...s, { key: presetKey, value: '' }]);
  };
  const updateSpecification = (i: number, field: 'key' | 'value', val: string) => {
    setSpecifications(s => s.map((item, idx) => (idx === i ? { ...item, [field]: val } : item)));
  };
  const removeSpecification = (i: number) => {
    setSpecifications(s => s.filter((_, idx) => idx !== i));
  };

  // Customization field handlers
  const addCustomField = (preset?: Partial<CustomField>) => {
    setCustomFields(f => [
      ...f,
      {
        name: preset?.name || '',
        type: preset?.type || 'text',
        label: preset?.label || '',
        placeholder: preset?.placeholder || '',
        options: preset?.options || [],
        required: preset?.required ?? false,
        maxLength: preset?.maxLength,
      },
    ]);
  };
  const updateCustomField = (i: number, key: keyof CustomField, value: any) => {
    setCustomFields(f => f.map((cf, idx) => (idx === i ? { ...cf, [key]: value } : cf)));
  };
  const removeCustomField = (i: number) => setCustomFields(f => f.filter((_, idx) => idx !== i));

  const addColorOption = (fieldIdx: number, label: string, hex: string) => {
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      toast.error('Enter a color name');
      return;
    }
    const serialized = `${cleanLabel}|${hex}`;
    setCustomFields(prev =>
      prev.map((cf, idx) => {
        if (idx !== fieldIdx) return cf;
        const current = cf.options || [];
        const exists = current.some(opt => parseColorOption(opt).label.toLowerCase() === cleanLabel.toLowerCase());
        if (exists) {
          toast.error(`Color "${cleanLabel}" is already added`);
          return cf;
        }
        return { ...cf, options: [...current, serialized] };
      })
    );
    setColorDrafts(d => ({ ...d, [fieldIdx]: { label: '', hex } }));
  };

  const togglePresetColor = (fieldIdx: number, preset: { label: string; hex: string }) => {
    setCustomFields(prev =>
      prev.map((cf, idx) => {
        if (idx !== fieldIdx) return cf;
        const current = cf.options || [];
        const exists = current.some(opt => parseColorOption(opt).label.toLowerCase() === preset.label.toLowerCase());
        if (exists) {
          return {
            ...cf,
            options: current.filter(opt => parseColorOption(opt).label.toLowerCase() !== preset.label.toLowerCase()),
          };
        }
        return { ...cf, options: [...current, `${preset.label}|${preset.hex}`] };
      })
    );
  };

  const removeFieldOption = (fieldIdx: number, optIdx: number) => {
    setCustomFields(prev =>
      prev.map((cf, idx) =>
        idx === fieldIdx ? { ...cf, options: (cf.options || []).filter((_, j) => j !== optIdx) } : cf
      )
    );
  };

  const addSelectOption = (fieldIdx: number, raw: string) => {
    const items = raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (!items.length) return;
    setCustomFields(prev =>
      prev.map((cf, idx) => {
        if (idx !== fieldIdx) return cf;
        const current = cf.options || [];
        const merged = [...current];
        items.forEach(item => {
          if (!merged.some(m => m.toLowerCase() === item.toLowerCase())) {
            merged.push(item);
          }
        });
        return { ...cf, options: merged };
      })
    );
    setSelectOptionDrafts(d => ({ ...d, [fieldIdx]: '' }));
  };

  const removeExistingImage = async (publicId: string) => {
    if (!productId) return;
    try {
      await api.delete(`/products/${productId}/image`, { data: { publicId } });
      setExistingImages(imgs => imgs.filter(img => img.publicId !== publicId));
      toast.success('Image removed');
    } catch { toast.error('Failed to remove image'); }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedCustomFields = customFields
      .map(f => ({
        ...f,
        label: f.label.trim(),
        name: f.name.trim() || slugifyFieldName(f.label),
        options: (f.options || []).filter(Boolean),
      }))
      .filter(f => f.name && f.label);

    const emptyChoiceField = normalizedCustomFields.find(
      f => (f.type === 'color' || f.type === 'select') && (!f.options || f.options.length === 0)
    );
    if (emptyChoiceField) {
      toast.error(`Please add at least one option for "${emptyChoiceField.label}"`);
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('category', form.category);
      fd.append('description', form.description);
      fd.append('shortDescription', form.shortDescription);
      fd.append('price', form.price);
      if (form.salePrice) fd.append('salePrice', form.salePrice);
      fd.append('stock', form.stock);
      fd.append('isFeatured', String(form.isFeatured));
      fd.append('isBestSeller', String(form.isBestSeller));
      fd.append('isCustomizable', String(form.isCustomizable || normalizedCustomFields.length > 0));
      fd.append('material', JSON.stringify(form.material.split(',').map(s => s.trim()).filter(Boolean)));
      fd.append('colors', JSON.stringify(form.colors.split(',').map(s => s.trim()).filter(Boolean)));
      fd.append('sizes', JSON.stringify(form.sizes.split(',').map(s => s.trim()).filter(Boolean)));
      fd.append('features', JSON.stringify(form.features.split('\n').map(s => s.trim()).filter(Boolean)));
      fd.append('tags', JSON.stringify(form.tags.split(',').map(s => s.trim()).filter(Boolean)));
      fd.append(
        'specifications',
        JSON.stringify(
          specifications
            .map(s => ({ key: s.key.trim(), value: s.value.trim() }))
            .filter(s => s.key && s.value)
        )
      );
      fd.append('customizationFields', JSON.stringify(normalizedCustomFields));
      imageFiles.forEach(file => fd.append('images', file));

      if (isEdit) {
        await api.put(`/products/${productId}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success('Product updated');
      } else {
        await api.post('/products', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success('Product created');
      }
      router.push('/products');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save product');
    } finally { setLoading(false); }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6 max-w-4xl">
      {/* Basic Info */}
      <div className="bg-[#1A1A1A] border border-[rgba(212,175,55,0.1)] p-6">
        <div className="font-cinzel text-[15px] font-semibold text-white mb-5">Basic Information</div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="label-field">Product Name *</label>
            <input name="name" value={form.name} onChange={onChange} className="input-field" placeholder="Premium Black Marble Name Plate" required />
          </div>
          <div>
            <label className="label-field">Category *</label>
            <select name="category" value={form.category} onChange={onChange} className="input-field" required>
              <option value="">Select category</option>
              {categories.map((c: any) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-field">Stock Quantity</label>
            <input name="stock" type="number" value={form.stock} onChange={onChange} className="input-field" />
          </div>
          <div>
            <label className="label-field">Price (₹) *</label>
            <input name="price" type="number" value={form.price} onChange={onChange} className="input-field" required />
          </div>
          <div>
            <label className="label-field">Sale Price (₹)</label>
            <input name="salePrice" type="number" value={form.salePrice} onChange={onChange} className="input-field" placeholder="Optional discount price" />
          </div>
          <div className="md:col-span-2">
            <label className="label-field">Short Description</label>
            <input name="shortDescription" value={form.shortDescription} onChange={onChange} className="input-field" placeholder="One-line summary for listings" />
          </div>
          <div className="md:col-span-2">
            <label className="label-field">Full Description *</label>
            <textarea
              name="description"
              value={form.description}
              onChange={onChange}
              className="input-field resize-y min-h-[150px] leading-relaxed"
              placeholder="Write detailed product description...&#10;Press Enter for new lines or double Enter for new paragraphs."
              required
            />
            <div className="text-[11px] text-[rgba(255,255,255,0.35)] mt-1.5">
              Supports line breaks and paragraphs — press Enter as needed.
            </div>
          </div>
        </div>
      </div>

      {/* Attributes */}
      <div className="bg-[#1A1A1A] border border-[rgba(212,175,55,0.1)] p-6">
        <div className="font-cinzel text-[15px] font-semibold text-white mb-5">Attributes</div>
        <div className="grid md:grid-cols-3 gap-4 mb-4">
          <div><label className="label-field">Material (comma-separated)</label><input name="material" value={form.material} onChange={onChange} className="input-field" placeholder="Black Marble, Granite" /></div>
          <div><label className="label-field">Colors (comma-separated)</label><input name="colors" value={form.colors} onChange={onChange} className="input-field" placeholder="Gold, Silver" /></div>
          <div><label className="label-field">Sizes (comma-separated)</label><input name="sizes" value={form.sizes} onChange={onChange} className="input-field" placeholder='12x6, 18x10' /></div>
        </div>
        <div className="mb-4">
          <label className="label-field">Features (one per line)</label>
          <textarea name="features" value={form.features} onChange={onChange} className="input-field resize-y min-h-[96px]" placeholder="Weather-resistant&#10;Lifetime guarantee" />
        </div>
        <div>
          <label className="label-field">Tags (comma-separated, for search/SEO)</label>
          <input name="tags" value={form.tags} onChange={onChange} className="input-field" placeholder="luxury, name plate, marble" />
        </div>
        <div className="flex flex-wrap gap-6 mt-5 pt-5 border-t border-[rgba(212,175,55,0.08)]">
          <label className="flex items-center gap-2 text-[13px] text-[rgba(255,255,255,0.7)]"><input type="checkbox" name="isFeatured" checked={form.isFeatured} onChange={onChange} className="accent-[#D4AF37]" />Featured Product</label>
          <label className="flex items-center gap-2 text-[13px] text-[rgba(255,255,255,0.7)]"><input type="checkbox" name="isBestSeller" checked={form.isBestSeller} onChange={onChange} className="accent-[#D4AF37]" />Best Seller</label>
          <label className="flex items-center gap-2 text-[13px] text-[rgba(255,255,255,0.7)]"><input type="checkbox" name="isCustomizable" checked={form.isCustomizable} onChange={onChange} className="accent-[#D4AF37]" />Customizable</label>
        </div>
      </div>

      {/* Product Specifications */}
      <div className="bg-[#1A1A1A] border border-[rgba(212,175,55,0.1)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="font-cinzel text-[15px] font-semibold text-white">Product Specifications</div>
            <div className="text-[11px] text-[rgba(255,255,255,0.4)] mt-0.5">Shown in the Specifications tab on the product page.</div>
          </div>
          <button type="button" onClick={() => addSpecification()} className="btn-outline text-[10px] py-1.5 px-3">+ Add Specification</button>
        </div>

        {/* Quick-add preset spec pills */}
        <div className="flex flex-wrap gap-2 mb-4">
          {PRESET_SPECS.map(preset => (
            <button
              key={preset}
              type="button"
              onClick={() => addSpecification(preset)}
              className="text-[10px] px-2.5 py-1 border border-[rgba(212,175,55,0.2)] text-[rgba(212,175,55,0.75)] hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors"
            >
              + {preset}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {specifications.map((spec, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center bg-[#0D0D0D] p-3 border border-[rgba(212,175,55,0.08)]">
              <input
                value={spec.key}
                onChange={e => updateSpecification(i, 'key', e.target.value)}
                placeholder="Specification Name (e.g. Material)"
                className="input-field col-span-5 text-[12px]"
              />
              <input
                value={spec.value}
                onChange={e => updateSpecification(i, 'value', e.target.value)}
                placeholder="Value (e.g. Grade-A Black Rajasthan Marble)"
                className="input-field col-span-6 text-[12px]"
              />
              <button
                type="button"
                onClick={() => removeSpecification(i)}
                className="col-span-1 text-red-400/70 hover:text-red-400 text-sm text-center"
                aria-label="Remove specification"
              >
                ✕
              </button>
            </div>
          ))}
          {specifications.length === 0 && (
            <div className="text-[12px] text-[rgba(255,255,255,0.3)] text-center py-4">
              No specifications added yet. Click &ldquo;+ Add Specification&rdquo; or pick a preset above.
            </div>
          )}
        </div>
      </div>

      {/* Customization Fields */}
      <div className="bg-[#1A1A1A] border border-[rgba(212,175,55,0.1)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <div className="font-cinzel text-[15px] font-semibold text-white">Customization Fields</div>
            <div className="text-[11px] text-[rgba(255,255,255,0.4)] mt-0.5">Add text inputs, dropdowns, or selectable colour swatches for customers.</div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => addCustomField({ name: 'engraving_color', label: 'Engraving Color', type: 'color', options: ['Gold|#D4AF37', 'Silver|#C0C0C0'], required: true })}
              className="btn-outline text-[10px] py-1.5 px-3"
            >
              + Add Colour Field
            </button>
            <button type="button" onClick={() => addCustomField()} className="btn-outline text-[10px] py-1.5 px-3">+ Add Field</button>
          </div>
        </div>
        <div className="space-y-4">
          {customFields.map((field, i) => {
            const draftColor = colorDrafts[i] || { label: '', hex: '#D4AF37' };
            const draftSelect = selectOptionDrafts[i] || '';

            return (
              <div key={i} className="bg-[#0D0D0D] p-4 border border-[rgba(212,175,55,0.12)] space-y-3">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={field.label}
                    onChange={e => updateCustomField(i, 'label', e.target.value)}
                    placeholder="Display Label (e.g. Engraving Color)"
                    className="input-field col-span-4 text-[12px]"
                  />
                  <input
                    value={field.name}
                    onChange={e => updateCustomField(i, 'name', e.target.value)}
                    placeholder="field_name (auto if blank)"
                    className="input-field col-span-3 text-[12px]"
                  />
                  <select
                    value={field.type}
                    onChange={e => updateCustomField(i, 'type', e.target.value)}
                    className="input-field col-span-2 text-[12px]"
                  >
                    {['text', 'color', 'select', 'textarea', 'upload', 'number'].map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <label className="col-span-2 flex items-center gap-1.5 text-[11px] text-[rgba(255,255,255,0.6)]">
                    <input
                      type="checkbox"
                      checked={field.required}
                      onChange={e => updateCustomField(i, 'required', e.target.checked)}
                      className="accent-[#D4AF37]"
                    />
                    Required
                  </label>
                  <button
                    type="button"
                    onClick={() => removeCustomField(i)}
                    className="col-span-1 text-red-400/70 hover:text-red-400 text-sm text-center"
                    aria-label="Remove customization field"
                  >
                    ✕
                  </button>
                </div>

                {/* Color options builder */}
                {field.type === 'color' && (
                  <div className="pt-3 border-t border-[rgba(212,175,55,0.08)] space-y-3">
                    <div className="text-[10px] text-[#D4AF37] tracking-widest uppercase">
                      Colour Options (customers pick from these on the website)
                    </div>

                    {/* Quick presets */}
                    <div className="flex flex-wrap gap-2">
                      {PRESET_COLORS.map(preset => {
                        const active = (field.options || []).some(
                          opt => parseColorOption(opt).label.toLowerCase() === preset.label.toLowerCase()
                        );
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => togglePresetColor(i, preset)}
                            className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 border transition-colors ${
                              active
                                ? 'border-[#D4AF37] bg-[rgba(212,175,55,0.12)] text-[#D4AF37]'
                                : 'border-[rgba(255,255,255,0.12)] text-[rgba(255,255,255,0.6)] hover:border-[rgba(212,175,55,0.4)]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-white/25 inline-block"
                              style={{ backgroundColor: preset.hex }}
                            />
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom color adder */}
                    <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                      <input
                        type="color"
                        value={draftColor.hex}
                        onChange={e =>
                          setColorDrafts(d => ({ ...d, [i]: { ...draftColor, hex: e.target.value } }))
                        }
                        className="w-10 h-9 p-0.5 bg-[#1A1A1A] border border-[rgba(212,175,55,0.2)] cursor-pointer shrink-0"
                        title="Pick color swatch"
                      />
                      <input
                        type="text"
                        value={draftColor.label}
                        onChange={e =>
                          setColorDrafts(d => ({ ...d, [i]: { ...draftColor, label: e.target.value } }))
                        }
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addColorOption(i, draftColor.label, draftColor.hex);
                          }
                        }}
                        placeholder="Custom colour name (e.g. Antique Brass)"
                        className="input-field flex-1 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => addColorOption(i, draftColor.label, draftColor.hex)}
                        className="btn-outline text-[10px] py-2 px-3 whitespace-nowrap"
                      >
                        + Add Colour
                      </button>
                    </div>

                    {/* Added colors list */}
                    {(field.options || []).length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {(field.options || []).map((opt, optIdx) => {
                          const parsed = parseColorOption(opt);
                          return (
                            <span
                              key={optIdx}
                              className="inline-flex items-center gap-2 bg-[#1A1A1A] border border-[rgba(212,175,55,0.25)] px-3 py-1.5 text-[11px] text-white"
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/30 inline-block"
                                style={{ backgroundColor: parsed.hex }}
                              />
                              <span>{parsed.label}</span>
                              <button
                                type="button"
                                onClick={() => removeFieldOption(i, optIdx)}
                                className="text-red-400/70 hover:text-red-400 ml-1"
                                aria-label={`Remove ${parsed.label}`}
                              >
                                ✕
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[rgba(255,255,255,0.35)]">
                        No colours added yet. Click presets above or add a custom colour.
                      </div>
                    )}
                  </div>
                )}

                {/* Select dropdown options builder */}
                {field.type === 'select' && (
                  <div className="pt-3 border-t border-[rgba(212,175,55,0.08)] space-y-2.5">
                    <div className="text-[10px] text-[#D4AF37] tracking-widest uppercase">
                      Dropdown Options
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draftSelect}
                        onChange={e => setSelectOptionDrafts(d => ({ ...d, [i]: e.target.value }))}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addSelectOption(i, draftSelect);
                          }
                        }}
                        placeholder="Add option(s), comma-separated (e.g. Classic Serif, Modern Sans)"
                        className="input-field flex-1 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => addSelectOption(i, draftSelect)}
                        className="btn-outline text-[10px] py-2 px-3 whitespace-nowrap"
                      >
                        + Add Option
                      </button>
                    </div>
                    {(field.options || []).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {(field.options || []).map((opt, optIdx) => (
                          <span
                            key={optIdx}
                            className="inline-flex items-center gap-2 bg-[#1A1A1A] border border-[rgba(212,175,55,0.2)] px-2.5 py-1 text-[11px] text-white"
                          >
                            <span>{opt}</span>
                            <button
                              type="button"
                              onClick={() => removeFieldOption(i, optIdx)}
                              className="text-red-400/70 hover:text-red-400"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Placeholder & Max Length for text/textarea/number */}
                {['text', 'textarea', 'number'].includes(field.type) && (
                  <div className="grid grid-cols-12 gap-2 pt-2 border-t border-[rgba(212,175,55,0.06)]">
                    <input
                      value={field.placeholder || ''}
                      onChange={e => updateCustomField(i, 'placeholder', e.target.value)}
                      placeholder="Placeholder (e.g. Enter family name)"
                      className="input-field col-span-8 text-[12px]"
                    />
                    <input
                      type="number"
                      value={field.maxLength ?? ''}
                      onChange={e => updateCustomField(i, 'maxLength', e.target.value ? Number(e.target.value) : undefined)}
                      placeholder="Max chars"
                      className="input-field col-span-4 text-[12px]"
                    />
                  </div>
                )}
              </div>
            );
          })}
          {customFields.length === 0 && (
            <div className="text-[12px] text-[rgba(255,255,255,0.3)] text-center py-4">
              No customization fields. Add one if this product supports personalization or colour selection.
            </div>
          )}
        </div>
      </div>

      {/* Images */}
      <div className="bg-[#1A1A1A] border border-[rgba(212,175,55,0.1)] p-6">
        <div className="font-cinzel text-[15px] font-semibold text-white mb-5">Product Images</div>
        {existingImages.length > 0 && (
          <div className="grid grid-cols-6 gap-3 mb-4">
            {existingImages.map(img => (
              <div key={img.publicId} className="relative aspect-square border border-[rgba(212,175,55,0.1)] group">
                <img src={getImageUrl(img.url)} alt="" className="w-full h-full object-cover" />
                <button type="button" onClick={() => removeExistingImage(img.publicId)} className="absolute top-1 right-1 w-5 h-5 bg-black/70 text-red-400 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">✕</button>
              </div>
            ))}
          </div>
        )}
        <label className="block border-2 border-dashed border-[rgba(212,175,55,0.2)] hover:border-[rgba(212,175,55,0.5)] p-8 text-center cursor-pointer transition-colors">
          <input type="file" accept="image/*" multiple onChange={e => setImageFiles(Array.from(e.target.files || []))} className="hidden" />
          <div className="text-[13px] text-[rgba(255,255,255,0.5)]">{imageFiles.length > 0 ? `${imageFiles.length} new file(s) selected` : 'Click to upload product images'}</div>
        </label>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={loading} className="btn-luxury">{loading ? 'Saving...' : isEdit ? 'Update Product' : 'Create Product'}</button>
        <button type="button" onClick={() => router.push('/products')} className="btn-outline">Cancel</button>
      </div>
    </form>
  );
}
