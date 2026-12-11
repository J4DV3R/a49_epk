import { useEffect, useState } from 'preact/hooks';
import type { PanelCommonTexts } from './clientText';
import {
  listMediaItems,
  mediaFileUrl,
  mediaName,
  type MediaItem,
  type MediaKind,
} from './mediaClient';
import MediaChooser, { MediaThumb } from './MediaChooser';
import type { MediaTexts } from './mediaTexts';

interface Props {
  name: string;
  label: string;
  kind: MediaKind;
  value: string;
  required?: boolean;
  error?: string | undefined;
  csrfToken: string;
  common: PanelCommonTexts;
  texts: MediaTexts;
  onChange: (id: string) => void;
}

/**
 * Campo de un formulario que apunta a un archivo de la biblioteca (cartel, retrato, foto,
 * documento del EPK…): muestra el elegido con su miniatura y abre el selector para cambiarlo o
 * subir uno nuevo. Guarda el id del archivo, como antes se escribía a mano.
 */
export default function MediaField({
  name,
  label,
  kind,
  value,
  required,
  error,
  csrfToken,
  common,
  texts,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<MediaItem | null>(null);
  const fieldId = `pf-${name}`;
  const errId = error ? `${fieldId}-err` : undefined;

  useEffect(() => {
    if (!value) {
      setCurrent(null);
      return;
    }
    if (current?.id === value) return;
    void listMediaItems().then((items) => {
      setCurrent(items?.find((item) => item.id === value) ?? null);
    });
  }, [value]);

  return (
    <div class="panel-field" role="group" aria-labelledby={`${fieldId}-label`}>
      <span id={`${fieldId}-label`} class="panel-label">
        {label}
      </span>
      <input type="hidden" name={name} value={value} />
      <div class="panel-media-field">
        {current ? (
          <a href={mediaFileUrl(current)} target="_blank" rel="noopener" title={texts.open}>
            <MediaThumb item={current} />
          </a>
        ) : (
          <span class="panel-thumb panel-thumb-empty" aria-hidden="true" />
        )}
        <div class="panel-media-field-body">
          <span class={current ? undefined : 'panel-muted'}>
            {current ? mediaName(current) : value || texts.none}
          </span>
          <div class="panel-actions">
            <button
              type="button"
              class="panel-btn panel-btn-ghost"
              aria-describedby={errId}
              onClick={() => setOpen(true)}
            >
              {value ? texts.change : texts.choose}
            </button>
            {value && !required && (
              <button type="button" class="panel-btn panel-btn-ghost" onClick={() => onChange('')}>
                {texts.remove}
              </button>
            )}
          </div>
        </div>
      </div>
      {error && (
        <p class="panel-err" id={errId}>
          {error}
        </p>
      )}
      <MediaChooser
        open={open}
        kind={kind}
        csrfToken={csrfToken}
        common={common}
        texts={texts}
        onSelect={(item) => {
          setCurrent(item);
          onChange(item.id);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
