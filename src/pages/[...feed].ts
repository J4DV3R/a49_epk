import type { APIRoute, GetStaticPaths } from 'astro';
import { LOCALES } from '@core/i18n/locales';
import { langParam } from '@core/i18n/routes';
import type { ModuleContext } from '@core/modules';
import { registry } from '@modules/index';

/**
 * Feeds que declaran los módulos con `render` (RSS de noticias, RF-10). Solo se generan en los
 * idiomas con ruta y mientras el módulo sea visible: sin noticias no hay `/noticias/rss.xml`.
 */
const CONTENT_TYPES = {
  rss: 'application/rss+xml; charset=utf-8',
  ics: 'text/calendar; charset=utf-8',
} as const;

export const getStaticPaths = (async () => {
  const paths = await Promise.all(
    LOCALES.map(async (locale) =>
      (await registry.visible({ locale })).flatMap((m) =>
        (m.feeds ?? []).flatMap((feed) => {
          const path = feed.path[locale];
          const render = feed.render;
          return path && render
            ? [
                {
                  // Con el prefijo del idioma: `noticias/rss.xml`, `en/news/rss.xml`.
                  params: { feed: [langParam(locale), path].filter(Boolean).join('/') },
                  props: { locale, type: feed.type, render },
                },
              ]
            : [];
        }),
      ),
    ),
  );
  return paths.flat();
}) satisfies GetStaticPaths;

interface Props {
  locale: ModuleContext['locale'];
  type: keyof typeof CONTENT_TYPES;
  render: (ctx: ModuleContext) => Promise<string>;
}

export const GET: APIRoute<Props> = async ({ props }) =>
  new Response(await props.render({ locale: props.locale }), {
    headers: { 'Content-Type': CONTENT_TYPES[props.type] },
  });
