import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { FieldSpec } from '@ui/form/fields';
import { adminRequest } from './api';
import {
  changedFields,
  formValuesToPayload,
  payloadToFormValues,
  type FormValue,
  type FormValues,
} from './formSchema';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';
import MediaField from './MediaField';
import { mediaFieldKind } from './mediaFields';
import type { MediaTexts } from './mediaTexts';

interface Props {
  moduleKey: string;
  fields: readonly FieldSpec[];
  labels: Readonly<Record<string, string>>;
  options: Readonly<Record<string, string>>;
  initialRecord?: Record<string, unknown> | null;
  recordId?: string | null;
  csrfToken: string;
  common: PanelCommonTexts;
  texts: {
    listHint: string;
    fieldInvalid: string;
  };
  /** Textos del selector de media (campos de foto o documento). */
  mediaTexts: MediaTexts;
}

function renderControl(
  spec: FieldSpec,
  label: string,
  value: FormValue | undefined,
  error: string | undefined,
  optionLabels: Readonly<Record<string, string>>,
  listHint: string,
  onChange: (name: string, next: FormValue) => void,
) {
  const id = `pf-${spec.name}`;
  const errId = error ? `${id}-err` : undefined;
  const hintId = spec.kind === 'list' ? `${id}-hint` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  const strValue = typeof value === 'string' ? value : '';

  if (spec.kind === 'hidden') {
    return <input key={spec.name} type="hidden" name={spec.name} value={strValue} />;
  }

  if (spec.kind === 'checkbox') {
    return (
      <div class="panel-field" key={spec.name}>
        <label class="panel-field-check" for={id}>
          <input
            id={id}
            name={spec.name}
            type="checkbox"
            checked={Boolean(value)}
            required={spec.required}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange(spec.name, e.currentTarget.checked)}
          />
          <span>{label}</span>
        </label>
        {error && (
          <p class="panel-err" id={errId}>
            {error}
          </p>
        )}
      </div>
    );
  }

  if (spec.kind === 'select') {
    return (
      <div class="panel-field" key={spec.name}>
        <label for={id}>{label}</label>
        <select
          id={id}
          name={spec.name}
          value={strValue}
          required={spec.required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(spec.name, e.currentTarget.value)}
        >
          {(!spec.required || !strValue) && <option value="">—</option>}
          {(spec.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {optionLabels[opt] ?? opt}
            </option>
          ))}
        </select>
        {error && (
          <p class="panel-err" id={errId}>
            {error}
          </p>
        )}
      </div>
    );
  }

  if (spec.kind === 'textarea' || spec.kind === 'list') {
    return (
      <div class="panel-field" key={spec.name}>
        <label for={id}>{label}</label>
        {spec.kind === 'list' && (
          <span class="panel-muted" id={hintId}>
            {listHint}
          </span>
        )}
        <textarea
          id={id}
          name={spec.name}
          rows={spec.kind === 'list' ? 4 : 5}
          value={strValue}
          required={spec.required}
          minLength={spec.minLength}
          maxLength={spec.maxLength}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onInput={(e) => onChange(spec.name, e.currentTarget.value)}
        />
        {error && (
          <p class="panel-err" id={errId}>
            {error}
          </p>
        )}
      </div>
    );
  }

  const inputType =
    spec.kind === 'number'
      ? 'number'
      : spec.kind === 'email'
        ? 'email'
        : spec.kind === 'url'
          ? 'url'
          : spec.kind === 'date'
            ? 'date'
            : spec.kind === 'datetime'
              ? 'datetime-local'
              : 'text';

  return (
    <div class="panel-field" key={spec.name}>
      <label for={id}>{label}</label>
      <input
        id={id}
        name={spec.name}
        type={inputType as 'text'}
        value={strValue}
        required={spec.required}
        minLength={spec.minLength}
        maxLength={spec.maxLength}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        onInput={(e) => onChange(spec.name, e.currentTarget.value)}
      />
      {error && (
        <p class="panel-err" id={errId}>
          {error}
        </p>
      )}
    </div>
  );
}

export default function SchemaForm({
  moduleKey,
  fields,
  labels,
  options,
  initialRecord = null,
  recordId = null,
  csrfToken,
  common,
  texts,
  mediaTexts,
}: Props) {
  const [values, setValues] = useState<FormValues>(() =>
    payloadToFormValues(fields, initialRecord),
  );
  /** Lo último guardado, en la forma en que se envía: para mandar solo los campos cambiados. */
  const [saved, setSaved] = useState(() => formValuesToPayload(fields, values, initialRecord));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const onChange = (name: string, next: FormValue) => {
    setValues((prev) => ({ ...prev, [name]: next }));
  };

  const renderField = (spec: FieldSpec): JSX.Element => {
    if (spec.kind === 'localized' && spec.fields?.length === 1 && spec.fields[0]) {
      const child = spec.fields[0];
      const err = fieldErrors[spec.name] ?? fieldErrors[child.name];
      return renderControl(
        child,
        labels[spec.name] ?? labels[child.name] ?? spec.name,
        values[child.name],
        err,
        options,
        texts.listHint,
        onChange,
      );
    }

    if ((spec.kind === 'group' || spec.kind === 'localized') && spec.fields) {
      return (
        <fieldset class="panel-group" key={spec.name}>
          <legend>{labels[spec.name] ?? spec.name}</legend>
          {spec.fields.map((child) => renderField(child))}
        </fieldset>
      );
    }

    const mediaKind = mediaFieldKind(moduleKey, spec.name);
    if (mediaKind) {
      const current = values[spec.name];
      return (
        <MediaField
          key={spec.name}
          name={spec.name}
          label={labels[spec.name] ?? spec.name}
          kind={mediaKind}
          value={typeof current === 'string' ? current : ''}
          required={spec.required}
          error={fieldErrors[spec.name]}
          csrfToken={csrfToken}
          common={common}
          texts={mediaTexts}
          onChange={(id) => onChange(spec.name, id)}
        />
      );
    }

    return renderControl(
      spec,
      labels[spec.name] ?? spec.name,
      values[spec.name],
      fieldErrors[spec.name],
      options,
      texts.listHint,
      onChange,
    );
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setFieldErrors({});

    const payload = formValuesToPayload(fields, values, initialRecord);
    const body = recordId ? changedFields(saved, payload) : payload;
    // Sin cambios no se envía nada: ya está guardado y no hace falta publicar la web otra vez.
    if (recordId && Object.keys(body).length === 0) {
      setStatusMsg({ kind: 'ok', text: common.saved });
      return;
    }
    setBusy(true);
    setStatusMsg(null);

    const url = recordId ? `/api/admin/${moduleKey}/${recordId}` : `/api/admin/${moduleKey}`;
    const method = recordId ? 'PATCH' : 'POST';
    const res = await adminRequest<{ item: { id?: string } }>(url, {
      method,
      body,
      csrfToken,
    });
    setBusy(false);

    if (res.ok) {
      setSaved(payload);
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      if (!recordId && typeof res.data.item?.id === 'string') {
        window.location.href = `/admin/${moduleKey}/${res.data.item.id}`;
        return;
      }
      setStatusMsg({ kind: 'ok', text: common.saved });
      return;
    }

    if (res.fields?.length) {
      const nextErrors: Record<string, string> = {};
      for (const field of res.fields) {
        nextErrors[field] = texts.fieldInvalid;
        // El error de un elemento de una lista (`lineup.0`) se enseña en su campo.
        nextErrors[field.split('.')[0] ?? field] = texts.fieldInvalid;
      }
      setFieldErrors(nextErrors);
    }
    setStatusMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const handleDelete = async () => {
    if (!recordId) return;
    setBusy(true);
    const res = await adminRequest(`/api/admin/${moduleKey}/${recordId}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      window.location.href = `/admin/${moduleKey}`;
      return;
    }
    setStatusMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  return (
    <form class="panel-form" onSubmit={handleSubmit}>
      {statusMsg && (
        <p class={statusMsg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
          {statusMsg.text}
        </p>
      )}

      {fields.map((spec) => renderField(spec))}

      <div class="panel-actions">
        <button type="submit" class="panel-btn" disabled={busy}>
          {busy ? common.saving : common.save}
        </button>
        <a href={`/admin/${moduleKey}`} class="panel-btn panel-btn-ghost">
          {common.back}
        </a>
        {recordId && !confirmingDelete && (
          <button
            type="button"
            class="panel-btn panel-btn-ghost"
            onClick={() => setConfirmingDelete(true)}
          >
            {common.del}
          </button>
        )}
        {recordId && confirmingDelete && (
          <>
            <button type="button" class="panel-btn" disabled={busy} onClick={handleDelete}>
              {common.confirmDelete}
            </button>
            <button
              type="button"
              class="panel-btn panel-btn-ghost"
              onClick={() => setConfirmingDelete(false)}
            >
              {common.cancel}
            </button>
          </>
        )}
      </div>
    </form>
  );
}
