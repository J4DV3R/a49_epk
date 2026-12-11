import { useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';
import MediaField from './MediaField';
import type { MediaTexts } from './mediaTexts';

type Localized = { es?: string; en?: string };

interface Paragraph {
  key?: string;
  text: Localized;
  lead?: boolean;
}

export interface SectionRecord {
  id: string;
  title: Localized;
  paragraphs: Paragraph[];
  image_id: string | null;
}

export interface SectionTexts {
  titleEs: string;
  titleEn: string;
  titleHint: string;
  paragraphsTitle: string;
  paragraphEs: string;
  paragraphEn: string;
  lead: string;
  fixedParagraph: string;
  addParagraph: string;
  removeParagraph: string;
  moveUp: string;
  moveDown: string;
  image: string;
}

interface Props {
  section: SectionRecord;
  csrfToken: string;
  common: PanelCommonTexts;
  texts: SectionTexts;
  mediaTexts: MediaTexts;
}

/**
 * Editor de un bloque de texto de la web (título, párrafos y foto). Los párrafos con clave los
 * busca la página y no se pueden quitar; la foto se puede cambiar pero no quitar.
 */
export default function SectionEditor({ section, csrfToken, common, texts, mediaTexts }: Props) {
  const [title, setTitle] = useState<Localized>(section.title);
  const [paragraphs, setParagraphs] = useState<Paragraph[]>(section.paragraphs);
  const [imageId, setImageId] = useState(section.image_id ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const setParagraph = (index: number, change: Partial<Paragraph>) =>
    setParagraphs((prev) => prev.map((p, i) => (i === index ? { ...p, ...change } : p)));

  const move = (index: number, delta: -1 | 1) =>
    setParagraphs((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(index + delta, 0, moved);
      return next;
    });

  const clean = (value: Localized): Localized => ({
    es: value.es?.trim() ?? '',
    ...(value.en?.trim() ? { en: value.en.trim() } : {}),
  });

  const save = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await adminRequest(`/api/admin/sections/${encodeURIComponent(section.id)}`, {
      method: 'PATCH',
      body: {
        title: clean(title),
        paragraphs: paragraphs.map((p) => ({
          ...(p.key ? { key: p.key } : {}),
          text: clean(p.text),
          ...(p.lead ? { lead: true } : {}),
        })),
        ...(imageId ? { image_id: imageId } : {}),
      },
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setMsg({ kind: 'ok', text: common.saved });
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  return (
    <form class="panel-form" onSubmit={save}>
      {msg && (
        <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="status">
          {msg.text}
        </p>
      )}

      <div class="panel-field">
        <label for="section-title-es">{texts.titleEs}</label>
        <textarea
          id="section-title-es"
          rows={2}
          required
          aria-describedby="section-title-hint"
          value={title.es ?? ''}
          onInput={(e) => setTitle({ ...title, es: e.currentTarget.value })}
        />
        <p class="panel-muted" id="section-title-hint">
          {texts.titleHint}
        </p>
      </div>
      <div class="panel-field">
        <label for="section-title-en">{texts.titleEn}</label>
        <textarea
          id="section-title-en"
          rows={2}
          value={title.en ?? ''}
          onInput={(e) => setTitle({ ...title, en: e.currentTarget.value })}
        />
      </div>

      {section.image_id !== null && (
        <MediaField
          name="image_id"
          label={texts.image}
          kind="image"
          value={imageId}
          required
          csrfToken={csrfToken}
          common={common}
          texts={mediaTexts}
          onChange={setImageId}
        />
      )}

      <fieldset class="panel-group">
        <legend>{texts.paragraphsTitle}</legend>
        {paragraphs.length === 0 && <p class="panel-muted">{common.empty}</p>}
        {paragraphs.map((p, index) => (
          <div class="panel-group" key={`${index}-${p.key ?? ''}`}>
            {p.key && <p class="panel-muted">{texts.fixedParagraph}</p>}
            <div class="panel-field">
              <label for={`p-${index}-es`}>{`${texts.paragraphEs} ${index + 1}`}</label>
              <textarea
                id={`p-${index}-es`}
                rows={5}
                required
                value={p.text.es ?? ''}
                onInput={(e) =>
                  setParagraph(index, { text: { ...p.text, es: e.currentTarget.value } })
                }
              />
            </div>
            <div class="panel-field">
              <label for={`p-${index}-en`}>{`${texts.paragraphEn} ${index + 1}`}</label>
              <textarea
                id={`p-${index}-en`}
                rows={4}
                value={p.text.en ?? ''}
                onInput={(e) =>
                  setParagraph(index, { text: { ...p.text, en: e.currentTarget.value } })
                }
              />
            </div>
            <label class="panel-field-check">
              <input
                type="checkbox"
                checked={Boolean(p.lead)}
                onChange={(e) => setParagraph(index, { lead: e.currentTarget.checked })}
              />
              {texts.lead}
            </label>
            <div class="panel-actions">
              <button
                type="button"
                class="panel-btn panel-btn-ghost"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                {texts.moveUp}
              </button>
              <button
                type="button"
                class="panel-btn panel-btn-ghost"
                disabled={index === paragraphs.length - 1}
                onClick={() => move(index, 1)}
              >
                {texts.moveDown}
              </button>
              {!p.key && (
                <button
                  type="button"
                  class="panel-btn panel-btn-ghost"
                  onClick={() => setParagraphs((prev) => prev.filter((_, i) => i !== index))}
                >
                  {texts.removeParagraph}
                </button>
              )}
            </div>
          </div>
        ))}
        <div class="panel-actions">
          <button
            type="button"
            class="panel-btn panel-btn-ghost"
            onClick={() => setParagraphs((prev) => [...prev, { text: { es: '' } }])}
          >
            {texts.addParagraph}
          </button>
        </div>
      </fieldset>

      <div class="panel-actions">
        <button type="submit" class="panel-btn" disabled={busy}>
          {busy ? common.saving : common.save}
        </button>
      </div>
    </form>
  );
}
