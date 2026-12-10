import { describe, expect, it } from 'vitest';
import type { Media } from '@core/content/media';
import { mediaSchema } from '@core/content/media';
import { sectionSchema } from '@core/content/sections';
import { readZip } from '@core/files/testing';
import { epkContent, hasEpkContent } from './content';
import moduleDef from './index';
import { kitZip } from './kit';
import { kitZipPath } from './routes';
import { epkAssetSchema, type EpkAsset } from './schema';
import { downloadName, epkBios, epkFiles, formatSize } from './view';

const media = new Map<string, Media>(
  [
    {
      id: 'rider-pdf',
      kind: 'document',
      path: '/media/docs/rider.pdf',
      content_type: 'application/pdf',
      size: 120_000,
      alt: { es: 'Rider' },
    },
    {
      id: 'foto',
      kind: 'image',
      path: '/img/banda-directo-2000.webp',
      content_type: 'image/webp',
      width: 2000,
      height: 1125,
      alt: { es: 'Foto' },
    },
  ].map((m) => [m.id, mediaSchema.parse(m)]),
);
const asset = (over: Partial<EpkAsset> & Pick<EpkAsset, 'id' | 'kind' | 'media_id'>) =>
  epkAssetSchema.parse({
    title: { es: `Archivo ${over.id}` },
    sort_order: 0,
    status: 'published',
    ...over,
  });

describe('módulo epk', () => {
  it('hoy tiene la bio corta, el dossier y el rider técnico, y con ellos es visible', async () => {
    const content = await epkContent('es');
    expect(content.bios).toEqual([
      {
        id: 'bio-corta',
        title: 'Bio corta',
        paragraphs: [
          expect.stringMatching(/^A-49 es una banda de Sevilla .* Malandar Music Club\.$/),
        ],
      },
    ]);
    expect(content.kit).toEqual([
      {
        id: 'dossier',
        kind: 'dossier',
        title: 'Dossier de banda',
        href: '/media/docs/a49-dossier.pdf',
        filename: 'a49-dossier.pdf',
        contentType: 'application/pdf',
        size: expect.any(Number),
        version: undefined,
        issuedOn: undefined,
      },
    ]);
    expect(content.docs).toEqual([
      {
        id: 'rider-tecnico',
        kind: 'rider',
        title: 'Rider técnico',
        href: '/media/docs/a49-rider-tecnico.pdf',
        filename: 'a49-rider-tecnico.pdf',
        contentType: 'application/pdf',
        size: expect.any(Number),
        version: undefined,
        issuedOn: '2026-12-10',
      },
    ]);
    expect(hasEpkContent(content)).toBe(true);
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(true);
    expect(await moduleDef.isVisible({ locale: 'en' })).toBe(false);
  });

  it('las bios salen de las secciones bio-corta y bio-larga publicadas, en ese orden', () => {
    const section = (id: string, status = 'published') =>
      sectionSchema.parse({
        id,
        sort_order: 0,
        title: { es: id },
        paragraphs: [{ text: { es: `Texto de ${id}` } }],
        status,
      });
    const bios = epkBios(
      [section('bio-larga'), section('banda'), section('bio-corta', 'draft')],
      'es',
    );
    expect(bios).toEqual([
      { id: 'bio-larga', title: 'bio-larga', paragraphs: ['Texto de bio-larga'] },
    ]);
    expect(epkBios([section('bio-corta')], 'en')).toEqual([]);
  });

  it('solo publica los documentos aprobados, con versión, fecha y nombre de descarga', () => {
    const files = epkFiles(
      [
        asset({
          id: 'rider',
          kind: 'rider',
          media_id: 'rider-pdf',
          version: '7',
          issued_on: '2026-12-06',
        }),
        asset({ id: 'hospitality', kind: 'hospitality', media_id: 'rider-pdf', status: 'draft' }),
        asset({ id: 'sin-archivo', kind: 'stage_plot', media_id: 'no-existe' }),
      ],
      media,
      'es',
    );
    expect(files).toEqual([
      {
        id: 'rider',
        kind: 'rider',
        title: 'Archivo rider',
        href: '/media/docs/rider.pdf',
        filename: 'a49-rider-v7.pdf',
        contentType: 'application/pdf',
        size: 120_000,
        version: '7',
        issuedOn: '2026-12-06',
      },
    ]);
  });

  it('nombre de descarga limpio y tamaño legible', () => {
    const photo = media.get('foto') as Media;
    expect(downloadName(asset({ id: 'foto', kind: 'photo', media_id: 'foto' }), photo)).toBe(
      'a49-foto.webp',
    );
    expect(
      downloadName(asset({ id: 'r', kind: 'rider', media_id: 'foto', version: '2026 / 1' }), photo),
    ).toBe('a49-r-v2026-1.webp');
    expect(formatSize(120_000, 'es')).toBe('117 KB');
    expect(formatSize(2_500_000, 'es')).toBe('2,4 MB');
  });

  it('el ZIP del kit lleva cada archivo con su nombre de descarga', async () => {
    const files = epkFiles([asset({ id: 'foto', kind: 'photo', media_id: 'foto' })], media, 'es');
    const zip = await kitZip(files);
    const entries = readZip(zip);
    expect(entries.map((e) => e.name)).toEqual(['a49-foto.webp']);
    expect(entries[0]?.size).toBeGreaterThan(1000);
    expect(kitZipPath('es')).toBe('/epk/a49-kit-de-prensa.zip');
  });
});
