/**
 * ADARA PARFUM — Utilidades seguras de desplazamiento y navegación interna.
 *
 * Centraliza el scroll hacia secciones por ID o hacia el tope superior compensando la altura
 * de la cabecera fija y evitando bloqueos de anclas `#` repetidas en navegadores móviles.
 */

import { FragranceSpecialty } from '../types';
import { buildUrlWithSpecialty } from '../services/productCatalogService';

function computeFixedHeaderOffset(): number {
  if (typeof document === 'undefined') return 0;
  const header = document.querySelector('header');
  if (!header) return 0;
  return Math.max(0, Math.round(header.getBoundingClientRect().height));
}

export function getSpecialtyHref(specialty: FragranceSpecialty | null): string {
  const href =
    typeof window !== 'undefined' && window.location && typeof window.location.href === 'string'
      ? window.location.href
      : 'http://localhost/';
  return buildUrlWithSpecialty(href, specialty);
}

export function scrollToPageTop(smooth: boolean): void {
  if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return;
  window.scrollTo({
    top: 0,
    behavior: smooth ? 'smooth' : 'auto'
  });
}

export function scrollToSectionById(sectionId: string, smooth: boolean): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const target = document.getElementById(sectionId);
  if (!target || typeof window.scrollTo !== 'function') return false;

  const navOffset = computeFixedHeaderOffset();
  const rect = target.getBoundingClientRect();
  const targetTop = Math.max(0, Math.round(window.scrollY + rect.top - navOffset + 4));

  window.scrollTo({
    top: targetTop,
    behavior: smooth ? 'smooth' : 'auto'
  });
  return true;
}
