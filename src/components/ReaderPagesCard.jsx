import { useRef, useState } from "react";
import { api } from "../lib/api";
import { Card } from "./AdminUI";

// Renders each PDF page in the browser (pdf.js), sends it to the server one page
// at a time, and the server makes the phone/zoom WebP sizes. Committing the
// batch swaps the issue's free-reader pages in one step.
const RENDER_WIDTH = 2000;

async function loadPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

async function renderPage(pdf, number) {
  const page = await pdf.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: RENDER_WIDTH / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  return blob;
}

export default function ReaderPagesCard({ issue, onAdminData, className = "" }) {
  const inputRef = useRef(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pages = issue.readerPages || [];

  async function handleFile(file) {
    if (!file || busy) return;
    setBusy(true);
    try {
      setStatus("Opening PDF…");
      const pdfjs = await loadPdfJs();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const batchId = crypto.randomUUID();
      const records = [];
      for (let n = 1; n <= pdf.numPages; n += 1) {
        setStatus(`Processing page ${n} of ${pdf.numPages}…`);
        const blob = await renderPage(pdf, n);
        const { page } = await api.uploadReaderPage(issue.id, batchId, n, blob);
        records.push(page);
      }
      setStatus("Saving…");
      onAdminData(await api.saveReaderPages(issue.id, { batchId, pages: records }));
      setStatus(`Done: ${records.length} pages are live on /read.`);
    } catch (err) {
      setStatus(err.message || "Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function clearPages() {
    if (busy || !window.confirm("Remove the free reader pages for this issue?")) return;
    setBusy(true);
    try {
      onAdminData(await api.saveReaderPages(issue.id, { batchId: "", pages: [] }));
      setStatus("Reader pages removed.");
    } catch (err) {
      setStatus(err.message || "Could not remove pages.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      className={className}
      title="Free reader pages (/read)"
      hint="Upload the digital-edition PDF (RGB, trimmed, no bleed or crop marks). Each page is turned into phone and zoom images that only people who entered their email on /read can open."
    >
      <p className={`adm-note ${!issue.isFree && pages.length ? "is-warning" : ""}`}>
        {pages.length ? `${pages.length} pages uploaded.` : "No pages uploaded yet."}
        {!issue.isFree && pages.length ? " Not live: turn on “Free to read in full” and save." : ""}
      </p>
      <div className="adm-inline">
        <label className={`button-secondary ${busy ? "is-busy" : ""}`}>
          {pages.length ? "Replace PDF" : "Upload PDF"}
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            hidden
            disabled={busy}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
        {pages.length ? (
          <button className="button-danger" type="button" disabled={busy} onClick={clearPages}>
            Remove pages
          </button>
        ) : null}
        {status ? <span className="adm-save-state" role="status">{status}</span> : null}
      </div>
    </Card>
  );
}
