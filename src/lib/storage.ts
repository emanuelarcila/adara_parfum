/**
 * ADARA PARFUM — Utilidades Seguras de Almacenamiento Local (localStorage)
 *
 * Centraliza la lectura y escritura resiliente en `localStorage` protegiendo
 * la aplicación ante JSON corrupto, almacenamiento no disponible (SSR/tests)
 * o errores `QuotaExceededError` en navegación privada.
 */

/**
 * Verifica si `window.localStorage` está disponible y operativo.
 */
function getSafeStorage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeParsedJsonReviver(key: string, value: unknown): unknown {
  if (FORBIDDEN_JSON_KEYS.has(key)) {
    return undefined;
  }
  return value;
}

/**
 * Lee y parsea de forma segura un valor JSON desde `localStorage`.
 *
 * @param key - Clave de almacenamiento.
 * @param fallback - Valor por defecto si la clave no existe, falla el parseo o no pasa `validate`.
 * @param validate - Predicado opcional de validación estructural sobre el valor parseado.
 */
export function readStorageJson<T>(
  key: string,
  fallback: T,
  validate?: (value: unknown) => value is T
): T {
  const storage = getSafeStorage();
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(key);
    if (raw === null || raw === '') return fallback;
    const parsed: unknown = JSON.parse(raw, sanitizeParsedJsonReviver);
    if (validate && !validate(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch (error) {
    console.warn(`[ADARA Storage] Error leyendo '${key}' de localStorage:`, error);
    return fallback;
  }
}

/**
 * Serializa y persiste un valor JSON en `localStorage` de forma segura.
 *
 * @param key - Clave de almacenamiento.
 * @param value - Dato serializable a guardar.
 */
export function writeStorageJson<T>(key: string, value: T): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`[ADARA Storage] Error escribiendo '${key}' en localStorage:`, error);
  }
}
