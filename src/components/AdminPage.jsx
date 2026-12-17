import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import AssetVariantEditorModal from "./AssetVariantEditorModal";
import { AssetField, AssetPickerModal, isImageAsset, isPdfAsset } from "./AssetField";
import DeliveryAdmin from "./DeliveryAdmin";
import ShareLinksAdmin from "./ShareLinksAdmin";
import FunnelAdmin from "./FunnelAdmin";
import ReaderPagesCard from "./ReaderPagesCard";
import { usePageSeo } from "../lib/seo";
import { AdminHeader, Card, Field, SaveControls, Toggle, confirmDiscard, useDraft } from "./AdminUI";

function formatDateTime(dateString) {
  if (!dateString) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(dateString));
}

function formatLetterPreview(message) {
  const normalized = (message || "").replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "No message provided.";
  }

  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}

function formatRelativeTime(dateString) {
  if (!dateString) {
    return "";
  }

  const date = new Date(dateString);
  const diffMs = date.getTime() - Date.now();
  const diffMinutes = Math.round(diffMs / (1000 * 60));
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const ranges = [
    { limit: 60, value: diffMinutes, unit: "minute" },
    { limit: 1440, value: Math.round(diffMinutes / 60), unit: "hour" },
    { limit: 43200, value: Math.round(diffMinutes / 1440), unit: "day" },
    { limit: 525600, value: Math.round(diffMinutes / 43200), unit: "month" },
  ];
  const match = ranges.find((range) => Math.abs(diffMinutes) < range.limit);

  if (match) {
    return formatter.format(match.value, match.unit);
  }

  return formatter.format(Math.round(diffMinutes / 525600), "year");
}

// Sale toggle shared by issue prices and the bundle price: enabling it and
// saving derives a discounted Stripe Price from the current base price
// server-side (see ensureSalePrice in server.js) — the base price is never
// edited or deleted, so toggling off always reverts cleanly.
function SaleFields({ sale, onChange }) {
  const current = sale || { enabled: false, percent: 20 };
  const hint =
    current.enabled && current.priceId && current.percentApplied === current.percent
      ? "Sale price is live in Stripe."
      : current.enabled
        ? "Save to create the discounted Stripe price."
        : "Creates a discounted Stripe price from the base price.";
  return (
    <div className="adm-stack">
      <Toggle
        label="On sale"
        hint={hint}
        checked={current.enabled}
        onChange={(enabled) => onChange({ ...current, enabled })}
      />
      {current.enabled ? (
        <Field
          label="Percent off"
          type="number"
          value={String(current.percent ?? 20)}
          onChange={(v) => onChange({ ...current, percent: Number(v) || 0 })}
        />
      ) : null}
    </div>
  );
}

function normalizeFolderName(value) {
  return String(value || "").trim();
}

function ImageReplaceRow({ label, value, assets, onReplace, buttonLabel = "Replace" }) {
  const imageAssets = assets.filter(isImageAsset);
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <div className="workspace-image-row">
      <div className="workspace-image-row__copy">
        <h3>{label}</h3>
        {value ? (
          <img className="workspace-image-row__preview" src={value} alt={label} />
        ) : (
          <div className="workspace-image-row__empty">No image assigned</div>
        )}
      </div>
      <button className="button-secondary workspace-image-row__button" type="button" onClick={() => setPickerOpen(true)}>
        {buttonLabel}
      </button>
      <AssetPickerModal
        title={`Choose ${label}`}
        assets={imageAssets}
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(nextValue) => {
          onReplace(nextValue);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

function IssueGalleryManager({
  featuredImage,
  galleryImages,
  assets,
  onChangeFeatured,
  onChangeGallery,
}) {
  const imageAssets = assets.filter(isImageAsset);
  const [pickerOpen, setPickerOpen] = useState(false);
  const managedImages = uniqueItems([featuredImage, ...galleryImages]);

  function addGalleryImage(value) {
    onChangeGallery(uniqueItems([...managedImages, value]));
  }

  function removeGalleryImage(value) {
    onChangeGallery(managedImages.filter((image) => image !== value));
    if (featuredImage === value) {
      onChangeFeatured("");
    }
  }

  return (
    <div className="workspace-gallery-manager">
      <div className="workspace-gallery-manager__header">
        <p className="adm-hint">
          Art shown in the issue page gallery and its preview reader. The featured image leads the issue page.
        </p>
        <button className="button-secondary" type="button" onClick={() => setPickerOpen(true)}>
          Add image
        </button>
      </div>
      <div className="workspace-gallery-manager__items">
        {managedImages.map((image, index) => (
          <div key={`${image}-${index}`} className="workspace-gallery-item">
            <div className="workspace-gallery-item__media">
              <img className="workspace-gallery-item__preview" src={image} alt={`Gallery image ${index + 1}`} />
              <div className="workspace-gallery-item__overlay">
                <button
                  className={`workspace-gallery-item__pill ${featuredImage === image ? "is-active" : ""}`}
                  type="button"
                  onClick={() => onChangeFeatured(featuredImage === image ? "" : image)}
                  aria-label={featuredImage === image ? "Remove featured image" : "Make featured image"}
                  title={featuredImage === image ? "Featured image" : "Make featured"}
                >
                  {featuredImage === image ? "Featured" : "Feature"}
                </button>
                <button
                  className="workspace-gallery-item__pill"
                  type="button"
                  onClick={() => removeGalleryImage(image)}
                  aria-label="Remove image"
                  title="Remove image"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
        {!managedImages.length ? (
          <p className="workspace-empty-state">No issue images yet. Add one from the library to populate the issue page and reader.</p>
        ) : null}
      </div>
      <AssetPickerModal
        title="Add issue image"
        assets={imageAssets}
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(nextValue) => {
          addGalleryImage(nextValue);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

function AccordionSection({ title, summary, defaultOpen = false, children, helperText }) {
  return (
    <details className="editor-section" open={defaultOpen}>
      <summary className="editor-section__summary">
        <span className="editor-section__title-wrap">
          <span className="editor-section__title">{title}</span>
          {summary ? <span className="editor-section__summary-text">{summary}</span> : null}
        </span>
      </summary>
      <div className="editor-section__body">
        {helperText ? <p className="field-help">{helperText}</p> : null}
        {children}
      </div>
    </details>
  );
}

const HOME_PANEL_ORDER = ["/read", "/meet", "/letters", "/shop"];
const HOME_PANEL_DEFAULTS = {
  "/read": { label: "Read", href: "/read", size: "wide" },
  "/meet": { label: "Meet", href: "/meet", size: "wide-half" },
  "/letters": { label: "Letters", href: "/letters", size: "standard" },
  "/shop": { label: "Shop", href: "/shop", size: "standard" },
};

function getHomePanels(page) {
  const existingPanels = Array.isArray(page?.content?.panels) ? page.content.panels : [];

  return HOME_PANEL_ORDER.map((href) => {
    const existing = existingPanels.find((panel) => panel.href === href);
    return {
      ...HOME_PANEL_DEFAULTS[href],
      ...existing,
    };
  });
}

function uniqueItems(items) {
  return [...new Set(items.filter(Boolean))];
}

function PageEditor({ pages, assets, onSave, title = "Pages", teamMembers = [], onSaveTeamMember }) {
  const selectedPage = pages[0];
  const [draft, setDraft] = useState(selectedPage);
  const [saveStatus, setSaveStatus] = useState("");

  useEffect(() => {
    setDraft(selectedPage);
    setSaveStatus("");
  }, [selectedPage]);

  async function saveNextDraft(nextDraft, statusLabel = "Image updated.") {
    setDraft(nextDraft);
    setSaveStatus("Updating image...");
    try {
      await onSave(nextDraft);
      setSaveStatus(statusLabel);
    } catch (error) {
      setSaveStatus(error.message || "Unable to update image.");
    }
  }

  function buildDraft(path, value) {
    const next = structuredClone(draft);
    let cursor = next;
    for (let index = 0; index < path.length - 1; index += 1) {
      cursor = cursor[path[index]];
    }
    cursor[path[path.length - 1]] = value;
    return next;
  }

  async function update(path, value, statusLabel) {
    if (!draft) {
      return;
    }

    await saveNextDraft(buildDraft(path, value), statusLabel);
  }

  async function updateHomePanelImage(panelHref, image) {
    if (!draft) {
      return;
    }

    const nextDraft = structuredClone(draft);
    const panels = Array.isArray(nextDraft.content?.panels) ? nextDraft.content.panels : [];
    const existingIndex = panels.findIndex((panel) => panel.href === panelHref);

    if (existingIndex >= 0) {
      panels[existingIndex] = {
        ...panels[existingIndex],
        ...HOME_PANEL_DEFAULTS[panelHref],
        image,
      };
    } else {
      panels.push({
        ...HOME_PANEL_DEFAULTS[panelHref],
        image,
      });
    }

    nextDraft.content.panels = panels;
    await saveNextDraft(nextDraft, `${HOME_PANEL_DEFAULTS[panelHref].label} image updated.`);
  }

  if (!draft) {
    return null;
  }

  const homePanels = draft.slug === "/" ? getHomePanels(draft) : [];

  return (
    <section className="adm-page">
      <AdminHeader
        title={draft.title || title}
        meta={
          <>
            <span>{draft.slug || "/"}</span>
            <span>{draft.status === "published" ? "Published" : "Draft"}</span>
            {saveStatus ? <span className="adm-save-state">{saveStatus}</span> : null}
          </>
        }
      />
      <p className="adm-note">Text on this page lives in code. Images here save as soon as you pick one.</p>

      <Card title="Images">
        <div className="workspace-image-list">
          <ImageReplaceRow
            label="Background image"
            value={draft.hero?.backgroundImage || ""}
            assets={assets}
            onReplace={(value) => update(["hero", "backgroundImage"], value, "Background image updated.")}
          />
          {draft.hero?.titleImage ? (
            <ImageReplaceRow
              label="Title image"
              value={draft.hero.titleImage}
              assets={assets}
              onReplace={(value) => update(["hero", "titleImage"], value, "Title image updated.")}
            />
          ) : null}
          {homePanels.map((panel) => (
            <ImageReplaceRow
              key={panel.href}
              label={`${panel.label} panel image`}
              value={panel.image || ""}
              assets={assets}
              onReplace={(value) => updateHomePanelImage(panel.href, value)}
            />
          ))}
        </div>
      </Card>

      {teamMembers.length ? (
        <div className="adm-stack">
          <h2 className="adm-section-title">Team</h2>
          {teamMembers.map((member) => (
            <TeamMemberCard key={member.id} member={member} assets={assets} onSave={onSaveTeamMember} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function TeamMemberCard({ member, assets, onSave }) {
  const editor = useDraft(member, onSave, member.id);
  const draft = editor.draft;
  const set = (field) => (value) => editor.setDraft((current) => ({ ...current, [field]: value }));
  return (
    <Card title={member.name || "Team member"} actions={<SaveControls editor={editor} />}>
      <div className="adm-team">
        <AssetField label="Photo" value={draft.image || ""} assets={assets} filter="image" onChange={set("image")} />
        <div className="adm-stack">
          <div className="adm-grid-2">
            <Field label="Name" value={draft.name || ""} onChange={set("name")} />
            <Field label="Role" value={draft.role || ""} onChange={set("role")} />
          </div>
          <Field label="Bio" multiline rows={5} value={draft.bio || ""} onChange={set("bio")} />
        </div>
      </div>
    </Card>
  );
}

function IssueEditor({ issue, assets, onSave, onAdminData, onBack }) {
  const editor = useDraft(issue, onSave, issue?.id);
  const draft = editor.draft;

  if (!draft) return null;

  const shop = draft.shop || {};
  const set = (field) => (value) => editor.setDraft((d) => ({ ...d, [field]: value }));
  const setShop = (field) => (value) => editor.setDraft((d) => ({ ...d, shop: { ...(d.shop || {}), [field]: value } }));
  const priceNote = (priceId, price) =>
    priceId ? (price ? `Live price: ${price}` : "This Price ID wasn't found in Stripe.") : "Paste a Stripe Price ID to sell this format.";
  const focalY = Number.isFinite(draft.carouselFocalY) ? draft.carouselFocalY : 22;

  return (
    <section className="adm-page">
      <AdminHeader
        sticky
        back={{ label: "Products", onClick: onBack }}
        title={draft.title || "Untitled issue"}
        meta={
          <>
            <span>{draft.slug}</span>
            <span className={`adm-chip ${draft.status === "published" ? "adm-chip--ok" : ""}`}>
              {draft.status === "published" ? "Published" : "Draft"}
            </span>
            <span className={`adm-chip ${shop.listedInShop ? "adm-chip--ok" : ""}`}>
              {shop.listedInShop ? "In shop" : "Not in shop"}
            </span>
            {draft.isFree ? <span className="adm-chip adm-chip--accent">Free</span> : null}
          </>
        }
        actions={<SaveControls editor={editor} />}
      />

      <div className="adm-editor">
        <div className="adm-editor__main">
          <Card title="Details" className="adm-o2">
            <div className="adm-grid-2">
              <Field label="Title" value={draft.title || ""} onChange={set("title")} />
              <Field label="Short label" hint="e.g. Chapter 1" value={draft.shortLabel || ""} onChange={set("shortLabel")} />
              <Field label="Release date" value={draft.releaseDate || ""} onChange={set("releaseDate")} />
              <Field label="Writer" value={draft.writer || ""} onChange={set("writer")} />
              <Field label="Artist" value={draft.artist || ""} onChange={set("artist")} />
              <Field label="Colorist" value={draft.colorist || ""} onChange={set("colorist")} />
            </div>
            <Field label="Description" multiline rows={6} value={draft.description || ""} onChange={set("description")} />
            <Field
              label="Homepage blurb"
              hint="Shown under the cover on the homepage. Leave empty to use the first line of the description."
              multiline
              rows={3}
              value={draft.homeHook || ""}
              onChange={set("homeHook")}
            />
          </Card>

          <Card title="Cover" className="adm-o5">
            <div className="adm-cover">
              <AssetField
                label="Cover image"
                value={draft.coverImage || ""}
                assets={assets}
                filter="image"
                onChange={(v) => editor.setDraft((d) => ({ ...d, coverImage: v, featuredImage: v }))}
              />
              <div className="adm-stack">
                <span className="adm-label">Homepage crop</span>
                <div
                  className="cover-focal-editor__preview"
                  style={{
                    backgroundImage: draft.coverImage ? `url(${draft.coverImage})` : "none",
                    backgroundPositionY: `${focalY}%`,
                  }}
                />
                <input
                  className="adm-range"
                  type="range"
                  min="0"
                  max="100"
                  value={focalY}
                  aria-label="Homepage crop position"
                  onChange={(e) => set("carouselFocalY")(Number(e.target.value))}
                />
                <small className="adm-hint">The homepage shows the cover as a 16:9 strip. Slide to choose which part.</small>
              </div>
            </div>
          </Card>

          <Card title="Gallery" className="adm-o6">
            <IssueGalleryManager
              featuredImage={draft.featuredImage || draft.coverImage || ""}
              galleryImages={draft.heroAssets || []}
              assets={assets}
              onChangeFeatured={(value) => editor.setDraft((d) => ({ ...d, featuredImage: value, coverImage: value }))}
              onChangeGallery={(value) => editor.setDraft((d) => ({ ...d, heroAssets: value }))}
            />
          </Card>

          <ReaderPagesCard issue={issue} onAdminData={onAdminData} className="adm-o7" />
        </div>

        <aside className="adm-editor__side">
          <Card title="Visibility" className="adm-o1">
            <Toggle
              label="Published"
              hint="The issue page is live on the site."
              checked={draft.status === "published"}
              onChange={(on) => set("status")(on ? "published" : "draft")}
            />
            <Toggle label="Listed in shop" hint="Shows on /shop and can be bought." checked={shop.listedInShop} onChange={setShop("listedInShop")} />
            <Toggle
              label="Free to read in full"
              hint="No paywall in the issue reader. Required for /read."
              checked={draft.isFree}
              onChange={set("isFree")}
            />
            {!draft.isFree ? (
              <Field
                label="Free preview pages"
                type="number"
                value={String(draft.previewPageLimit ?? 5)}
                onChange={(v) => set("previewPageLimit")(Number(v) || 5)}
              />
            ) : null}
          </Card>

          <Card title="Digital" className="adm-o3" hint={priceNote(shop.digitalPriceId, shop.digitalPrice)}>
            <Field label="Stripe Price ID" placeholder="price_…" value={shop.digitalPriceId || ""} onChange={setShop("digitalPriceId")} />
            <AssetField label="Download PDF" value={shop.digitalAssetId || ""} assets={assets} filter="pdf" onChange={setShop("digitalAssetId")} />
            <SaleFields sale={shop.digitalSale} onChange={setShop("digitalSale")} />
          </Card>

          <Card title="Physical" className="adm-o4" hint={priceNote(shop.physicalPriceId, shop.physicalPrice)}>
            <Field label="Stripe Price ID" placeholder="price_…" value={shop.physicalPriceId || ""} onChange={setShop("physicalPriceId")} />
            <Field
              label="Stock remaining"
              hint="Leave blank for unlimited."
              type="number"
              value={shop.physicalStock != null ? String(shop.physicalStock) : ""}
              onChange={(v) => setShop("physicalStock")(v.trim() === "" ? null : Math.max(Math.trunc(Number(v)) || 0, 0))}
            />
            <SaleFields sale={shop.physicalSale} onChange={setShop("physicalSale")} />
          </Card>

          <details className="adm-card adm-advanced adm-o8">
            <summary>Advanced</summary>
            <div className="adm-stack">
              <Field
                label="External buy link"
                hint="Used for the buy button when no Stripe Price ID is set (pre-launch, Kickstarter)."
                value={shop.externalUrl || ""}
                onChange={setShop("externalUrl")}
              />
              <Field label="Preview button label" value={draft.previewLabel || ""} onChange={set("previewLabel")} />
              <Field label="Preview link" value={draft.previewUrl || ""} onChange={set("previewUrl")} />
              <Field label="Reader button label" value={draft.readerLabel || ""} onChange={set("readerLabel")} />
              <Field label="Reader PDF link" value={draft.readerPdfUrl || ""} onChange={set("readerPdfUrl")} />
            </div>
          </details>
        </aside>
      </div>
    </section>
  );
}

function LettersAdmin({ letters, onSave }) {
  const activeLetters = letters
    .filter((letter) => letter.status !== "archived")
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  const archivedLetters = letters
    .filter((letter) => letter.status === "archived")
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  const defaultLetter = activeLetters[0] || letters[0];
  const [selectedId, setSelectedId] = useState(defaultLetter?.id || "");
  const [showArchived, setShowArchived] = useState(false);
  const selected =
    activeLetters.find((letter) => letter.id === selectedId) ||
    archivedLetters.find((letter) => letter.id === selectedId) ||
    activeLetters[0] ||
    archivedLetters[0] ||
    letters[0];
  const [draft, setDraft] = useState(selected);
  const [search, setSearch] = useState("");
  const [replyText, setReplyText] = useState(selected?.editorReply || "");
  const [moderatedView, setModeratedView] = useState("approved");
  const replyRef = useRef(null);

  useEffect(() => {
    if (!letters.length) {
      if (selectedId) {
        setSelectedId("");
      }
      return;
    }

    const letterStillExists =
      activeLetters.some((letter) => letter.id === selectedId) ||
      archivedLetters.some((letter) => letter.id === selectedId);

    if (!selected || !letterStillExists) {
      setSelectedId(defaultLetter?.id || activeLetters[0]?.id || archivedLetters[0]?.id || letters[0]?.id || "");
    }
  }, [activeLetters, archivedLetters, defaultLetter, letters, selected, selectedId]);

  useEffect(() => {
    setDraft(selected);
    setReplyText(selected?.editorReply || "");
  }, [selected]);

  const [replyStatus, setReplyStatus] = useState("");
  const autosave = { status: replyStatus, setStatus: setReplyStatus };

  async function persistDraft(nextDraft) {
    setDraft(nextDraft);
    autosave.setStatus("Saving...");

    try {
      await onSave(nextDraft);
      autosave.setStatus("Saved");
    } catch (error) {
      autosave.setStatus(error.message || "Error");
    }
  }

  if (!draft) {
    return null;
  }

  const filteredLetters = activeLetters.filter((letter) =>
    [letter.name, letter.email, letter.message, letter.issueLabel]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  const filteredPendingLetters = filteredLetters.filter(
    (letter) => letter.status !== "approved" && letter.status !== "rejected"
  );
  const filteredModeratedLetters = filteredLetters.filter((letter) => letter.status === moderatedView);
  const filteredArchivedLetters = archivedLetters.filter((letter) =>
    [letter.name, letter.email, letter.message, letter.issueLabel]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  async function handleReplySend() {
    await persistDraft({
      ...draft,
      editorReply: replyText,
    });
  }

  async function handleStatusChange(status) {
    await persistDraft({
      ...draft,
      status,
      featured: status === "approved" ? draft.featured : false,
      publishedAt:
        status === "approved" ? draft.publishedAt || new Date().toISOString() : draft.publishedAt,
    });
  }

  async function handleFeatureChange(featured) {
    await persistDraft({
      ...draft,
      status: "approved",
      featured,
      publishedAt: draft.publishedAt || new Date().toISOString(),
    });
  }

  async function handleArchive() {
    setShowArchived(true);
    await persistDraft({
      ...draft,
      status: "archived",
    });
  }

  return (
    <section className="workspace-grid">
      <aside className="workspace-list">
        <label className="workspace-search">
          <span>Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search letters"
          />
        </label>
        <div className="workspace-list__items workspace-list__items--letters">
          {filteredPendingLetters.map((letter) => (
            <button
              key={letter.id}
              type="button"
              className={`workspace-list__item workspace-list__item--letter ${selectedId === letter.id ? "is-active" : ""}`}
              onClick={() => setSelectedId(letter.id)}
            >
              <div className="workspace-list__item-row">
                <strong>{letter.name || "Anonymous"}</strong>
                <span>{formatRelativeTime(letter.createdAt)}</span>
              </div>
              <p>{formatLetterPreview(letter.message)}</p>
            </button>
          ))}
          <div className="workspace-list__divider">
            <div className="workspace-list__divider-line" />
            <div className="workspace-list__toggle">
              <button
                type="button"
                className={moderatedView === "approved" ? "is-active" : ""}
                onClick={() => setModeratedView("approved")}
              >
                Approved
              </button>
              <button
                type="button"
                className={moderatedView === "rejected" ? "is-active" : ""}
                onClick={() => setModeratedView("rejected")}
              >
                Denied
              </button>
            </div>
          </div>
          {filteredModeratedLetters.map((letter) => (
            <button
              key={letter.id}
              type="button"
              className={`workspace-list__item workspace-list__item--letter ${selectedId === letter.id ? "is-active" : ""}`}
              onClick={() => setSelectedId(letter.id)}
            >
              <div className="workspace-list__item-row">
                <strong>{letter.name || "Anonymous"}</strong>
                <span>{formatRelativeTime(letter.createdAt)}</span>
              </div>
              <p>{formatLetterPreview(letter.message)}</p>
            </button>
          ))}
          {showArchived ? (
            <>
              <div className="workspace-list__divider workspace-list__divider--archived">
                <div className="workspace-list__divider-line" />
                <div className="workspace-list__section-label">Archived</div>
              </div>
              {filteredArchivedLetters.map((letter) => (
                <button
                  key={letter.id}
                  type="button"
                  className={`workspace-list__item workspace-list__item--letter ${selectedId === letter.id ? "is-active" : ""}`}
                  onClick={() => setSelectedId(letter.id)}
                >
                  <div className="workspace-list__item-row">
                    <strong>{letter.name || "Anonymous"}</strong>
                    <span>{formatRelativeTime(letter.createdAt)}</span>
                  </div>
                  <p>{formatLetterPreview(letter.message)}</p>
                </button>
              ))}
            </>
          ) : null}
          {!filteredPendingLetters.length && !filteredModeratedLetters.length ? (
            <p className="workspace-empty-state">No letters match that search.</p>
          ) : null}
        </div>
        <div className="workspace-list__footer">
          <button
            className="workspace-list__archived-button"
            type="button"
            onClick={() => setShowArchived((current) => !current)}
          >
            {showArchived ? "Hide archived" : "Archived"}
          </button>
        </div>
      </aside>

      <section className="workspace-detail">
        <AdminHeader
          title={draft.name || "Anonymous"}
          meta={
            <>
              {draft.location ? <span>{draft.location}</span> : null}
              {draft.createdAt ? <span>{formatDateTime(draft.createdAt)}</span> : null}
              <span className={`adm-chip ${draft.status === "approved" ? "adm-chip--ok" : ""}`}>{draft.status || "pending"}</span>
            </>
          }
          actions={
            <button className="button-secondary" type="button" onClick={handleArchive}>
              Archive
            </button>
          }
        />

        <div className="workspace-read-view">
          <article className="workspace-letter-body">
            {draft.message
              ?.split(/\n{2,}/)
              .filter(Boolean)
              .map((paragraph, index) => <p key={`${draft.id}-paragraph-${index}`}>{paragraph}</p>)}
          </article>

          <div className="workspace-divider" />

          <section className="workspace-reply">
            <div className="workspace-reply__header">
              <h2>Reply</h2>
              {autosave.status ? <span>{autosave.status}</span> : null}
            </div>
            <textarea
              ref={replyRef}
              value={replyText}
              onChange={(event) => setReplyText(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  void handleReplySend();
                }
              }}
              placeholder="Write a reply..."
            />
            <div className="workspace-reply__actions">
              <button className="button-primary" type="button" onClick={handleReplySend}>
                Send
              </button>
            </div>
          </section>

          <section className="workspace-moderation">
            <div className="workspace-moderation__actions">
              <button
                className={`button-secondary ${draft.status === "approved" ? "is-selected" : ""}`}
                type="button"
                onClick={() => handleStatusChange("approved")}
              >
                Approve
              </button>
              <button
                className={`button-secondary ${draft.status === "rejected" ? "is-selected" : ""}`}
                type="button"
                onClick={() => handleStatusChange("rejected")}
              >
                Deny
              </button>
            </div>
            <Toggle
              label="Feature on letters page"
              hint={draft.status === "approved" ? "Shows in the featured letters section." : "Approve the letter first."}
              checked={draft.featured}
              disabled={draft.status !== "approved"}
              onChange={handleFeatureChange}
            />
          </section>
        </div>
      </section>
    </section>
  );
}
function SimpleCollectionEditor({
  title,
  items,
  assets,
  onSave,
  onDelete,
  fields,
  itemLabel,
  createItem,
  createLabel,
  deleteLabel,
  describeItem = (item) => item.name || item.label || item.sourcePath || item.id,
  describeDetail,
}) {
  const [selectedId, setSelectedId] = useState(items[0]?.id || "");
  const selected = items.find((entry) => entry.id === selectedId) || items[0];
  const editor = useDraft(selected, onSave, selected?.id || "");
  const draft = editor.draft;

  useEffect(() => {
    if (items.length && !items.some((entry) => entry.id === selectedId)) {
      setSelectedId(items[0].id);
    }
  }, [items, selectedId]);

  async function handleCreate() {
    if (!createItem || !confirmDiscard()) return;
    const nextItem = createItem();
    await onSave(nextItem);
    setSelectedId(nextItem.id);
  }

  async function handleDelete() {
    if (!draft || !onDelete) return;
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Delete this ${itemLabel.toLowerCase()}?`)) return;
    const fallback = items.find((entry) => entry.id !== draft.id);
    await onDelete(draft.id);
    setSelectedId(fallback?.id || "");
  }

  function select(id) {
    if (id === selectedId || !confirmDiscard()) return;
    setSelectedId(id);
  }

  return (
    <section className="adm-page">
      <AdminHeader
        title={title}
        meta={<span>{items.length} total</span>}
        actions={
          createItem ? (
            <button className="button-secondary" type="button" onClick={handleCreate}>
              {createLabel || `Add ${itemLabel.toLowerCase()}`}
            </button>
          ) : null
        }
      />
      {!items.length ? (
        <p className="adm-empty">No {title.toLowerCase()} yet.</p>
      ) : (
        <div className="adm-split">
          <div className="adm-list">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`adm-list__item ${item.id === selected?.id ? "is-active" : ""}`}
                onClick={() => select(item.id)}
              >
                <strong>{describeItem(item)}</strong>
                {describeDetail ? <span>{describeDetail(item)}</span> : null}
              </button>
            ))}
          </div>
          {draft ? (
            <Card
              title={describeItem(draft)}
              actions={<SaveControls editor={editor} />}
            >
              {fields.map((field) =>
                field.type === "checkbox" ? (
                  <Toggle
                    key={field.key}
                    label={field.label}
                    hint={field.hint}
                    checked={draft[field.key]}
                    onChange={(value) => editor.setDraft((current) => ({ ...current, [field.key]: value }))}
                  />
                ) : field.type === "select" ? (
                  <label key={field.key} className="field">
                    <span>{field.label}</span>
                    <select
                      value={String(draft[field.key] ?? "")}
                      onChange={(event) => editor.setDraft((current) => ({ ...current, [field.key]: event.target.value }))}
                    >
                      {field.options.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </label>
                ) : field.type === "image" ? (
                  <AssetField
                    key={field.key}
                    label={field.label}
                    value={String(draft[field.key] ?? "")}
                    assets={assets}
                    onChange={(value) => editor.setDraft((current) => ({ ...current, [field.key]: value }))}
                  />
                ) : (
                  <Field
                    key={field.key}
                    label={field.label}
                    hint={field.hint}
                    value={String(draft[field.key] ?? "")}
                    multiline={field.multiline}
                    onChange={(value) =>
                      editor.setDraft((current) => ({
                        ...current,
                        [field.key]: field.numeric ? Number(value) || 0 : value,
                      }))
                    }
                  />
                )
              )}
              {onDelete ? (
                <div className="adm-danger-row">
                  <button className="button-danger" type="button" onClick={handleDelete}>
                    {deleteLabel || `Delete ${itemLabel.toLowerCase()}`}
                  </button>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </section>
  );
}

// Settings that the live site actually reads. (The old /read funnel copy,
// announcement bar and navigation JSON are no longer used by any page, so
// they're not shown; their stored values are left untouched.)
function SettingsEditor({ siteSettings, assets, onSave }) {
  const editor = useDraft(siteSettings, onSave, "settings");
  const draft = editor.draft;
  const setSplash = (field) => (value) =>
    editor.setDraft((current) => ({ ...current, homeSplash: { ...current.homeSplash, [field]: value } }));

  return (
    <section className="adm-page">
      <AdminHeader title="Settings" actions={<SaveControls editor={editor} />} />
      <div className="adm-grid-2 adm-grid-2--cards">
        <Card title="Site">
          <Field label="Brand name" value={draft.brandName || ""} onChange={(value) => editor.setDraft((c) => ({ ...c, brandName: value }))} />
          <Field
            label="Browser tab suffix"
            hint="Added after each page title, e.g. “Shop – Renowned”."
            value={draft.siteTitleSuffix || ""}
            onChange={(value) => editor.setDraft((c) => ({ ...c, siteTitleSuffix: value }))}
          />
          <AssetField
            label="Default share image"
            value={draft.defaultOgImage || ""}
            assets={assets}
            filter="image"
            onChange={(value) => editor.setDraft((c) => ({ ...c, defaultOgImage: value }))}
          />
        </Card>
        <Card title="Home splash" hint="The intro animation shown once to first-time visitors on the homepage.">
          <Toggle label="Show splash" checked={draft.homeSplash?.enabled} onChange={setSplash("enabled")} />
          <AssetField label="Logo" value={draft.homeSplash?.logoUrl || ""} assets={assets} filter="image" onChange={setSplash("logoUrl")} />
          <Field label="Tagline" value={draft.homeSplash?.subtitle || ""} onChange={setSplash("subtitle")} />
        </Card>
      </div>
    </section>
  );
}

function AssetsEditor({
  assets,
  assetFolders,
  onUpload,
  onDelete,
  onSaveAsset,
  onSaveAssetFolders,
  onCreateVariant,
  onUpdateVariant,
  onDeleteVariant,
}) {
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadPhase, setUploadPhase] = useState("idle");
  const [uploadFileLabel, setUploadFileLabel] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [variantAssetId, setVariantAssetId] = useState("");
  const [activeFolderId, setActiveFolderId] = useState("all");
  const [draggedAssetIds, setDraggedAssetIds] = useState([]);
  const [dragOverFolderId, setDragOverFolderId] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const [lastSelectedId, setLastSelectedId] = useState("");
  const [deleteFolderConfirm, setDeleteFolderConfirm] = useState(false);
  // Tracks whether a drag just ended so folder onClick doesn't fire immediately after drop.
  const justDraggedRef = useRef(false);

  const [assetTypeFilter, setAssetTypeFilter] = useState("images");
  const imageAssets = assets.filter(isImageAsset);
  const persistedFolders = (assetFolders || [])
    .map((folder, index) => ({
      id: folder.id,
      name: folder.name,
      sortOrder: Number.isFinite(Number(folder.sortOrder)) ? Number(folder.sortOrder) : index,
    }))
    .filter((folder) => folder.id && folder.name)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name));
  const activeVariantAsset =
    imageAssets.find((asset) => asset.id === variantAssetId) || null;
  const typeFilteredAssets = assets.filter((a) => {
    if (assetTypeFilter === "images") return isImageAsset(a);
    if (assetTypeFilter === "pdfs") return isPdfAsset(a);
    return true;
  });
  const folderedAssets = typeFilteredAssets.map((asset) => ({
    ...asset,
    folderId: asset.metadata?.folderId || "",
  }));
  const activeFolderAssets = folderedAssets.filter((asset) => {
    if (activeFolderId === "all") return true;
    if (activeFolderId === "unfiled") return !asset.folderId;
    return asset.folderId === activeFolderId;
  });
  const activeFolderAssetIds = activeFolderAssets.map((a) => a.id);
  const selectedInView = selectedAssetIds.filter((id) => activeFolderAssetIds.includes(id));

  useEffect(() => {
    if (activeFolderId === "all" || activeFolderId === "unfiled") return;
    if (!persistedFolders.some((folder) => folder.id === activeFolderId)) {
      setActiveFolderId("all");
    }
  }, [activeFolderId, persistedFolders]);

  // Clear selection when folder changes.
  useEffect(() => {
    setSelectedAssetIds([]);
    setLastSelectedId("");
  }, [activeFolderId]);

  function handleAssetClick(assetId, event) {
    if (event.shiftKey && lastSelectedId) {
      const ids = activeFolderAssetIds;
      const anchorIdx = ids.indexOf(lastSelectedId);
      const clickIdx = ids.indexOf(assetId);
      const [start, end] = anchorIdx < clickIdx ? [anchorIdx, clickIdx] : [clickIdx, anchorIdx];
      const range = ids.slice(start, end + 1);
      setSelectedAssetIds((current) => [...new Set([...current, ...range])]);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      setSelectedAssetIds((current) =>
        current.includes(assetId)
          ? current.filter((id) => id !== assetId)
          : [...current, assetId]
      );
      setLastSelectedId(assetId);
      return;
    }
    setSelectedAssetIds([assetId]);
    setLastSelectedId(assetId);
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []).filter((file) => file instanceof File && file.size);
    if (!files.length) {
      setUploadStatus("Choose at least one file first.");
      setUploadProgress(null);
      setUploadPhase("idle");
      setUploadFileLabel("");
      return;
    }

    setUploadStatus(`Uploading ${files.length} file${files.length === 1 ? "" : "s"}...`);
    setUploadProgress(null);
    setUploadPhase("uploading");
    setUploadFileLabel("");
    try {
      await onUpload({
        files,
        onFileChange: ({ file, fileIndex, fileCount }) => {
          setUploadFileLabel(file?.name || "");
          setUploadStatus(
            `Uploading file ${fileIndex + 1} of ${fileCount}: ${file?.name || "image"}`
          );
        },
        onProgress: ({ percent, filePercent, file, fileIndex, fileCount }) => {
          setUploadFileLabel(file?.name || "");
          setUploadProgress(percent);
          if (typeof filePercent === "number" && typeof percent === "number") {
            setUploadStatus(
              `Uploading file ${fileIndex + 1} of ${fileCount}: ${file?.name || "image"} (${filePercent}% file, ${percent}% batch)`
            );
          } else {
            setUploadStatus(
              `Uploading file ${fileIndex + 1} of ${fileCount}: ${file?.name || "image"}`
            );
          }
        },
        onPhaseChange: ({ phase, file, fileIndex, fileCount }) => {
          setUploadPhase(phase);
          setUploadFileLabel(file?.name || "");
          if (phase === "processing") {
            setUploadProgress(100);
            setUploadStatus(
              `Processing file ${fileIndex + 1} of ${fileCount}: ${file?.name || "image"}`
            );
          }
        },
      });
      setUploadProgress(null);
      setUploadPhase("done");
      setUploadFileLabel("");
      setUploadStatus(`Uploaded ${files.length} file${files.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setUploadProgress(null);
      setUploadPhase("idle");
      setUploadFileLabel("");
      setUploadStatus(error.message || "Upload failed.");
    }
  }

  async function handleInputChange(event) {
    await uploadFiles(event.target.files);
    event.target.value = "";
  }

  async function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    await uploadFiles(event.dataTransfer?.files);
  }

  async function handleDeleteAsset(asset) {
    setUploadStatus(`Deleting ${asset.label}...`);
    setUploadProgress(null);
    setUploadPhase("idle");
    setUploadFileLabel("");
    try {
      await onDelete(asset.id);
      setSelectedAssetIds((current) => current.filter((id) => id !== asset.id));
      setUploadStatus(`${asset.label} deleted.`);
    } catch (error) {
      setUploadStatus(error.message || "Unable to delete asset.");
    }
  }

  async function handleDeleteSelected() {
    if (!selectedInView.length) return;
    setUploadStatus(`Deleting ${selectedInView.length} asset${selectedInView.length === 1 ? "" : "s"}...`);
    try {
      for (const id of selectedInView) {
        await onDelete(id);
      }
      setSelectedAssetIds([]);
      setUploadStatus(`Deleted ${selectedInView.length} asset${selectedInView.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setUploadStatus(error.message || "Unable to delete assets.");
    }
  }

  async function assignAssetsToFolder(assetIds, folderId) {
    const nextFolderId = folderId === "unfiled" ? "" : folderId;
    const toMove = assetIds.filter((id) => {
      const asset = imageAssets.find((a) => a.id === id);
      return asset && (asset.metadata?.folderId || "") !== nextFolderId;
    });
    if (!toMove.length) return;

    setUploadStatus(`Moving ${toMove.length} asset${toMove.length === 1 ? "" : "s"}...`);
    try {
      for (const id of toMove) {
        const asset = imageAssets.find((a) => a.id === id);
        if (!asset) continue;
        await onSaveAsset({
          ...asset,
          metadata: { ...(asset.metadata || {}), folderId: nextFolderId },
        });
      }
      setUploadStatus(
        toMove.length === 1
          ? nextFolderId ? "Asset moved." : "Asset moved to unfiled."
          : nextFolderId ? `${toMove.length} assets moved.` : `${toMove.length} assets moved to unfiled.`
      );
    } catch (error) {
      setUploadStatus(error.message || "Unable to move assets.");
    }
  }

  async function handleMoveSelectedToFolder(folderId) {
    if (!selectedInView.length) return;
    await assignAssetsToFolder(selectedInView, folderId);
  }

  async function handleCreateFolder() {
    const name = normalizeFolderName(window.prompt("Folder name"));
    if (!name) return;

    if (persistedFolders.some((folder) => folder.name.toLowerCase() === name.toLowerCase())) {
      setUploadStatus("A folder with that name already exists.");
      return;
    }

    const nextFolders = [
      ...persistedFolders,
      { id: `asset-folder-${crypto.randomUUID()}`, name, sortOrder: persistedFolders.length },
    ];

    try {
      await onSaveAssetFolders(nextFolders);
      setActiveFolderId(nextFolders[nextFolders.length - 1].id);
      setUploadStatus(`Created ${name}.`);
    } catch (error) {
      setUploadStatus(error.message || "Unable to create folder.");
    }
  }

  async function handleDeleteFolder() {
    if (activeFolderId === "all" || activeFolderId === "unfiled") return;

    const folder = persistedFolders.find((entry) => entry.id === activeFolderId);
    if (!folder) return;

    if (!deleteFolderConfirm) {
      setDeleteFolderConfirm(true);
      return;
    }

    setDeleteFolderConfirm(false);
    try {
      const assetsInFolder = imageAssets.filter((asset) => asset.metadata?.folderId === folder.id);
      for (const asset of assetsInFolder) {
        await onSaveAsset({
          ...asset,
          metadata: { ...(asset.metadata || {}), folderId: "" },
        });
      }
      await onSaveAssetFolders(
        persistedFolders
          .filter((entry) => entry.id !== folder.id)
          .map((entry, index) => ({ ...entry, sortOrder: index }))
      );
      setActiveFolderId("all");
      setUploadStatus(`Deleted ${folder.name}.`);
    } catch (error) {
      setUploadStatus(error.message || "Unable to delete folder.");
    }
  }

  function renderAssetCard(asset) {
    const isSelected = selectedAssetIds.includes(asset.id);
    return (
      <div
        key={asset.id}
        className={`asset-gallery-card asset-gallery-card--library${isSelected ? " is-selected" : ""}`}
        draggable
        onClick={(event) => handleAssetClick(asset.id, event)}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          const ids = isSelected && selectedAssetIds.length > 1 ? selectedAssetIds : [asset.id];
          setDraggedAssetIds(ids);
          if (!isSelected) { setSelectedAssetIds([asset.id]); setLastSelectedId(asset.id); }
        }}
        onDragEnd={() => { setDraggedAssetIds([]); }}
      >
        {isPdfAsset(asset) ? (
          <div className="asset-gallery-card__pdf-thumb">
            <span className="asset-gallery-card__pdf-badge">PDF</span>
            <span className="asset-gallery-card__pdf-filename">{asset.label || asset.metadata?.fileName || "Untitled"}</span>
          </div>
        ) : (
          <img src={asset.url} alt={asset.label} className="asset-gallery-card__image" draggable={false} />
        )}
        <div className="asset-gallery-card__overlay">
          <div className="asset-gallery-card__actions">
            <button
              className="button-secondary asset-gallery-card__delete"
              type="button"
              onClick={(event) => { event.stopPropagation(); setVariantAssetId(asset.id); }}
            >Crop</button>
            <button
              className="button-secondary asset-gallery-card__delete"
              type="button"
              onClick={(event) => { event.stopPropagation(); void handleDeleteAsset(asset); }}
            >Delete</button>
          </div>
        </div>
        {draggedAssetIds.includes(asset.id) && draggedAssetIds.length > 1 ? (
          <span className="asset-gallery-card__drag-count">{draggedAssetIds.length}</span>
        ) : null}
      </div>
    );
  }

  return (
    <section className="adm-page">
      <AdminHeader title="Assets" meta={<span>{assets.length} files · uploads save immediately</span>} />
      <section className="asset-upload-stage">
        <label
          className={`upload-dropzone ${dragActive ? "is-dragging" : ""}`}
          onDragEnter={() => setDragActive(true)}
          onDragLeave={() => setDragActive(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDrop={handleDrop}
        >
          <input name="files" type="file" multiple accept="image/*,application/pdf" onChange={handleInputChange} />
          <span className="upload-dropzone__eyebrow">Upload assets</span>
          <span className="upload-dropzone__title">Drop images or PDFs anywhere in this zone</span>
          <span className="upload-dropzone__copy">Or click to browse files from your computer. Uploads start immediately.</span>
        </label>
        {uploadStatus ? <p className="status-line">{uploadStatus}</p> : null}
        {uploadPhase !== "idle" && uploadPhase !== "done" ? (
          <div
            className="asset-upload-progress"
            aria-label={
              typeof uploadProgress === "number"
                ? `Upload progress ${uploadProgress}%`
                : uploadFileLabel
                  ? `Uploading ${uploadFileLabel}`
                  : "Upload in progress"
            }
          >
            <div
              className={`asset-upload-progress__bar ${typeof uploadProgress === "number" ? "" : "is-indeterminate"}`}
              style={typeof uploadProgress === "number" ? { width: `${uploadProgress}%` } : undefined}
            />
          </div>
        ) : null}
      </section>
      <div className="editor-grid">
        <div className="editor-card editor-card--full">
          <div className="asset-library">
            <div className="asset-library__header">
              <h3>Library</h3>
              <p className="field-help">{imageAssets.length} uploaded image{imageAssets.length === 1 ? "" : "s"}</p>
            </div>
            <div className="asset-library__layout">
              <aside className="asset-folder-panel">
                <div className="asset-folder-panel__header">
                  <strong>Folders</strong>
                  <div className="asset-folder-panel__actions">
                    <button className="button-secondary button-compact" type="button" onClick={handleCreateFolder}>
                      Add
                    </button>
                    {deleteFolderConfirm ? (
                      <>
                        <button
                          className="button-secondary button-compact asset-folder-panel__confirm-yes"
                          type="button"
                          onClick={handleDeleteFolder}
                        >
                          Confirm
                        </button>
                        <button
                          className="button-secondary button-compact"
                          type="button"
                          onClick={() => setDeleteFolderConfirm(false)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        className="button-secondary button-compact"
                        type="button"
                        onClick={handleDeleteFolder}
                        disabled={activeFolderId === "all" || activeFolderId === "unfiled"}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <div className="asset-folder-list">
                  {[{ id: "all", name: "All assets" }, { id: "unfiled", name: "Unfiled" }, ...persistedFolders].map((folder) => (
                    <div
                      key={folder.id}
                      className={`asset-folder-list__item${activeFolderId === folder.id ? " is-active" : ""}${dragOverFolderId === folder.id ? " is-drop-target" : ""}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (justDraggedRef.current) return;
                        setActiveFolderId(folder.id);
                      }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setActiveFolderId(folder.id); }}
                      onDragOver={(event) => {
                        if (!draggedAssetIds.length || folder.id === "all") return;
                        event.preventDefault();
                        setDragOverFolderId(folder.id);
                      }}
                      onDragEnter={(event) => {
                        if (!draggedAssetIds.length || folder.id === "all") return;
                        event.preventDefault();
                        setDragOverFolderId(folder.id);
                      }}
                      onDragLeave={(event) => {
                        // Only clear if leaving the folder item itself, not a child.
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                          setDragOverFolderId("");
                        }
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        if (!draggedAssetIds.length || folder.id === "all") return;
                        justDraggedRef.current = true;
                        setTimeout(() => { justDraggedRef.current = false; }, 200);
                        void assignAssetsToFolder(draggedAssetIds, folder.id);
                        setDraggedAssetIds([]);
                        setDragOverFolderId("");
                      }}
                    >
                      <span className="asset-folder-list__item-name">{folder.name}</span>
                      <small>
                        {folder.id === "all"
                          ? imageAssets.length
                          : folder.id === "unfiled"
                            ? folderedAssets.filter((asset) => !asset.folderId).length
                            : folderedAssets.filter((asset) => asset.folderId === folder.id).length}
                      </small>
                    </div>
                  ))}
                </div>
              </aside>
              <div className="asset-gallery-pane">
                <div className="asset-type-filter">
                  {["images", "pdfs", "all"].map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={`asset-type-filter__btn ${assetTypeFilter === type ? "is-active" : ""}`}
                      onClick={() => { setAssetTypeFilter(type); setSelectedAssetIds([]); }}
                    >
                      {type === "images" ? "Images" : type === "pdfs" ? "PDFs" : "All"}
                    </button>
                  ))}
                </div>
                {selectedInView.length > 0 ? (
                  <div className="asset-selection-bar">
                    <span>{selectedInView.length} selected</span>
                    <div className="asset-selection-bar__actions">
                      {persistedFolders.length > 0 ? (
                        <select
                          className="asset-selection-bar__move"
                          defaultValue=""
                          onChange={async (event) => {
                            const folderId = event.target.value;
                            if (!folderId) return;
                            event.target.value = "";
                            await handleMoveSelectedToFolder(folderId);
                          }}
                        >
                          <option value="" disabled>Move to folder…</option>
                          <option value="unfiled">Unfiled</option>
                          {persistedFolders.map((folder) => (
                            <option key={folder.id} value={folder.id}>{folder.name}</option>
                          ))}
                        </select>
                      ) : null}
                      <button
                        className="button-secondary button-compact"
                        type="button"
                        onClick={() => setSelectedAssetIds([])}
                      >
                        Clear
                      </button>
                      <button
                        className="button-secondary button-compact asset-selection-bar__delete"
                        type="button"
                        onClick={handleDeleteSelected}
                      >
                        Delete {selectedInView.length}
                      </button>
                    </div>
                  </div>
                ) : null}
                {assetTypeFilter === "all" && activeFolderAssets.some(isImageAsset) && activeFolderAssets.some(isPdfAsset) ? (
                  <>
                    <p className="asset-section-label">Images</p>
                    <div className="asset-gallery-grid">
                      {activeFolderAssets.filter(isImageAsset).map((asset) => renderAssetCard(asset))}
                    </div>
                    <p className="asset-section-label asset-section-label--pdfs">PDFs</p>
                    <div className="asset-gallery-grid">
                      {activeFolderAssets.filter(isPdfAsset).map((asset) => renderAssetCard(asset))}
                    </div>
                  </>
                ) : (
                <div className="asset-gallery-grid">
                  {activeFolderAssets.map((asset) => renderAssetCard(asset))}
                </div>
                )}
                {!assets.length ? <p className="field-help">No assets uploaded yet.</p> : null}
                {assets.length && !activeFolderAssets.length ? (
                  <p className="field-help">No assets in this folder yet.</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      <AssetVariantEditorModal
        asset={activeVariantAsset}
        isOpen={Boolean(activeVariantAsset)}
        onClose={() => setVariantAssetId("")}
        onCreateVariant={onCreateVariant}
        onUpdateVariant={onUpdateVariant}
        onDeleteVariant={onDeleteVariant}
      />
    </section>
  );
}


function PageWorkspace({
  pages,
  assets,
  teamMembers,
  onSavePage,
  onSaveTeamMember,
}) {
  const entries = [
    ...pages.filter((page) => page.slug !== "/connect").map((page) => ({
      id: `page:${page.id}`,
      type: "page",
      title: page.title,
      subtitle: page.slug,
      page,
    })),
  ];

  const [selectedEntryId, setSelectedEntryId] = useState(entries[0]?.id || "");
  const [search, setSearch] = useState("");
  const filteredEntries = entries.filter((entry) =>
    [entry.title, entry.subtitle, entry.type].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  const selectedEntry =
    entries.find((entry) => entry.id === selectedEntryId) || filteredEntries[0] || entries[0] || null;

  useEffect(() => {
    if (filteredEntries.some((entry) => entry.id === selectedEntryId) || entries.some((entry) => entry.id === selectedEntryId)) {
      return;
    }
    setSelectedEntryId(filteredEntries[0]?.id || entries[0]?.id || "");
  }, [entries, filteredEntries, selectedEntryId]);

  if (!selectedEntry) {
    return <div className="state-shell">No page entries available.</div>;
  }

  const selectedPage = selectedEntry.type === "page" ? selectedEntry.page : null;

  return (
    <section className="workspace-grid">
      <aside className="workspace-list">
        <label className="workspace-search">
          <span>Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search pages"
          />
        </label>
        <div className="workspace-list__items">
          {filteredEntries.map((entry) => (
            <button
              key={entry.id}
              className={`workspace-list__item workspace-list__item--page ${entry.id === selectedEntry.id ? "is-active" : ""}`}
              type="button"
              onClick={() => entry.id !== selectedEntry.id && confirmDiscard() && setSelectedEntryId(entry.id)}
            >
              <strong>{entry.title}</strong>
              <span>{entry.subtitle}</span>
            </button>
          ))}
          {!filteredEntries.length ? <p className="workspace-empty-state">No pages match that search.</p> : null}
        </div>
      </aside>
      <div className="workspace-main">
        {selectedPage ? (
          <PageEditor
            pages={[selectedPage]}
            assets={assets}
            onSave={onSavePage}
            title={selectedPage.title}
            teamMembers={selectedPage.slug === "/meet" ? teamMembers : []}
            onSaveTeamMember={onSaveTeamMember}
          />
        ) : null}
      </div>
    </section>
  );
}
function formatShippingAddress(address) {
  if (!address) return "—";
  const { line1, city, state, postal_code: postalCode } = address;
  return [line1, [city, state, postalCode].filter(Boolean).join(", ")].filter(Boolean).join(", ") || "—";
}

function formatAdminDate(dateString) {
  return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatCents(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

const ORDER_STATUS_LABELS = {
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
  disputed: "Disputed",
};

function OrderStatusBadge({ status }) {
  const label = ORDER_STATUS_LABELS[status];
  if (!label) return <span className="field-help">Paid</span>;
  return <span className={`status-badge status-badge--${status.replace(/_/g, "-")}`}>{label}</span>;
}

// Merges Orders (Stripe purchases) + Share Links (one-off PDF sends) into one
// fulfillment view, since both are "who got what" — reads both existing
// endpoints and renders one table with a type badge, no new backend for the merge.
function OrdersAdmin({ assets = [] }) {
  const [orders, setOrders] = useState(null);
  const [shareLinks, setShareLinks] = useState([]);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  async function load() {
    try {
      const [ordersResult, shareLinksResult] = await Promise.all([
        api.getOrders(),
        api.listShareLinks(),
      ]);
      setOrders(ordersResult.orders || []);
      setShareLinks(shareLinksResult.shareLinks || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function markShipped(orderId) {
    setUpdatingId(orderId);
    try {
      await api.updateOrderFulfillment(orderId, "shipped");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId("");
    }
  }

  if (error) return <div className="admin-empty-state">{error}</div>;
  if (!orders) return <div className="admin-empty-state">Loading orders…</div>;

  const rows = [
    ...orders.map((order) => ({
      key: `order-${order.id}`,
      date: order.created_at,
      email: order.customer_email,
      items: order.items || [],
      shipping: order.shipping_address,
      total: (order.items || []).reduce((sum, i) => sum + (i.pricePaid || 0), 0),
      type: (order.items || []).some((item) => item.format === "physical") ? "Physical" : "Digital",
      order,
    })),
    ...shareLinks.map((link) => ({
      key: `share-${link.id}`,
      date: link.createdAt,
      email: "",
      items: [{ issueId: link.id, issueTitle: link.label || link.filename, format: "shared" }],
      shipping: null,
      total: null,
      type: "Shared",
      order: null,
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  if (!rows.length) {
    return (
      <div className="adm-page">
        <AdminHeader title="Orders" />
        <p className="adm-empty">No orders or share links yet.</p>
        <AccordionSection title="Share links" summary="Upload a PDF and send someone a private link">
          <ShareLinksAdmin assets={assets} />
        </AccordionSection>
      </div>
    );
  }

  return (
    <div className="adm-page">
      <AdminHeader
        title="Orders"
        meta={
          <span>
            {orders.length} order{orders.length !== 1 ? "s" : ""} · {shareLinks.length} share link{shareLinks.length !== 1 ? "s" : ""}
          </span>
        }
        actions={
          <button type="button" className="button-secondary" onClick={load}>
            Refresh
          </button>
        }
      />
      <div className="adm-table-wrap"><table className="orders-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Email</th>
            <th>Items</th>
            <th>Shipping</th>
            <th>Total</th>
            <th>Status</th>
            <th>Fulfillment</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="orders-table__date">{formatAdminDate(row.date)}</td>
              <td><span className={`type-badge type-badge--${row.type.toLowerCase()}`}>{row.type}</span></td>
              <td className="orders-table__email">{row.email || "—"}</td>
              <td className="orders-table__items">
                {row.items.map((item, index) => (
                  <span key={`${row.key}-${item.issueId || index}`} className="orders-table__item-badge">
                    {item.issueTitle} {item.format !== "shared" ? <em>{item.format}</em> : null}
                  </span>
                ))}
              </td>
              <td className="orders-table__shipping">{row.shipping ? formatShippingAddress(row.shipping) : "—"}</td>
              <td className="orders-table__total">{row.total != null ? formatCents(row.total) : "—"}</td>
              <td>{row.order ? <OrderStatusBadge status={row.order.status} /> : <span className="field-help">—</span>}</td>
              <td>
                {row.order && row.type === "Physical" ? (
                  row.order.fulfillment_status === "shipped" ? (
                    <span className="status-badge status-badge--shipped">Shipped</span>
                  ) : (
                    <button
                      type="button"
                      className="button-secondary button-compact"
                      disabled={updatingId === row.order.id}
                      onClick={() => markShipped(row.order.id)}
                    >
                      {updatingId === row.order.id ? "Saving…" : "Mark shipped"}
                    </button>
                  )
                ) : (
                  <span className="field-help">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <AccordionSection title="Share links"  summary="Upload a new PDF, or edit/delete existing links">
        <ShareLinksAdmin assets={assets} />
      </AccordionSection>
    </div>
  );
}

function DashboardAdmin() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  async function load() {
    try {
      setStats(await api.getDashboard());
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function markShipped(orderId) {
    setUpdatingId(orderId);
    try {
      await api.updateOrderFulfillment(orderId, "shipped");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId("");
    }
  }

  if (error) return <div className="admin-empty-state">{error}</div>;
  if (!stats) return <div className="admin-empty-state">Loading dashboard…</div>;

  return (
    <div className="adm-page">
      <AdminHeader title="Dashboard" />

      <div className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <span className="dashboard-stat-card__label">Revenue this week</span>
          <span className="dashboard-stat-card__value">{formatCents(stats.revenueWeek)}</span>
        </div>
        <div className="dashboard-stat-card">
          <span className="dashboard-stat-card__label">Revenue this month</span>
          <span className="dashboard-stat-card__value">{formatCents(stats.revenueMonth)}</span>
        </div>
        <div className="dashboard-stat-card">
          <span className="dashboard-stat-card__label">Free → paid conversion</span>
          <span className="dashboard-stat-card__value">{stats.conversionRate}%</span>
          <span className="dashboard-stat-card__hint">{stats.payingCustomers} paying of {stats.leadsCount} leads</span>
        </div>
      </div>

      <section className="dashboard-section">
        <h3>Units sold by issue</h3>
        {stats.unitsByIssue.length ? (
          <div className="adm-table-wrap"><table className="orders-table">
            <thead><tr><th>Issue</th><th>Units</th></tr></thead>
            <tbody>
              {stats.unitsByIssue.map((row) => (
                <tr key={row.issueId}>
                  <td>{row.issueTitle}</td>
                  <td>{row.units}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : (
          <p className="admin-empty-state">No sales yet.</p>
        )}
      </section>

      <section className="dashboard-section">
        <h3>Physical orders needing action</h3>
        {stats.physicalPending.length ? (
          <div className="adm-table-wrap"><table className="orders-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Email</th>
                <th>Items</th>
                <th>Shipping</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {stats.physicalPending.map((order) => (
                <tr key={order.id}>
                  <td className="orders-table__date">{formatAdminDate(order.created_at)}</td>
                  <td className="orders-table__email">{order.customer_email}</td>
                  <td className="orders-table__items">
                    {(order.items || []).map((item, index) => (
                      <span key={`${order.id}-${item.issueId || index}`} className="orders-table__item-badge">
                        {item.issueTitle} <em>{item.format}</em>
                      </span>
                    ))}
                  </td>
                  <td className="orders-table__shipping">{formatShippingAddress(order.shipping_address)}</td>
                  <td>
                    <button
                      type="button"
                      className="button-secondary button-compact"
                      disabled={updatingId === order.id}
                      onClick={() => markShipped(order.id)}
                    >
                      {updatingId === order.id ? "Saving…" : "Mark shipped"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : (
          <p className="admin-empty-state">Nothing pending — all physical orders shipped.</p>
        )}
      </section>
    </div>
  );
}

function CustomerDetail({ email, onBack }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setDetail(null);
    setError("");
    api.getCustomer(email).then(setDetail).catch((err) => setError(err.message));
  }, [email]);

  return (
    <div className="adm-page">
      <AdminHeader title={email} back={{ label: "Customers", onClick: onBack }} />
      {error ? <p className="status-line status-line--error">{error}</p> : null}
      {!detail ? (
        <p className="admin-empty-state">Loading…</p>
      ) : (
        <>
          <section className="dashboard-section">
            <h3>Owned digital issues</h3>
            {detail.owned.length ? (
              <ul className="customer-owned-list">
                {detail.owned.map((item) => (
                  <li key={item.issueId}>{item.issueTitle}</li>
                ))}
              </ul>
            ) : (
              <p className="field-help">No digital issues owned.</p>
            )}
          </section>
          <section className="dashboard-section">
            <h3>Order history</h3>
            <div className="adm-table-wrap"><table className="orders-table">
              <thead><tr><th>Date</th><th>Items</th></tr></thead>
              <tbody>
                {detail.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="orders-table__date">{formatAdminDate(order.created_at)}</td>
                    <td className="orders-table__items">
                      {(order.items || []).map((item, index) => (
                        <span key={`${order.id}-${item.issueId || index}`} className="orders-table__item-badge">
                          {item.issueTitle} <em>{item.format}</em>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </section>
        </>
      )}
    </div>
  );
}

function CustomersAdmin() {
  const [customers, setCustomers] = useState(null);
  const [error, setError] = useState("");
  const [selectedEmail, setSelectedEmail] = useState("");

  useEffect(() => {
    api.getCustomers()
      .then((result) => setCustomers(result.customers || []))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="admin-empty-state">{error}</div>;
  if (!customers) return <div className="admin-empty-state">Loading customers…</div>;

  if (selectedEmail) {
    return <CustomerDetail email={selectedEmail} onBack={() => setSelectedEmail("")} />;
  }

  if (!customers.length) {
    return (
      <div className="adm-page">
        <AdminHeader title="Customers" />
        <p className="adm-empty">No customers yet.</p>
      </div>
    );
  }

  return (
    <div className="adm-page">
      <AdminHeader title="Customers" meta={<span>{customers.length} customer{customers.length !== 1 ? "s" : ""} · click one for their orders</span>} />
      <div className="adm-table-wrap"><table className="orders-table">
        <thead>
          <tr>
            <th>Email</th>
            <th>Orders</th>
            <th>Lifetime value</th>
            <th>Last order</th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer) => (
            <tr
              key={customer.email}
              className="customers-table__row"
              onClick={() => setSelectedEmail(customer.email)}
            >
              <td className="orders-table__email">{customer.email}</td>
              <td>{customer.orderCount}</td>
              <td>{formatCents(customer.lifetimeValue)}</td>
              <td className="orders-table__date">{formatAdminDate(customer.lastOrderAt)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}

// Email captures: reader soft-email-gate (Phase 3, tied to an issue) and the
// site-wide footer capture (Phase "Brand pages", no issue), newest first.
// View + delete only — leads come from visitors, not admin-authored records.
const LEAD_SOURCE_LABELS = {
  footer: "Site footer",
  "read-funnel": "/read",
};

function downloadLeadsCsv(leads, issues) {
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["email", "source", "issue", "date"],
    ...leads.map((lead) => [
      lead.email,
      LEAD_SOURCE_LABELS[lead.source] || lead.source || "Issue reader",
      issues.find((entry) => entry.slug === lead.issueSlug)?.title || lead.issueSlug || "",
      lead.createdAt,
    ]),
  ];
  const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `renowned-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function LeadsAdmin({ leads, issues, onDelete }) {
  const sorted = [...leads].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (!sorted.length) {
    return (
      <div className="adm-page">
        <AdminHeader title="Leads" />
        <p className="adm-empty">No emails captured yet.</p>
      </div>
    );
  }

  return (
    <div className="adm-page">
      <AdminHeader
        title="Leads"
        meta={<span>{sorted.length} email{sorted.length !== 1 ? "s" : ""} · people who signed up for new-issue announcements</span>}
        actions={
          <button type="button" className="button-secondary" onClick={() => downloadLeadsCsv(sorted, issues)}>
            Export CSV
          </button>
        }
      />
      <div className="adm-table-wrap"><table className="orders-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Email</th>
            <th>Source</th>
            <th>Issue</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((lead) => {
            const issue = issues.find((entry) => entry.slug === lead.issueSlug);
            const date = new Date(lead.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            return (
              <tr key={lead.id}>
                <td className="orders-table__date">{date}</td>
                <td className="orders-table__email">{lead.email}</td>
                <td>{LEAD_SOURCE_LABELS[lead.source] || "Issue reader"}</td>
                <td>{issue?.title || lead.issueSlug || "—"}</td>
                <td>
                  <button
                    type="button"
                    className="button-danger"
                    onClick={() => {
                      // eslint-disable-next-line no-alert
                      if (window.confirm(`Delete ${lead.email}?`)) onDelete(lead.id);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </div>
  );
}

function BundleEditor({ bundle, issues, assets, onSave, onCreatePrice, onBack }) {
  const editor = useDraft(bundle, onSave, bundle?.id);
  const draft = editor.draft;
  const [amountInput, setAmountInput] = useState("");
  const [priceStatus, setPriceStatus] = useState("");
  const [isCreatingPrice, setIsCreatingPrice] = useState(false);

  if (!draft) return null;

  function toggleIssue(issueId, checked) {
    editor.setDraft((d) => ({
      ...d,
      includedIssueIds: checked
        ? [...(d.includedIssueIds || []), issueId]
        : (d.includedIssueIds || []).filter((id) => id !== issueId),
    }));
  }

  async function handleCreatePrice() {
    const dollars = Number(amountInput);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      setPriceStatus("Enter an amount in dollars first.");
      return;
    }
    setIsCreatingPrice(true);
    setPriceStatus("Creating price in Stripe…");
    try {
      const { priceId } = await onCreatePrice(Math.round(dollars * 100));
      editor.setDraft((d) => ({ ...d, digitalPriceId: priceId }));
      setAmountInput("");
      setPriceStatus("Price created. Save to use it.");
    } catch (err) {
      setPriceStatus(err.message || "Couldn't create the Stripe price.");
    } finally {
      setIsCreatingPrice(false);
    }
  }

  return (
    <section className="adm-page">
      <AdminHeader
        sticky
        back={{ label: "Products", onClick: onBack }}
        title={draft.title || "Bundle"}
        meta={<span className="adm-chip adm-chip--accent">Bundle</span>}
        actions={<SaveControls editor={editor} />}
      />
      <div className="adm-editor">
        <div className="adm-editor__main">
          <Card title="Details">
            <Field label="Title" value={draft.title || ""} onChange={(v) => editor.setDraft((d) => ({ ...d, title: v }))} />
            <AssetField
              label="Cover image"
              value={draft.coverImage || ""}
              assets={assets}
              filter="image"
              onChange={(v) => editor.setDraft((d) => ({ ...d, coverImage: v }))}
            />
          </Card>
          <Card title="Included issues" hint="Buying the bundle unlocks each of these.">
            {issues.map((issue) => (
              <Toggle
                key={issue.id}
                label={issue.title}
                checked={(draft.includedIssueIds || []).includes(issue.id)}
                onChange={(checked) => toggleIssue(issue.id, checked)}
              />
            ))}
          </Card>
        </div>
        <aside className="adm-editor__side">
          <Card
            title="Price"
            hint={
              draft.digitalPriceId
                ? draft.digitalPrice
                  ? `Live price: ${draft.digitalPrice}`
                  : "This Price ID wasn't found in Stripe."
                : "Create a price below or paste an existing Price ID."
            }
          >
            <Field
              label="Stripe Price ID"
              placeholder="price_…"
              value={draft.digitalPriceId || ""}
              onChange={(v) => editor.setDraft((d) => ({ ...d, digitalPriceId: v }))}
            />
            <div className="adm-inline">
              <Field label="New price ($)" type="number" placeholder="15" value={amountInput} onChange={setAmountInput} />
              <button type="button" className="button-secondary" onClick={handleCreatePrice} disabled={isCreatingPrice}>
                {isCreatingPrice ? "Creating…" : "Create in Stripe"}
              </button>
            </div>
            {priceStatus ? <p className="adm-hint">{priceStatus}</p> : null}
            <SaleFields sale={draft.digitalSale} onChange={(next) => editor.setDraft((d) => ({ ...d, digitalSale: next }))} />
          </Card>
        </aside>
      </div>
    </section>
  );
}

function ProductRow({ title, image, chips, onOpen, star }) {
  return (
    <div className="adm-product">
      {star}
      <button type="button" className="adm-product__main" onClick={onOpen}>
        <span className="adm-product__thumb">{image ? <img src={image} alt="" loading="lazy" /> : null}</span>
        <span className="adm-product__title">{title}</span>
        <span className="adm-product__chips">{chips}</span>
        <span className="adm-product__arrow" aria-hidden="true">→</span>
      </button>
    </div>
  );
}

function IssuesWorkspace({ issues, assets, bundle, onSaveIssue, onSaveBundle, onCreateBundlePrice, onAdminData }) {
  const sorted = [...issues].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  const [selectedId, setSelectedId] = useState(null);
  const [flagshipStatus, setFlagshipStatus] = useState("");
  const selected = sorted.find((i) => i.id === selectedId);

  function close() {
    if (confirmDiscard()) setSelectedId(null);
  }

  // Only one issue may be flagship at a time: pin the clicked issue, then
  // unpin whichever issue previously held it (each a separate PUT, since the
  // API saves one issue per call).
  async function handleSetFlagship(issue) {
    if (issue.isFlagship || flagshipStatus === "Saving…") return;
    setFlagshipStatus("Saving…");
    const previous = sorted.find((i) => i.isFlagship && i.id !== issue.id);
    try {
      await onSaveIssue({ ...issue, isFlagship: true });
      if (previous) {
        await onSaveIssue({ ...previous, isFlagship: false });
      }
      setFlagshipStatus("");
    } catch (err) {
      setFlagshipStatus(err.message || "Couldn't update.");
    }
  }

  if (selectedId === "bundle" && bundle) {
    return (
      <BundleEditor
        bundle={bundle}
        issues={sorted}
        assets={assets}
        onSave={onSaveBundle}
        onCreatePrice={onCreateBundlePrice}
        onBack={close}
      />
    );
  }

  if (selected) {
    return (
      <IssueEditor
        key={selected.id}
        issue={selected}
        assets={assets}
        onSave={onSaveIssue}
        onAdminData={onAdminData}
        onBack={close}
      />
    );
  }

  return (
    <section className="adm-page">
      <AdminHeader
        title="Products"
        meta={<span>{flagshipStatus || "★ marks the issue whose art is the homepage background."}</span>}
      />
      <div className="adm-products">
        {bundle ? (
          <ProductRow
            title={bundle.title || "Bundle"}
            image={bundle.coverImage}
            onOpen={() => setSelectedId("bundle")}
            star={<span className="adm-product__star is-placeholder" aria-hidden="true" />}
            chips={
              <>
                <span className="adm-chip adm-chip--accent">Bundle</span>
                <span className="adm-chip">{(bundle.includedIssueIds || []).length} issues</span>
                {bundle.digitalPrice ? <span className="adm-chip">{bundle.digitalPrice}</span> : null}
              </>
            }
          />
        ) : null}
        {sorted.map((issue) => (
          <ProductRow
            key={issue.id}
            title={issue.title}
            image={issue.coverImage}
            onOpen={() => setSelectedId(issue.id)}
            star={
              <button
                type="button"
                className={`adm-product__star ${issue.isFlagship ? "is-active" : ""}`}
                onClick={() => handleSetFlagship(issue)}
                aria-pressed={Boolean(issue.isFlagship)}
                title={issue.isFlagship ? "Homepage background" : "Use as homepage background"}
              >
                ★
              </button>
            }
            chips={
              <>
                {issue.status !== "published" ? <span className="adm-chip">Draft</span> : null}
                <span className={`adm-chip ${issue.shop?.listedInShop ? "adm-chip--ok" : ""}`}>
                  {issue.shop?.listedInShop ? "In shop" : "Not in shop"}
                </span>
                {issue.isFree ? <span className="adm-chip adm-chip--accent">Free</span> : null}
                {issue.shop?.digitalPrice ? <span className="adm-chip">{issue.shop.digitalPrice}</span> : null}
              </>
            }
          />
        ))}
      </div>
    </section>
  );
}

const ADMIN_NAV = [
  { key: "dashboard", label: "Dashboard" },
  { key: "orders", label: "Orders" },
  { key: "products", label: "Products" },
  {
    key: "audience",
    label: "Audience",
    subTabs: [
      ["customers", "Customers"],
      ["leads", "Leads"],
      ["funnel", "/read funnel"],
    ],
  },
  {
    key: "content",
    label: "Content",
    subTabs: [
      ["pages", "Pages"],
      ["letters", "Letters"],
      ["assets", "Assets"],
      ["redirects", "Redirects"],
    ],
  },
  { key: "delivery", label: "Backer delivery" },
  { key: "settings", label: "Settings" },
];

// Keeps the open section in the URL (#content/letters) so a refresh or a
// shared link lands in the same place.
function readAdminHash() {
  const [groupKey, subKey] = window.location.hash.replace(/^#/, "").split("/");
  const group = ADMIN_NAV.find((entry) => entry.key === groupKey) || ADMIN_NAV[0];
  const sub = group.subTabs?.some(([key]) => key === subKey) ? subKey : group.subTabs?.[0][0] || "";
  return [group.key, sub];
}

export default function AdminPage({ refreshBootstrap, session, refreshSession }) {
  const [loginState, setLoginState] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [adminData, setAdminData] = useState(null);
  const [adminError, setAdminError] = useState("");
  const [initialGroup, initialSub] = readAdminHash();
  const [activeGroup, setActiveGroup] = useState(initialGroup);
  const [activeSubTab, setActiveSubTab] = useState(initialSub);

  usePageSeo({
    seo: {
      title: "Admin - Renowned",
      description: "Renowned admin dashboard",
      canonicalUrl: "",
      noindex: true,
      ogImage: "",
    },
  });

  useEffect(() => {
    if (!session.authenticated) {
      setAdminData(null);
      return;
    }

    async function loadAdmin() {
      try {
        setAdminData(await api.getAdminData());
      } catch (error) {
        setAdminError(error.message || "Unable to load admin data.");
      }
    }

    loadAdmin();
  }, [session.authenticated]);

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");
    try {
      await api.login(loginState);
      await refreshSession();
      setAdminData(await api.getAdminData());
    } catch (error) {
      setLoginError(error.message || "Login failed.");
    }
  }

  async function handleLogout() {
    await api.logout();
    setAdminData(null);
    await refreshSession();
  }

  async function syncAfterSave(nextAdminData) {
    setAdminData(nextAdminData);
    await refreshBootstrap();
  }

  if (!session.authenticated) {
    return (
      <main className="admin-auth adm">
        <div className="admin-auth__card">
          <h1>Renowned admin</h1>
          <form onSubmit={handleLogin} className="adm-stack">
            <Field
              label="Username"
              autoComplete="username"
              value={loginState.username}
              onChange={(value) => setLoginState((current) => ({ ...current, username: value }))}
            />
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              value={loginState.password}
              onChange={(value) => setLoginState((current) => ({ ...current, password: value }))}
            />
            <button className="button-primary" type="submit">Log in</button>
            {loginError ? <p className="status-line status-line--error">{loginError}</p> : null}
          </form>
        </div>
      </main>
    );
  }

  if (!adminData) {
    return <div className="state-shell">{adminError || "Loading admin…"}</div>;
  }

  const activeGroupConfig = ADMIN_NAV.find((group) => group.key === activeGroup) || ADMIN_NAV[0];

  function go(groupKey, subKey) {
    const group = ADMIN_NAV.find((entry) => entry.key === groupKey) || ADMIN_NAV[0];
    const sub = subKey || (group.subTabs ? group.subTabs[0][0] : "");
    if (group.key === activeGroup && sub === activeSubTab) return;
    if (!confirmDiscard()) return;
    setActiveGroup(group.key);
    setActiveSubTab(sub);
    window.history.replaceState(null, "", `#${sub && sub !== group.key ? `${group.key}/${sub}` : group.key}`);
    window.scrollTo(0, 0);
  }

  return (
    <main className="admin-shell adm">
      <aside className="adm-side">
        <div className="adm-side__brand">
          <Link to="/" title="View site">Renowned</Link>
          <span>Admin</span>
        </div>
        <nav className="adm-side__nav" aria-label="Admin sections">
          {ADMIN_NAV.map((group) => (
            <button
              key={group.key}
              className={`adm-side__link ${activeGroup === group.key ? "is-active" : ""}`}
              aria-current={activeGroup === group.key ? "page" : undefined}
              onClick={() => go(group.key)}
              type="button"
            >
              {group.label}
            </button>
          ))}
        </nav>
        <div className="adm-side__foot">
          <a href="/" target="_blank" rel="noreferrer">View site ↗</a>
          <button type="button" onClick={handleLogout}>Log out</button>
        </div>
      </aside>
      <section className="adm-main">
        {activeGroupConfig?.subTabs ? (
          <nav className="adm-tabs" aria-label={`${activeGroupConfig.label} sections`}>
            {activeGroupConfig.subTabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`adm-tabs__tab ${activeSubTab === key ? "is-active" : ""}`}
                aria-current={activeSubTab === key ? "page" : undefined}
                onClick={() => go(activeGroupConfig.key, key)}
              >
                {label}
              </button>
            ))}
          </nav>
        ) : null}

        {activeGroup === "dashboard" ? <DashboardAdmin /> : null}
        {activeGroup === "audience" && activeSubTab === "funnel" ? <FunnelAdmin /> : null}

        {activeGroup === "orders" ? <OrdersAdmin assets={adminData.assets || []} /> : null}
        {activeGroup === "delivery" ? (
          <div className="adm-page">
            <AdminHeader title="Backer delivery" meta={<span>Campaigns for sending backers their digital rewards.</span>} />
            <DeliveryAdmin />
          </div>
        ) : null}

        {activeGroup === "products" ? (
          <IssuesWorkspace
            issues={adminData.issues || []}
            assets={adminData.assets || []}
            bundle={adminData.bundle}
            onSaveIssue={async (issue) => syncAfterSave(await api.saveIssue(issue))}
            onAdminData={syncAfterSave}
            onSaveBundle={async (bundle) => syncAfterSave(await api.saveBundle(bundle))}
            onCreateBundlePrice={(unitAmountCents) => api.createBundlePrice(unitAmountCents)}
          />
        ) : null}

        {activeGroup === "audience" && activeSubTab === "customers" ? <CustomersAdmin /> : null}
        {activeGroup === "audience" && activeSubTab === "leads" ? (
          <LeadsAdmin
            leads={adminData.leads || []}
            issues={adminData.issues || []}
            onDelete={async (leadId) => syncAfterSave(await api.deleteLead(leadId))}
          />
        ) : null}

        {activeGroup === "content" && activeSubTab === "pages" ? (
          <PageWorkspace
            pages={adminData.pages}
            assets={adminData.assets}
            teamMembers={adminData.teamMembers || []}
            onSavePage={async (page) => syncAfterSave(await api.savePage(page))}
            onSaveTeamMember={async (member) => syncAfterSave(await api.saveTeamMember(member))}
          />
        ) : null}
        {activeGroup === "content" && activeSubTab === "letters" ? (
          <LettersAdmin
            letters={adminData.lettersSubmissions}
            onSave={async (letter) => syncAfterSave(await api.saveLetter(letter))}
          />
        ) : null}
        {activeGroup === "content" && activeSubTab === "assets" ? (
          <AssetsEditor
            assets={adminData.assets}
            assetFolders={adminData.assetFolders || []}
            onUpload={async (payload) => syncAfterSave(await api.uploadAssets(payload))}
            onSaveAsset={async (asset) => syncAfterSave(await api.saveAsset(asset))}
            onSaveAssetFolders={async (folders) => syncAfterSave(await api.saveAssetFolders(folders))}
            onDelete={async (assetId) => syncAfterSave(await api.deleteAsset(assetId))}
            onCreateVariant={async (assetId, variant) =>
              syncAfterSave(await api.createAssetVariant(assetId, variant))
            }
            onUpdateVariant={async (assetId, variantId, variant) =>
              syncAfterSave(await api.updateAssetVariant(assetId, variantId, variant))
            }
            onDeleteVariant={async (assetId, variantId) =>
              syncAfterSave(await api.deleteAssetVariant(assetId, variantId))
            }
          />
        ) : null}
        {activeGroup === "content" && activeSubTab === "redirects" ? (
          <SimpleCollectionEditor
            title="Redirects"
            items={adminData.redirects}
            assets={adminData.assets}
            onSave={async (redirect) => syncAfterSave(await api.saveRedirect(redirect))}
            onDelete={async (redirectId) => syncAfterSave(await api.deleteRedirect(redirectId))}
            itemLabel="Redirect"
            describeItem={(item) => item.sourcePath}
            describeDetail={(item) => `${item.active ? "" : "Off · "}${item.type} → ${item.destination}`}
            createItem={() => {
              const nextNumber = adminData.redirects.length + 1;
              return {
                id: `redirect-${crypto.randomUUID()}`,
                sourcePath: `/new-redirect-${nextNumber}`,
                destination: "https://example.com",
                type: "302",
                active: true,
              };
            }}
            createLabel="Add redirect"
            deleteLabel="Delete redirect"
            fields={[
              { key: "active", label: "Active", type: "checkbox" },
              { key: "sourcePath", label: "From path", hint: "A path on this site, e.g. /kickstarter" },
              { key: "destination", label: "To", hint: "Any URL or site path." },
              {
                key: "type",
                label: "Type",
                type: "select",
                options: [
                  ["302", "Temporary (302)"],
                  ["301", "Permanent (301)"],
                ],
              },
            ]}
          />
        ) : null}

        {activeGroup === "settings" ? (
          <SettingsEditor
            siteSettings={adminData.siteSettings}
            assets={adminData.assets}
            onSave={async (siteSettings) => syncAfterSave(await api.saveSiteSettings(siteSettings))}
          />
        ) : null}
      </section>
    </main>
  );
}



