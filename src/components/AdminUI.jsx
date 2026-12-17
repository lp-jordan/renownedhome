import { useEffect, useRef, useState } from "react";

// Shared admin building blocks. Every admin screen uses these so headers,
// fields, toggles and saving look and behave the same everywhere.
// Styles: src/redesign.css, "Admin" section (.adm-*).

export function Field({ label, value, onChange, multiline = false, type = "text", hint, placeholder, rows = 4, autoComplete }) {
  return (
    <label className={`field ${multiline ? "field--multiline" : ""}`}>
      <span>{label}</span>
      {multiline ? (
        <textarea rows={rows} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {hint ? <small className="adm-hint">{hint}</small> : null}
    </label>
  );
}

// Switch-style boolean control. Every on/off setting in the admin uses this so
// toggles look and line up the same everywhere.
export function Toggle({ label, hint, checked, onChange, disabled = false }) {
  return (
    <label className={`adm-toggle ${disabled ? "is-disabled" : ""}`}>
      <input
        type="checkbox"
        role="switch"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="adm-toggle__track" aria-hidden="true" />
      <span className="adm-toggle__text">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
    </label>
  );
}

export function Card({ title, hint, actions, children, className = "" }) {
  return (
    <section className={`adm-card ${className}`}>
      {title || actions ? (
        <header className="adm-card__head">
          <div>
            {title ? <h3>{title}</h3> : null}
            {hint ? <p className="adm-hint">{hint}</p> : null}
          </div>
          {actions ? <div className="adm-card__actions">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

// One page header for every admin screen: optional back link, title, a meta
// line, and actions on the right. `sticky` pins it while scrolling (editors).
export function AdminHeader({ title, meta, back, actions, sticky = false }) {
  return (
    <header className={`adm-header ${sticky ? "adm-header--sticky" : ""}`}>
      <div className="adm-header__text">
        {back ? (
          <button type="button" className="adm-back" onClick={back.onClick}>
            ← {back.label}
          </button>
        ) : null}
        <h1>{title}</h1>
        {meta ? <div className="adm-header__meta">{meta}</div> : null}
      </div>
      {actions ? <div className="adm-header__actions">{actions}</div> : null}
    </header>
  );
}

// Editors register here while they hold unsaved changes, so switching tabs or
// leaving an editor can ask before throwing work away.
const dirtyEditors = new Set();

export function confirmDiscard() {
  if (!dirtyEditors.size) return true;
  // eslint-disable-next-line no-alert
  const ok = window.confirm("You have unsaved changes. Leave without saving?");
  if (ok) dirtyEditors.clear();
  return ok;
}

// The admin's single save model: edit freely, then Save. `dirty` drives the
// "Unsaved changes" marker; the browser warns before closing a dirty tab.
export function useDraft(source, save, resetKey) {
  const [draft, setDraft] = useState(source);
  const [baseline, setBaseline] = useState(() => JSON.stringify(source ?? null));
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const idRef = useRef({});
  const sourceKey = JSON.stringify(source ?? null);
  const dirty = JSON.stringify(draft ?? null) !== baseline;

  useEffect(() => {
    setDraft(source);
    setBaseline(JSON.stringify(source ?? null));
    setStatus("");
  }, [resetKey]);

  // Pick up server-side changes (derived prices, other saves) when clean.
  useEffect(() => {
    if (!dirty && sourceKey !== baseline) {
      setDraft(source);
      setBaseline(sourceKey);
    }
  }, [sourceKey, dirty]);

  useEffect(() => {
    const id = idRef.current;
    if (dirty) dirtyEditors.add(id);
    else dirtyEditors.delete(id);
    return () => dirtyEditors.delete(id);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function saveNow() {
    if (saving || !dirty) return;
    const snapshot = draft;
    setSaving(true);
    setStatus("Saving…");
    try {
      await save(snapshot);
      setBaseline(JSON.stringify(snapshot ?? null));
      setStatus("Saved");
    } catch (error) {
      setStatus(error.message || "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setDraft(JSON.parse(baseline));
    setStatus("");
  }

  return { draft, setDraft, dirty, status, saving, save: saveNow, discard };
}

export function SaveControls({ editor, label = "Save" }) {
  const failed = editor.status && !["Saving…", "Saved"].includes(editor.status);
  return (
    <>
      <span className={`adm-save-state ${editor.dirty ? "is-dirty" : ""} ${failed ? "is-error" : ""}`}>
        {failed ? editor.status : editor.dirty ? "Unsaved changes" : editor.status === "Saved" ? "All changes saved" : editor.status}
      </span>
      {editor.dirty ? (
        <button type="button" className="button-secondary" onClick={editor.discard} disabled={editor.saving}>
          Discard
        </button>
      ) : null}
      <button type="button" className="button-primary" onClick={editor.save} disabled={!editor.dirty || editor.saving}>
        {editor.saving ? "Saving…" : label}
      </button>
    </>
  );
}

