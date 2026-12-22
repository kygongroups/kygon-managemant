import React, { useEffect, useState } from 'react';
import { Plus, Search, Trash2, Edit2, ExternalLink, Package, Eye } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui';
import { formatCurrency } from '@/utils/format';

interface MyProduct {
  id: string;
  name: string;
  category: string;
  status: string;
  pricingModel: string;
  price?: number;
  url?: string;
  description?: string;
  createdAt: string;
}

const STORAGE_KEY = 'kygon_my_products';

const PRODUCT_CATEGORIES = [
  'SaaS Product',
  'Web App',
  'Mobile App',
  'Desktop Software',
  'API / Developer Tool',
  'E-Commerce',
  'AI / Automation',
  'Other',
];

const PRODUCT_STATUSES = ['Live', 'In Development', 'Beta', 'Planned', 'Paused'];

const PRICING_MODELS = [
  'Free',
  'One-Time',
  'Monthly Subscription',
  'Yearly Subscription',
  'Freemium',
  'Custom',
];

function loadProducts(): MyProduct[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const MyProjectsPage: React.FC = () => {
  const [products, setProducts] = useState<MyProduct[]>(() => loadProducts());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MyProduct | null>(null);
  const [viewing, setViewing] = useState<MyProduct | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: 'SaaS Product',
    status: 'In Development',
    pricingModel: 'Monthly Subscription',
    price: '',
    url: '',
    description: '',
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
    } catch {
      // ignore storage quota errors
    }
  }, [products]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'SaaS Product',
      status: 'In Development',
      pricingModel: 'Monthly Subscription',
      price: '',
      url: '',
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: MyProduct) => {
    setEditing(p);
    setForm({
      name: p.name,
      category: p.category,
      status: p.status,
      pricingModel: p.pricingModel,
      price: p.price !== undefined && p.price !== null ? String(p.price) : '',
      url: p.url || '',
      description: p.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = form.price.trim() !== '' ? Number(form.price) : undefined;
    const item: MyProduct = {
      id: editing ? editing.id : `${Date.now()}`,
      name: form.name.trim(),
      category: form.category,
      status: form.status,
      pricingModel: form.pricingModel,
      price: parsedPrice !== undefined && !Number.isNaN(parsedPrice) ? parsedPrice : undefined,
      url: form.url.trim() || undefined,
      description: form.description.trim() || undefined,
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
    };
    setProducts((prev) =>
      editing ? prev.map((x) => (x.id === editing.id ? item : x)) : [item, ...prev]
    );
    setModalOpen(false);
    setEditing(null);
  };

  const handleDelete = (p: MyProduct) => {
    if (window.confirm(`Delete product "${p.name}"?`)) {
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
    }
  };

  const filtered = products.filter((p) => {
    const matchesCategory = !categoryFilter || p.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Product"
        subtitle="Manage your own Kygon products — SaaS products, apps, software, pricing, and links."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
            <Input
              placeholder="Search products by name, category, or details..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">All Categories</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No products added yet"
          description="Add your SaaS product, web app, mobile app, or other software details here."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:border-[#2E3038] dark:bg-[#16171B]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Product</th>
                  <th className="px-3 py-3 whitespace-nowrap">Category</th>
                  <th className="px-3 py-3 whitespace-nowrap">Pricing</th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="px-3 py-3 whitespace-nowrap">Link</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E3038]">
                {filtered.map((p) => (
                  <tr key={p.id} className="align-middle hover:bg-[#F9FAFB] dark:hover:bg-[#23252C]">
                    <td className="px-4 py-3 min-w-[180px]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#DC2626]">
                          <Package className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setViewing(p)}
                            className="block truncate text-left font-semibold text-[#252525] hover:text-[#DC2626] dark:text-white"
                          >
                            {p.name}
                          </button>
                          {p.description && (
                            <p className="max-w-[240px] truncate text-xs text-[#6B7280]">{p.description}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-[#FEE2E2]/70 px-2 py-0.5 font-semibold text-[#DC2626]">
                        {p.category}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <p className="font-semibold text-[#252525] dark:text-white tabular-nums">
                        {p.price !== undefined ? formatCurrency(p.price) : '—'}
                      </p>
                      <p className="text-[#6B7280]">{p.pricingModel}</p>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 font-medium text-[#252525] dark:border-[#343742] dark:bg-[#16171B] dark:text-gray-200">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      {p.url ? (
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#DC2626] hover:underline"
                        >
                          Open <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-[#6B7280]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" title="View product" onClick={() => setViewing(p)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" title="Edit product" onClick={() => openEdit(p)}>
                          <Edit2 className="h-4 w-4 text-[#6B7280]" />
                        </Button>
                        <Button variant="ghost" size="sm" title="Delete product" onClick={() => handleDelete(p)}>
                          <Trash2 className="h-4 w-4 text-[#DC2626]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add New Product'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Product Name *</Label>
              <Input
                required
                placeholder="e.g. Kygon CRM, Food Delivery SaaS..."
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <Label>Product Type / Category *</Label>
              <Select
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {PRODUCT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Pricing Model</Label>
              <Select
                value={form.pricingModel}
                onChange={(e) => setForm({ ...form, pricingModel: e.target.value })}
              >
                {PRICING_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Price (₹)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 999"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Website / Live URL</Label>
              <Input
                type="url"
                placeholder="https://example.com"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
              />
            </div>
          </div>

          <div>
            <Label>Product Details / Description</Label>
            <Textarea
              rows={4}
              placeholder="Key features, target users, tech stack, or notes..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              {editing ? 'Save Changes' : 'Add Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Product Details Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.name : 'Product Details'}
        maxWidth="max-w-lg"
      >
        {viewing && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-[#FEE2E2]/70 px-2.5 py-0.5 text-xs font-semibold text-[#DC2626]">
                {viewing.category}
              </span>
              <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-xs font-medium text-[#252525]">
                {viewing.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[#6B7280]">Pricing Model</p>
                <p className="font-semibold text-[#252525] dark:text-white">{viewing.pricingModel}</p>
              </div>
              <div>
                <p className="text-[#6B7280]">Price</p>
                <p className="font-semibold text-[#252525] dark:text-white tabular-nums">
                  {viewing.price !== undefined ? formatCurrency(viewing.price) : '—'}
                </p>
              </div>
            </div>
            {viewing.url && (
              <div className="text-xs">
                <p className="text-[#6B7280]">Live Link</p>
                <a
                  href={viewing.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#DC2626] hover:underline"
                >
                  {viewing.url} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
            <div className="rounded-lg bg-[#F9FAFB] p-3 text-xs dark:bg-[#16171B]">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">Details</p>
              <p className="mt-1 whitespace-pre-line text-[#252525] dark:text-gray-200">
                {viewing.description || 'No description added.'}
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3 dark:border-[#2E3038]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const current = viewing;
                  setViewing(null);
                  openEdit(current);
                }}
              >
                Edit
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
