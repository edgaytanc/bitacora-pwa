import { useEffect } from 'react';
import type { Organization } from '../types';

const DEFAULT_FAVICON_HREF = '/favicon.svg';
const DEFAULT_FAVICON_TYPE = 'image/svg+xml';
const DEFAULT_APPLE_TOUCH_HREF = '/apple-touch-icon.png';
const DEFAULT_APP_TITLE = 'TRAZIX';

function inferMimeType(url: string): string | null {
  const cleanUrl = url.split(/[?#]/)[0].toLowerCase();
  if (cleanUrl.endsWith('.svg')) return 'image/svg+xml';
  if (cleanUrl.endsWith('.png')) return 'image/png';
  if (cleanUrl.endsWith('.webp')) return 'image/webp';
  if (cleanUrl.endsWith('.jpg') || cleanUrl.endsWith('.jpeg')) return 'image/jpeg';
  if (cleanUrl.endsWith('.ico')) return 'image/x-icon';
  return null;
}

function isRasterMime(mimeType: string | null): boolean {
  return mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/webp';
}

function replaceHeadLink(rel: string, href: string, mimeType: string | null): void {
  if (typeof document === 'undefined' || !document.head) return;

  const existing = document.head.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`);
  existing.forEach((node) => node.remove());

  const link = document.createElement('link');
  link.rel = rel;
  link.href = href;
  if (mimeType) {
    link.type = mimeType;
  }
  document.head.appendChild(link);
}

function applyDefaultIcons(): void {
  replaceHeadLink('icon', DEFAULT_FAVICON_HREF, DEFAULT_FAVICON_TYPE);
  replaceHeadLink('apple-touch-icon', DEFAULT_APPLE_TOUCH_HREF, 'image/png');
}

/**
 * Sincroniza dinámicamente el título de pestaña (WCAG 2.4.2) y el favicon
 * (<link rel="icon"> y <link rel="apple-touch-icon">) con la ruta activa y la organización.
 * - Precarga el logo de empresa con `new Image()` y revierte a `/favicon.svg` en error.
 * - Nunca asigna SVG a `apple-touch-icon` (ignorado por iOS Safari).
 * - Reemplaza el nodo `<link>` en `<head>` para refresco confiable en Safari.
 */
export function useDynamicFavicon(
  organization: Organization | null | undefined,
  routeTitle?: string | null
): void {
  const logoUrl = organization?.logo?.trim() || null;
  const orgName = organization?.name?.trim() || null;
  const normalizedRouteTitle = routeTitle?.trim() || null;

  // Título de documento por ruta (WCAG 2.4.2)
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const brandSuffix =
      orgName && orgName.toUpperCase() !== DEFAULT_APP_TITLE
        ? `${orgName} — ${DEFAULT_APP_TITLE}`
        : DEFAULT_APP_TITLE;

    document.title = normalizedRouteTitle
      ? `${normalizedRouteTitle} · ${brandSuffix}`
      : brandSuffix;
  }, [orgName, normalizedRouteTitle]);

  // Favicon y apple-touch-icon con precarga cancelable y fallback seguro
  useEffect(() => {
    if (typeof document === 'undefined') return;

    if (!logoUrl) {
      applyDefaultIcons();
      return;
    }

    let cancelled = false;
    const img = new Image();

    img.onload = () => {
      if (cancelled) return;
      const mimeType = inferMimeType(logoUrl);
      replaceHeadLink('icon', logoUrl, mimeType);
      if (isRasterMime(mimeType)) {
        replaceHeadLink('apple-touch-icon', logoUrl, mimeType);
      } else {
        replaceHeadLink('apple-touch-icon', DEFAULT_APPLE_TOUCH_HREF, 'image/png');
      }
    };

    img.onerror = () => {
      if (cancelled) return;
      applyDefaultIcons();
    };

    img.src = logoUrl;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [logoUrl]);
}
