import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { getProductImageUrl } from '../../data/mockData';

interface ProductImageProps {
  /** Producto (o fragmento) cuya imagen oficial se desea mostrar. */
  product: Partial<Product>;
  /** Texto alternativo accesible (por defecto usa `product.name`). */
  alt?: string;
  /** Clase CSS opcional aplicada al elemento `<img>`. */
  imgClassName?: string;
  /** Estilos adicionales aplicados al elemento `<img>`. */
  imgStyle?: React.CSSProperties;
  /** Estrategia de carga del navegador (`'eager'` o `'lazy'`). */
  loading?: 'eager' | 'lazy';
  /** Estrategia de carga del navegador (`'async'`, `'sync'` o `'auto'`). */
  decoding?: 'async' | 'sync' | 'auto';
  /** Variante de tamaño para el fallback visual (`'card'` | `'modal'` | `'thumb'`). */
  fallbackSize?: 'card' | 'modal' | 'thumb';
  /** Etiqueta compacta para miniaturas (`'ADR'` por defecto). */
  thumbFallbackText?: string;
}

/**
 * Renderiza la imagen oficial de una fragancia con manejo declarativo de errores
 * y respaldo tipográfico/monograma de lujo sin manipulaciones imperativas del DOM.
 */
export const ProductImage: React.FC<ProductImageProps> = ({
  product,
  alt,
  imgClassName,
  imgStyle,
  loading = 'eager',
  decoding = 'async',
  fallbackSize = 'card',
  thumbFallbackText = 'ADR'
}) => {
  const imageUrl = getProductImageUrl(product);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  if (!imageUrl || hasError) {
    if (fallbackSize === 'thumb') {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            backgroundColor: '#161614',
            border: '1px solid rgba(198, 161, 91, 0.2)',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <span style={{ fontSize: '9px', color: 'var(--color-gold)', fontWeight: 700, letterSpacing: '0.08em' }}>
            {thumbFallbackText}
          </span>
        </div>
      );
    }

    const isModal = fallbackSize === 'modal';
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isModal ? '#121210' : '#131311',
          backgroundImage: `radial-gradient(circle at 50% 40%, rgba(198, 161, 91, ${isModal ? 0.15 : 0.12}) 0%, transparent 70%)`,
          padding: isModal ? '32px' : '24px',
          textAlign: 'center'
        }}
      >
        <div
          style={{
            width: isModal ? '64px' : '54px',
            height: isModal ? '64px' : '54px',
            borderRadius: '50%',
            border: `1px solid rgba(198, 161, 91, ${isModal ? 0.4 : 0.35})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: isModal ? '16px' : '12px',
            backgroundColor: `rgba(11, 11, 10, ${isModal ? 0.7 : 0.6})`
          }}
        >
          <Sparkles size={isModal ? 26 : 20} color="var(--color-gold)" />
        </div>
        <span
          style={{
            fontSize: isModal ? '10px' : '9px',
            textTransform: 'uppercase',
            letterSpacing: isModal ? '0.22em' : '0.2em',
            color: 'var(--color-gold)',
            marginBottom: isModal ? '6px' : '4px'
          }}
        >
          {product.brand || 'ADARA PARFUM'}
        </span>
        <span
          style={{
            fontSize: isModal ? '18px' : '13px',
            fontWeight: 600,
            color: 'var(--color-ivory)',
            maxWidth: isModal ? '85%' : '90%'
          }}
        >
          {product.name}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt || product.name || 'Fragancia ADARA PARFUM'}
      loading={loading}
      decoding={decoding}
      className={imgClassName}
      onError={() => setHasError(true)}
      style={imgStyle}
    />
  );
};
