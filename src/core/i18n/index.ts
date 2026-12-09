import { isBlank } from '@core/content/localized';
import en from './en.json';
import es from './es.json';
import { LOCALES, type Locale } from './locales';

/**
 * Textos de interfaz (RNF-13). Un único diccionario por idioma, fusión de:
 * - `src/core/i18n/{es,en}.json`: textos comunes del núcleo;
 * - `src/ui/i18n.json`: textos de los componentes, con claves `ui.*`;
 * - `src/modules/<m>/i18n.json`: textos de cada módulo, con claves `<m>.*`.
 * Los dos últimos tienen la forma `{ "es": { "clave": "texto" }, "en": { … } }`.
 * Sin texto en un idioma no hay recurso al otro: el inglés lo escribe la banda.
 * Los textos pueden llevar huecos `{nombre}` que rellena `t(clave, idioma, { nombre })`.
 * Todo texto nuevo se registra en `docs/textos-pendientes.md` (ver `approval.ts`).
 */

export type Dictionary = Readonly<Record<string, string>>;

export interface DictionarySource {
  /** Archivo de origen, para los mensajes de error. */
  origin: string;
  /** Prefijo obligatorio de las claves (`ui`, clave del módulo); sin él, cualquiera. */
  prefix?: string;
  texts: Partial<Record<Locale, unknown>>;
}

export function mergeDictionaries(
  sources: readonly DictionarySource[],
): Record<Locale, Dictionary> {
  const merged = Object.fromEntries(LOCALES.map((l) => [l, {}])) as Record<
    Locale,
    Record<string, string>
  >;
  const originOf = new Map<string, string>();

  for (const { origin, prefix, texts } of sources) {
    for (const locale of LOCALES) {
      const dictionary = texts[locale] ?? {};
      if (typeof dictionary !== 'object' || dictionary === null || Array.isArray(dictionary)) {
        throw new Error(`${origin}: "${locale}" debe ser un objeto { clave: texto }`);
      }
      for (const [key, text] of Object.entries(dictionary)) {
        if (typeof text !== 'string') throw new Error(`${origin}: "${key}" no es un texto`);
        if (prefix && !key.startsWith(`${prefix}.`)) {
          throw new Error(`${origin}: la clave "${key}" debe empezar por "${prefix}."`);
        }
        const id = `${locale}:${key}`;
        const previous = originOf.get(id);
        if (previous) throw new Error(`Clave "${key}" repetida en ${previous} y ${origin}`);
        originOf.set(id, origin);
        merged[locale][key] = text;
      }
    }
  }
  return merged;
}

type BilingualFile = Partial<Record<Locale, unknown>>;

const uiFiles = import.meta.glob<BilingualFile>('../../ui/i18n.json', {
  eager: true,
  import: 'default',
});
const moduleFiles = import.meta.glob<BilingualFile>('../../modules/*/i18n.json', {
  eager: true,
  import: 'default',
});

const dictionaries = mergeDictionaries([
  { origin: 'src/core/i18n', texts: { es, en } },
  ...Object.values(uiFiles).map((texts) => ({ origin: 'src/ui/i18n.json', prefix: 'ui', texts })),
  ...Object.entries(moduleFiles).map(([path, texts]) => {
    const module = path.split('/').at(-2) ?? '';
    return { origin: `src/modules/${module}/i18n.json`, prefix: module, texts };
  }),
]);

/** Valores de los huecos `{nombre}` de un texto. */
export type TextParams = Readonly<Record<string, string | number>>;

const PLACEHOLDER = /\{([a-zA-Z]\w*)\}/g;

/** Rellena los huecos `{nombre}` de un texto. Falla si falta alguno: no se publica un hueco vacío. */
export function interpolate(text: string, params: TextParams = {}, key = text): string {
  return text.replace(PLACEHOLDER, (_, name: string) => {
    if (!Object.hasOwn(params, name)) throw new Error(`Falta "{${name}}" en el texto "${key}"`);
    return String(params[name]);
  });
}

export interface Translations {
  /** ¿Existe el texto en ese idioma? Sirve para no generar páginas sin traducir. */
  hasText(key: string, locale: Locale): boolean;
  /** ¿Existen todos esos textos en ese idioma? (R-21: la interfaz en inglés también la escribe la banda). */
  hasTexts(keys: Iterable<string>, locale: Locale): boolean;
  /** Texto de una clave con sus huecos rellenos. Falla si no existe: nunca recurre a otro idioma. */
  t(key: string, locale: Locale, params?: TextParams): string;
  /** `t` atado a un idioma: `const tr = translator(locale); tr('ui.menu')`. */
  translator(locale: Locale): (key: string, params?: TextParams) => string;
}

/** Traducciones sobre unos diccionarios ya fusionados. La web usa las de sus archivos (abajo). */
export function createTranslations(dicts: Readonly<Record<Locale, Dictionary>>): Translations {
  // Un texto vacío o de solo espacios no existe (igual que `hasLocale`): no se publica en blanco.
  const hasText = (key: string, locale: Locale) =>
    Object.hasOwn(dicts[locale], key) && !isBlank(dicts[locale][key]);
  const t = (key: string, locale: Locale, params?: TextParams) => {
    if (!hasText(key, locale)) throw new Error(`Falta el texto "${key}" en "${locale}"`);
    return interpolate(dicts[locale][key] as string, params, key);
  };
  return {
    hasText,
    hasTexts: (keys, locale) => [...keys].every((key) => hasText(key, locale)),
    t,
    translator: (locale) => (key, params) => t(key, locale, params),
  };
}

/** Todas las claves y textos de la web por idioma, para el test de aprobación. */
export function allTexts(): Readonly<Record<Locale, Dictionary>> {
  return dictionaries;
}

export const { hasText, hasTexts, t, translator } = createTranslations(dictionaries);
