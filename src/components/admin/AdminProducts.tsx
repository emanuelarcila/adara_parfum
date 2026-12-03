import React, { useState, useMemo } from 'react';
import { Product, ProductVariantItem, OlfactiveFamily, FragranceSpecialty } from '../../types';
import { formatCOP, getProductImageUrl, resolveImageUrl, OFFICIAL_IMAGE_PRESETS } from '../../data/mockData';
import {
  FRAGRANCE_SPECIALTIES,
  STANDARD_FRAGRANCE_SIZES,
  buildStandardVariantsForProduct,
  extractUniqueOlfactiveFamilies,
  getProductCommercialSummary,
  getProductTotalStock,
  hasProductVariants,
  isProductCriticalStock,
  resolveProductSpecialty,
  syncProductSummaryFromVariants
} from '../../services/productCatalogService';
import { ProductImage } from '../common/ProductImage';
import { Plus, Search, Edit2, Pause, Play, Trash2, X } from 'lucide-react';

interface VariantDraft {
  id: string;
  volume: string;
  sku: string;
  priceCOP: number | '';
  stock: number;
  threshold: number;
  status: ProductVariantItem['status'];
}

function toVariantDrafts(variants: ProductVariantItem[]): VariantDraft[] {
  return variants.map((v) => ({
    id: v.id,
    volume: v.volume,
    sku: v.sku || '',
    priceCOP: typeof v.priceCOP === 'number' && v.priceCOP > 0 ? v.priceCOP : '',
    stock: typeof v.stock === 'number' && Number.isFinite(v.stock) ? Math.max(0, Math.floor(v.stock)) : 0,
    threshold: typeof v.threshold === 'number' && Number.isFinite(v.threshold) && v.threshold >= 1 ? Math.floor(v.threshold) : 3,
    status: v.status
  }));
}

function toProductVariants(drafts: VariantDraft[]): ProductVariantItem[] {
  return drafts.map((d) => {
    const rawPrice = d.priceCOP === '' ? NaN : Number(d.priceCOP);
    const parsedPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : null;
    return {
      id: d.id,
      volume: d.volume,
      ...(d.sku ? { sku: d.sku } : {}),
      priceCOP: parsedPrice,
      stock: Number.isFinite(d.stock) ? Math.max(0, Math.floor(d.stock)) : 0,
      threshold: Number.isFinite(d.threshold) && d.threshold >= 1 ? Math.floor(d.threshold) : 3,
      status: d.status
    };
  });
}

/**
 * Propiedades para el módulo de administración de catálogo y precios.
 */
interface AdminProductsProps {
  /** Lista de productos disponibles en el catálogo. */
  products: Product[];
  /** Callback para guardar una fragancia creada o actualizada. */
  onSaveProduct: (product: Product) => void;
  /** Callback para alternar el estado comercial del producto ('active' <-> 'paused'). */
  onToggleStatus: (id: string) => void;
  /** Callback para eliminar permanentemente un producto del catálogo. */
  onDeleteProduct: (id: string) => void;
}

/**
 * Módulo de gestión del catálogo de fragancias y precios para administradores.
 *
 * @remarks
 * Permite buscar productos en tiempo real, filtrar por familia olfativa,
 * pausar o activar fragancias, crear nuevos registros y editar la ficha técnica (notas, precios, existencias).
 *
 * @param props - Propiedades del componente {@link AdminProductsProps}.
 * @returns Elemento JSX con la tabla de productos y modal de edición.
 */
export const AdminProducts: React.FC<AdminProductsProps> = ({
  products,
  onSaveProduct,
  onToggleStatus,
  onDeleteProduct
}) => {
  const [search, setSearch] = useState('');
  const [filterFamily, setFilterFamily] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formVolume, setFormVolume] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formPrice, setFormPrice] = useState<number | ''>(0);
  const [formStock, setFormStock] = useState<number>(0);
  const [formThreshold, setFormThreshold] = useState<number>(3);
  const [formFamily, setFormFamily] = useState<OlfactiveFamily>('Oriental & Ámbar');
  const [formCategory, setFormCategory] = useState<FragranceSpecialty>('Nicho');
  const [formDesc, setFormDesc] = useState('');
  const [formTop, setFormTop] = useState('');
  const [formHeart, setFormHeart] = useState('');
  const [formBase, setFormBase] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formIntensity, setFormIntensity] = useState<number | ''>('');
  const [useVariantSizes, setUseVariantSizes] = useState<boolean>(true);
  const [formVariants, setFormVariants] = useState<VariantDraft[]>([]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormName('');
    setFormBrand('');
    setFormVolume('');
    setFormSubtitle('');
    setFormPrice('');
    setFormStock(0);
    setFormThreshold(3);
    setFormFamily('Oriental & Ámbar');
    setFormCategory('Nicho');
    setFormDesc('');
    setFormTop('');
    setFormHeart('');
    setFormBase('');
    setFormImage('');
    setFormIntensity('');
    setUseVariantSizes(true);
    setFormVariants(
      toVariantDrafts(
        buildStandardVariantsForProduct({
          id: 'adara-new',
          priceCOP: null,
          stock: 0,
          threshold: 3
        })
      )
    );
    setIsModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setFormName(p.name || '');
    setFormBrand(p.brand || '');
    setFormVolume(p.volume || '');
    setFormSubtitle(p.subtitle || '');
    setFormPrice(p.priceCOP !== null && p.priceCOP > 0 ? p.priceCOP : '');
    setFormStock(p.stock ?? 0);
    setFormThreshold(p.threshold ?? 3);
    setFormFamily(p.family || 'Oriental & Ámbar');
    setFormCategory(resolveProductSpecialty(p));
    setFormDesc(p.description || '');
    setFormTop(p.notesTop ? p.notesTop.join(', ') : '');
    setFormHeart(p.notesHeart ? p.notesHeart.join(', ') : '');
    setFormBase(p.notesBase ? p.notesBase.join(', ') : '');
    setFormImage(p.image || '');
    setFormIntensity(p.intensity ?? '');

    if (Array.isArray(p.variants) && p.variants.length > 0) {
      setUseVariantSizes(true);
      setFormVariants(toVariantDrafts(p.variants));
    } else {
      setUseVariantSizes(false);
      setFormVariants(toVariantDrafts(buildStandardVariantsForProduct(p)));
    }
    setIsModalOpen(true);
  };

  const handleCompleteStandardSizes = () => {
    const baseId = editingProduct ? editingProduct.id : 'adara-new';
    const ref100 = formVariants.find((v) => v.volume.replace(/\s+/g, '').toLowerCase() === '100ml');
    const inferred100Price =
      ref100 && typeof ref100.priceCOP === 'number' && ref100.priceCOP > 0
        ? ref100.priceCOP
        : typeof formPrice === 'number' && formPrice > 0
        ? formPrice
        : null;

    const standardDefaults = toVariantDrafts(
      buildStandardVariantsForProduct({
        id: baseId,
        priceCOP: inferred100Price,
        stock: 0,
        threshold: Number.isFinite(Number(formThreshold)) ? Math.max(1, Number(formThreshold)) : 3
      })
    );

    setFormVariants((prev) => {
      const existingNorm = new Set(prev.map((v) => v.volume.replace(/\s+/g, '').toLowerCase()));
      const additions = standardDefaults.filter(
        (std) => !existingNorm.has(std.volume.replace(/\s+/g, '').toLowerCase())
      );
      return [...prev, ...additions];
    });
  };

  const handleAddCustomVariantRow = () => {
    const baseId = editingProduct ? editingProduct.id : 'adara-new';
    setFormVariants((prev) => [
      ...prev,
      {
        id: `${baseId}-custom-${Date.now()}-${prev.length + 1}`,
        volume: '',
        sku: '',
        priceCOP: '',
        stock: 0,
        threshold: Number.isFinite(Number(formThreshold)) ? Math.max(1, Number(formThreshold)) : 3,
        status: 'sold-out'
      }
    ]);
  };

  const handleUpdateVariantField = <K extends keyof VariantDraft>(
    index: number,
    field: K,
    value: VariantDraft[K]
  ) => {
    setFormVariants((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next: VariantDraft = { ...item, [field]: value };
        if (field === 'stock') {
          const numericStock = Math.max(0, Math.floor(Number(value) || 0));
          next.stock = numericStock;
          if (item.status !== 'paused') {
            next.status = numericStock > 0 ? 'active' : 'sold-out';
          }
        }
        return next;
      })
    );
  };

  const handleRemoveVariantRow = (index: number) => {
    setFormVariants((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) return;

    const targetId = editingProduct ? editingProduct.id : `adara-${Date.now()}`;
    const rawPrice = formPrice === '' ? NaN : Number(formPrice);
    const parsedPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : null;
    const rawStock = Number(formStock);
    const parsedStock = Number.isFinite(rawStock) ? Math.max(0, Math.floor(rawStock)) : 0;
    const rawThreshold = Number(formThreshold);
    const parsedThreshold = Number.isFinite(rawThreshold) && rawThreshold >= 1 ? Math.floor(rawThreshold) : 3;
    const rawIntensity = formIntensity === '' ? NaN : Number(formIntensity);
    const parsedIntensity = Number.isFinite(rawIntensity) && rawIntensity > 0 ? Math.min(5, Math.max(1, Math.round(rawIntensity))) : null;

    const safeInputImage = formImage.trim() ? resolveImageUrl(formImage.trim()) : '';
    const resolvedImage = safeInputImage
      ? safeInputImage
      : (editingProduct?.image || getProductImageUrl({ id: editingProduct?.id, name: cleanName, family: formFamily }));

    const syncedVariantsSummary = useVariantSizes
      ? syncProductSummaryFromVariants(toProductVariants(formVariants), targetId)
      : null;
    const hasValidVariants = Boolean(syncedVariantsSummary && syncedVariantsSummary.variants.length > 0);

    // Sincronización integral de variantes por tamaño (`30 ml`, `60 ml`, `100 ml`) y preservación de acordes
    const updated: Product = {
      id: targetId,
      name: cleanName,
      subtitle: formSubtitle.trim() ? formSubtitle.trim() : null,
      brand: formBrand.trim() || (editingProduct ? editingProduct.brand : 'Sin marca asignada'),
      volume: hasValidVariants
        ? syncedVariantsSummary!.volume
        : formVolume.trim()
        ? formVolume.trim()
        : null,
      priceCOP: hasValidVariants ? syncedVariantsSummary!.priceCOP : parsedPrice,
      stock: hasValidVariants ? syncedVariantsSummary!.stock : parsedStock,
      threshold: parsedThreshold,
      family: formFamily,
      category: formCategory,
      status: editingProduct ? editingProduct.status : 'active',
      description: formDesc.trim() ? formDesc.trim() : null,
      notesTop: formTop ? formTop.split(',').map((s) => s.trim()).filter(Boolean) : [],
      notesHeart: formHeart ? formHeart.split(',').map((s) => s.trim()).filter(Boolean) : [],
      notesBase: formBase ? formBase.split(',').map((s) => s.trim()).filter(Boolean) : [],
      image: resolvedImage,
      featured: editingProduct ? editingProduct.featured : false,
      intensity: parsedIntensity,
      ...(editingProduct?.accords ? { accords: editingProduct.accords } : {}),
      ...(hasValidVariants ? { variants: syncedVariantsSummary!.variants } : {})
    };

    onSaveProduct(updated);
    setIsModalOpen(false);
  };

  const availableFamilies = useMemo(() => extractUniqueOlfactiveFamilies(products), [products]);

  const filtered = products.filter((p) => {
    const matchSearch =
      search === '' ||
      (p.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.family || '').toLowerCase().includes(search.toLowerCase());
    const matchFamily = filterFamily === 'all' || p.family === filterFamily;
    return matchSearch && matchFamily;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Header Controls */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <h2 style={{ fontSize: '24px', margin: 0, color: 'var(--color-ivory)' }}>
            Catálogo de Fragancias
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)', margin: '4px 0 0' }}>
            Gestión de fórmulas, precios en COP, presentaciones e inventario
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 20px',
            borderRadius: '4px',
            backgroundColor: 'var(--color-gold)',
            color: 'var(--color-obsidian)',
            border: 'none',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase'
          }}
        >
          <Plus size={16} />
          <span>Nueva Fragancia</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="liquid-glass"
        style={{
          padding: '16px 20px',
          borderRadius: '6px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backgroundColor: 'rgba(11, 11, 10, 0.7)',
            padding: '8px 14px',
            borderRadius: '4px',
            border: '1px solid var(--color-border)',
            minWidth: '280px'
          }}
        >
          <Search size={14} color="var(--color-gold)" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o familia..."
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-ivory)',
              fontSize: '12px',
              outline: 'none',
              width: '100%'
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '11px', color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            Familia:
          </span>
          <select
            value={filterFamily}
            onChange={(e) => setFilterFamily(e.target.value)}
            style={{
              backgroundColor: 'rgba(11, 11, 10, 0.8)',
              border: '1px solid var(--color-border)',
              borderRadius: '4px',
              padding: '6px 12px',
              color: 'var(--color-ivory)',
              fontSize: '12px',
              outline: 'none'
            }}
          >
            <option value="all">Todas las familias</option>
            {availableFamilies.map((fam) => (
              <option key={fam} value={fam}>
                {fam}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div
        className="liquid-glass-card"
        style={{ borderRadius: '6px', overflowX: 'auto' }}
      >
        <table style={{ width: '100%', minWidth: '680px', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ backgroundColor: 'rgba(255, 255, 255, 0.02)', borderBottom: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)', textAlign: 'left' }}>
              <th style={{ padding: '14px 20px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px' }}>Producto</th>
              <th style={{ padding: '14px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px' }}>Familia</th>
              <th style={{ padding: '14px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px' }}>Precio COP</th>
              <th style={{ padding: '14px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px' }}>Stock</th>
              <th style={{ padding: '14px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px' }}>Estado</th>
              <th style={{ padding: '14px 20px', textTransform: 'uppercase', letterSpacing: '0.1em', fontSize: '10px', textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((product) => {
              const totalStock = getProductTotalStock(product);
              const isLowStock = isProductCriticalStock(product);
              const commercialSummary = getProductCommercialSummary(product);
              const withVariants = hasProductVariants(product);
              return (
                <tr key={product.id} style={{ borderBottom: '1px solid rgba(56, 48, 36, 0.35)' }}>
                  <td style={{ padding: '14px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{ width: '44px', height: '52px', flexShrink: 0, borderRadius: '4px', overflow: 'hidden', backgroundColor: '#111' }}>
                        <ProductImage
                          product={product}
                          fallbackSize="thumb"
                          imgStyle={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--color-ivory)' }}>{product.name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                          {withVariants
                            ? product.variants!.map((v) => v.volume).join(' · ')
                            : product.volume || (product.brand ? `Casa ${product.brand}` : 'Volumen pendiente')}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '14px', color: 'var(--color-text-secondary)' }}>
                    <div>{product.family}</div>
                    <div style={{ fontSize: '10px', color: 'var(--color-gold-deep)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '2px' }}>
                      {resolveProductSpecialty(product)}
                    </div>
                  </td>
                  <td style={{ padding: '14px', fontWeight: 600, color: 'var(--color-gold)' }}>
                    {commercialSummary.isPriced ? (
                      <div>
                        <div>{commercialSummary.priceDisplay}</div>
                        {withVariants && (
                          <div style={{ fontSize: '10px', color: 'var(--color-text-tertiary)', fontWeight: 400, marginTop: '2px' }}>
                            {product.variants!.length} presentaciones
                          </div>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--color-gold-light)', fontStyle: 'italic', fontSize: '11px' }}>
                        Bajo consulta
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '14px' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        backgroundColor: isLowStock ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                        color: isLowStock ? 'var(--color-warning)' : 'var(--color-ivory)'
                      }}
                    >
                      {totalStock} uds {isLowStock && '· Bajo'}
                    </span>
                  </td>
                  <td style={{ padding: '14px' }}>
                    <span
                      style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        backgroundColor:
                          product.status === 'active'
                            ? 'rgba(74, 222, 128, 0.12)'
                            : product.status === 'paused' || product.status === 'draft'
                            ? 'rgba(251, 191, 36, 0.12)'
                            : 'rgba(248, 113, 113, 0.12)',
                        color:
                          product.status === 'active'
                            ? 'var(--color-success)'
                            : product.status === 'paused' || product.status === 'draft'
                            ? 'var(--color-warning)'
                            : 'var(--color-danger)'
                      }}
                    >
                      {product.status === 'active'
                        ? 'Activo'
                        : product.status === 'paused'
                        ? 'Pausado'
                        : product.status === 'draft'
                        ? 'Borrador'
                        : 'Agotado'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '4px',
                          color: 'var(--color-ivory)',
                          padding: '6px 10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px'
                        }}
                        title="Editar fragancia"
                      >
                        <Edit2 size={13} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleStatus(product.id)}
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '4px',
                          color: product.status === 'active' ? 'var(--color-warning)' : 'var(--color-success)',
                          padding: '6px 10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px'
                        }}
                        title={product.status === 'active' ? 'Pausar venta' : 'Activar venta'}
                      >
                        {product.status === 'active' ? <Pause size={13} /> : <Play size={13} />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product.id)}
                        style={{
                          background: 'rgba(248, 113, 113, 0.08)',
                          border: '1px solid rgba(248, 113, 113, 0.25)',
                          borderRadius: '4px',
                          color: 'var(--color-danger)',
                          padding: '6px 8px'
                        }}
                        title="Eliminar del catálogo"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal Form */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: 'rgba(11, 11, 10, 0.85)',
            backdropFilter: 'blur(12px)'
          }}
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="liquid-glass animate-rise"
            style={{
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              overflowY: 'auto',
              borderRadius: '8px',
              padding: '36px',
              backgroundColor: 'rgba(23, 23, 20, 0.98)',
              border: '1px solid var(--color-border-gold)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '20px', margin: 0, color: 'var(--color-ivory)' }}>
                {editingProduct ? 'Editar Fragancia' : 'Nueva Fragancia ADARA'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--color-text-secondary)', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Row 1: Name & Brand */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Nombre del Perfume *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    required
                    placeholder="Ej. 9 PM Pour Femme"
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Marca / Casa Perfumista
                  </label>
                  <input
                    type="text"
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                    placeholder="Ej. Afnan, Armaf, ADARA..."
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  />
                </div>
              </div>

              {/* Row 2: Presentation Mode, Subtitle & Alert Threshold */}
              <div style={{ display: 'grid', gridTemplateColumns: useVariantSizes ? '1.6fr 0.8fr' : '1fr 1fr', gap: '16px' }}>
                {!useVariantSizes && (
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Presentación / Volumen Único
                    </label>
                    <input
                      type="text"
                      value={formVolume}
                      onChange={(e) => setFormVolume(e.target.value)}
                      placeholder="Ej. 100 ml, 60 ml, 30 ml"
                      style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                    />
                  </div>
                )}
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Subtítulo / Edición (Opcional)
                  </label>
                  <input
                    type="text"
                    value={formSubtitle}
                    onChange={(e) => setFormSubtitle(e.target.value)}
                    placeholder="Ej. Eau de Parfum · Edición Exclusiva"
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  />
                </div>
                {useVariantSizes && (
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Umbral Alerta Global
                    </label>
                    <input
                      type="number"
                      value={formThreshold}
                      onChange={(e) => setFormThreshold(Number(e.target.value))}
                      min={1}
                      required
                      style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                    />
                  </div>
                )}
              </div>

              {/* Row 3: Tamanos y Variantes Multi-Presentacion (30 ml, 60 ml, 100 ml) */}
              <div
                style={{
                  border: '1px solid rgba(198, 161, 91, 0.28)',
                  backgroundColor: 'rgba(11, 11, 10, 0.55)',
                  borderRadius: '6px',
                  padding: '16px'
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: useVariantSizes ? '14px' : '0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '12px', color: 'var(--color-ivory)', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={useVariantSizes}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseVariantSizes(checked);
                        if (checked && formVariants.length === 0) {
                          setFormVariants(
                            toVariantDrafts(
                              buildStandardVariantsForProduct({
                                id: editingProduct ? editingProduct.id : 'adara-new',
                                priceCOP: typeof formPrice === 'number' && formPrice > 0 ? formPrice : null,
                                stock: Number.isFinite(Number(formStock)) ? Math.max(0, Number(formStock)) : 0,
                                threshold: Number.isFinite(Number(formThreshold)) ? Math.max(1, Number(formThreshold)) : 3
                              })
                            )
                          );
                        }
                      }}
                    />
                    <span>Habilitar tamaños seleccionables en tarjeta ({STANDARD_FRAGRANCE_SIZES.join(' · ')})</span>
                  </label>

                  {useVariantSizes && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={handleCompleteStandardSizes}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '4px',
                          border: '1px solid var(--color-border-gold)',
                          backgroundColor: 'rgba(198, 161, 91, 0.12)',
                          color: 'var(--color-gold-light)',
                          fontSize: '10.5px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          cursor: 'pointer'
                        }}
                      >
                        + Completar 30/60/100 ml
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomVariantRow}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '4px',
                          border: '1px solid var(--color-border)',
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          color: 'var(--color-ivory)',
                          fontSize: '10.5px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          cursor: 'pointer'
                        }}
                      >
                        + Otro tamaño
                      </button>
                    </div>
                  )}
                </div>

                {useVariantSizes && (
                  <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '480px' }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1.25fr 0.75fr 1fr 32px',
                        gap: '8px',
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: 'var(--color-text-tertiary)',
                        paddingBottom: '4px',
                        borderBottom: '1px solid rgba(255,255,255,0.06)'
                      }}
                    >
                      <span>Tamaño</span>
                      <span>Precio COP</span>
                      <span>Stock</span>
                      <span>Visibilidad</span>
                      <span aria-hidden="true" />
                    </div>

                    {formVariants.map((variant, idx) => (
                      <div
                        key={variant.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1.25fr 0.75fr 1fr 32px',
                          gap: '8px',
                          alignItems: 'center'
                        }}
                      >
                        <input
                          type="text"
                          value={variant.volume}
                          onChange={(e) => handleUpdateVariantField(idx, 'volume', e.target.value)}
                          placeholder="30 ml"
                          required
                          aria-label={`Tamaño presentación ${idx + 1}`}
                          style={{ width: '100%', padding: '8px 10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12.5px' }}
                        />
                        <input
                          type="number"
                          min={0}
                          value={variant.priceCOP}
                          onChange={(e) =>
                            handleUpdateVariantField(
                              idx,
                              'priceCOP',
                              e.target.value === '' ? '' : Number(e.target.value)
                            )
                          }
                          placeholder="0 = Bajo consulta"
                          aria-label={`Precio COP ${variant.volume || idx + 1}`}
                          style={{ width: '100%', padding: '8px 10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12.5px' }}
                        />
                        <input
                          type="number"
                          min={0}
                          value={variant.stock}
                          onChange={(e) => handleUpdateVariantField(idx, 'stock', Number(e.target.value))}
                          aria-label={`Stock ${variant.volume || idx + 1}`}
                          style={{ width: '100%', padding: '8px 10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12.5px' }}
                        />
                        <select
                          value={variant.status}
                          onChange={(e) =>
                            handleUpdateVariantField(
                              idx,
                              'status',
                              e.target.value as ProductVariantItem['status']
                            )
                          }
                          aria-label={`Estado ${variant.volume || idx + 1}`}
                          style={{ width: '100%', padding: '8px 6px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '11.5px' }}
                        >
                          <option value="active">Activo en tarjeta</option>
                          <option value="sold-out">Agotado</option>
                          <option value="paused">Oculto (Pausado)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveVariantRow(idx)}
                          disabled={formVariants.length <= 1}
                          title={formVariants.length <= 1 ? 'Mantén al menos 1 presentación o desactiva multi-tamaño' : 'Eliminar presentación'}
                          style={{
                            width: '32px',
                            height: '34px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '4px',
                            border: '1px solid rgba(255,255,255,0.08)',
                            backgroundColor: 'rgba(255,255,255,0.03)',
                            color: formVariants.length <= 1 ? 'var(--color-text-tertiary)' : 'var(--color-danger)',
                            cursor: formVariants.length <= 1 ? 'not-allowed' : 'pointer',
                            opacity: formVariants.length <= 1 ? 0.4 : 1
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                        paddingTop: '8px',
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        fontSize: '11px',
                        color: 'var(--color-text-secondary)'
                      }}
                    >
                      <span>
                        Stock total consolidado:{' '}
                        <strong style={{ color: 'var(--color-ivory)' }}>
                          {formVariants.reduce((sum, v) => sum + (Number.isFinite(v.stock) ? Math.max(0, v.stock) : 0), 0)} uds
                        </strong>
                      </span>
                      <span>
                        {(() => {
                          const priced = formVariants
                            .filter((v) => v.status !== 'paused' && typeof v.priceCOP === 'number' && v.priceCOP > 0)
                            .map((v) => Number(v.priceCOP));
                          return priced.length > 0
                            ? `Visible en tienda: Desde ${formatCOP(Math.min(...priced))}`
                            : 'Visible en tienda: Bajo consulta';
                        })()}
                      </span>
                    </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3b: Flat Commercial & Stock (only when multi-size variants disabled) */}
              {!useVariantSizes && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Precio COP (0 = Bajo consulta)
                    </label>
                    <input
                      type="number"
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0 o vacío"
                      style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Stock Físico Inicial
                    </label>
                    <input
                      type="number"
                      value={formStock}
                      onChange={(e) => setFormStock(Number(e.target.value))}
                      min={0}
                      required
                      style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Umbral Alerta
                    </label>
                    <input
                      type="number"
                      value={formThreshold}
                      onChange={(e) => setFormThreshold(Number(e.target.value))}
                      min={1}
                      required
                      style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                    />
                  </div>
                </div>
              )}

              {/* Row 4: Specialty, Family & Intensity */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.4fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Especialidad
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as FragranceSpecialty)}
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  >
                    {FRAGRANCE_SPECIALTIES.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Familia Olfativa
                  </label>
                  <select
                    value={formFamily}
                    onChange={(e) => setFormFamily(e.target.value as OlfactiveFamily)}
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  >
                    <option value="Oriental & Ámbar">Oriental & Ámbar</option>
                    <option value="Cuero & Humo">Cuero & Humo</option>
                    <option value="Floral Oscuro">Floral Oscuro</option>
                    <option value="Amaderada">Amaderada</option>
                    <option value="Cítrico Noble">Cítrico Noble</option>
                    <option value="Ámbar Amaderada">Ámbar Amaderada</option>
                    <option value="Ámbar Vainilla">Ámbar Vainilla</option>
                    <option value="Amaderada Aromática">Amaderada Aromática</option>
                    <option value="Ámbar Especiada">Ámbar Especiada</option>
                    <option value="Floral Frutal">Floral Frutal</option>
                    <option value="Chipre Frutal">Chipre Frutal</option>
                    <option value="Ámbar Floral">Ámbar Floral</option>
                    <option value="Aromática Frutal">Aromática Frutal</option>
                    <option value="Aromática Acuática">Aromática Acuática</option>
                    <option value="Amaderada Especiada">Amaderada Especiada</option>
                    <option value="Oriental Floral">Oriental Floral</option>
                    <option value="Floral Acuática">Floral Acuática</option>
                    <option value="Cítrica Aromática">Cítrica Aromática</option>
                    <option value="Aromática Fougère">Aromática Fougère</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Intensidad (1-5)
                  </label>
                  <select
                    value={formIntensity === '' ? '' : formIntensity}
                    onChange={(e) => setFormIntensity(e.target.value === '' ? '' : Number(e.target.value))}
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px' }}
                  >
                    <option value="">Sin calificar</option>
                    <option value="1">1 / 5 - Sutil</option>
                    <option value="2">2 / 5 - Moderada</option>
                    <option value="3">3 / 5 - Marcada</option>
                    <option value="4">4 / 5 - Intensa</option>
                    <option value="5">5 / 5 - Muy Intensa</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                  Descripción Editorial
                </label>
                <textarea
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '13px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Notas Salida
                  </label>
                  <input
                    type="text"
                    value={formTop}
                    onChange={(e) => setFormTop(e.target.value)}
                    placeholder="Separa con comas"
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Notas Corazón
                  </label>
                  <input
                    type="text"
                    value={formHeart}
                    onChange={(e) => setFormHeart(e.target.value)}
                    placeholder="Separa con comas"
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                    Notas Fondo
                  </label>
                  <input
                    type="text"
                    value={formBase}
                    onChange={(e) => setFormBase(e.target.value)}
                    placeholder="Separa con comas"
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12px' }}
                  />
                </div>
              </div>

              {/* Row 5: Fragrance Image & Presets */}
              <div>
                <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                  URL o Ruta de Imagen del Frasco (Opcional)
                </label>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={formImage}
                    onChange={(e) => setFormImage(e.target.value)}
                    placeholder="Ej. /images/oud_royal.jpg o URL web"
                    style={{ flex: 1, padding: '10px', backgroundColor: '#111', border: '1px solid var(--color-border)', borderRadius: '4px', color: '#fff', fontSize: '12px' }}
                  />
                  {formImage && resolveImageUrl(formImage) ? (
                    <img
                      src={resolveImageUrl(formImage)}
                      alt="Previsualización"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                      }}
                      style={{ width: '38px', height: '44px', objectFit: 'cover', borderRadius: '4px', border: '1px solid var(--color-gold)' }}
                    />
                  ) : null}
                </div>

                {/* Quick Presets for official bottles */}
                <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Oficiales:
                  </span>
                  {OFFICIAL_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.path}
                      type="button"
                      onClick={() => setFormImage(preset.path)}
                      style={{
                        padding: '3px 8px',
                        fontSize: '10px',
                        borderRadius: '3px',
                        backgroundColor: formImage === preset.path ? 'var(--color-gold)' : 'rgba(255, 255, 255, 0.05)',
                        color: formImage === preset.path ? '#0b0b0a' : 'var(--color-ivory)',
                        border: '1px solid rgba(198, 161, 91, 0.25)',
                        cursor: 'pointer'
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{ padding: '12px 20px', borderRadius: '4px', backgroundColor: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-ivory)', fontSize: '11px', textTransform: 'uppercase' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{ padding: '12px 24px', borderRadius: '4px', backgroundColor: 'var(--color-gold)', border: 'none', color: 'var(--color-obsidian)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}
                >
                  Guardar Fragancia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
