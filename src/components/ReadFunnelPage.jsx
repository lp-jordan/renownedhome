import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { createFunnelTracker } from "../lib/funnelAnalytics";
import { useSeo } from "../lib/seo";

// /read — the Instagram landing flow for Issue #1: three swipeable story
// slides over one panning illustration, an email gate, a full-screen mobile
// reader (swipe, tap zones, pinch/double-tap zoom, guided panel view), and the
// bundle offer as the reader's final page.
//
// Page images come from /api/read/* and are only served after the email gate
// (see the "Free reader" block in server.js).

const FUNNEL_ID = "read-issue-1";
const ISSUE_SLUG = "/issue-1";
const HINT_DELAY_MS = 3000;
const PAN_RATE = 0.35; // background moves at this fraction of the swipe
const PAN_FOCUS_X = 0.47; // part of the image centred on slide 1
const PAN_FOCUS_Y = 0.3; // part kept in view when the image is cropped vertically
const RESUME_KEY = "rn-read-page";

const COPY = {
  introHeading: "A supernatural detective mystery.",
  introBody: [
    "Renowned is a 6-part period detective story set in 1920s Denver. It’s a fusion of my favorite things — history, mystery, and a pinch of the supernatural.",
    "It’s a passion project, funded out of pocket and through crowdfunding campaigns. Every dollar brought in is invested back into the story.",
    "The best way to support us is to buy it, read it, and come back for more when the next issue launches.",
    "We hope you love it. We love making it.",
  ],
  teamHeading: "I’m Jordan.",
  teamBody: "I make Renowned with a small independent team.",
  offerHeading: "Read issue #1 free.",
  offerBody: "Enter your email to read the whole first issue now. We’ll only ever email you when a new issue launches.",
  offerButton: "Read issue #1",
  continueButton: "Continue reading",
  endHeading: "Thanks for reading! The story’s not over…",
  endBody: "Get The Story So Far: issues #1 and #2 plus the prequel one-shot, 3:10 to Nowhere!",
  buyButton: "Keep reading for $15",
};

function sortByOrder(items) {
  return [...items].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

// /api/assets/<id> → a resized WebP copy at the given width
function sized(url, width) {
  const match = /^\/api\/assets\/([^/?#]+)$/.exec(url || "");
  return match ? `/api/img/${match[1]}/${width}` : url || "";
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function readResume() {
  try {
    return Number(window.localStorage.getItem(RESUME_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeResume(page) {
  try {
    window.localStorage.setItem(RESUME_KEY, String(page));
  } catch {
    // private mode: resume just won't persist
  }
}

export default function ReadFunnelPage({ bootstrap }) {
  const issue = bootstrap.issues.find((entry) => entry.slug === ISSUE_SLUG) || null;
  const home = bootstrap.pages.find((page) => page.slug === "/");
  const panImage = home?.hero?.backgroundImage || "";
  const wordmark = home?.hero?.titleImage || "";
  const team = sortByOrder(bootstrap.teamMembers || []);
  const bundle = bootstrap.bundle;

  const [memberId, setMemberId] = useState(team[0]?.id);
  const [pages, setPages] = useState(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const deckRef = useRef(null);
  const hintRef = useRef(null);
  const panRef = useRef(null);
  const dotsRef = useRef(null);

  const trackerRef = useRef(null);
  if (!trackerRef.current) {
    trackerRef.current = createFunnelTracker(FUNNEL_ID);
  }
  const seenRef = useRef(new Set());
  const mountedAtRef = useRef(Date.now());

  useSeo(
    "Read Renowned #1 Free | Renowned",
    "Read the full first issue of Renowned free — a supernatural detective mystery set in 1920s Denver.",
    typeof window !== "undefined" ? `${window.location.origin}/read` : "",
    false,
    issue?.coverImage || ""
  );

  function trackSection(section) {
    if (seenRef.current.has(section)) return;
    seenRef.current.add(section);
    trackerRef.current.track("section_view", { section });
  }

  function trackCta(target) {
    trackerRef.current.track("cta_click", { target });
    trackerRef.current.flush(true);
  }

  // time on page + flush on leave
  useEffect(() => {
    const tracker = trackerRef.current;
    const record = () => {
      tracker.track("time_on_page", { seconds: Math.round((Date.now() - mountedAtRef.current) / 1000) });
      tracker.flush(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") record();
    };
    window.addEventListener("pagehide", record);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", record);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // returning visitor who already entered an email: pages load without the form
  useEffect(() => {
    if (!issue) return;
    let alive = true;
    api
      .getReaderPages(issue.id)
      .then((result) => {
        if (alive) setPages(result.pages);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [issue?.id]);

  // slides: dots, swipe hint, parallax background
  useEffect(() => {
    const deck = deckRef.current;
    const hint = hintRef.current;
    const panimg = panRef.current;
    const dots = [...(dotsRef.current?.children || [])];
    const slides = [...deck.children];
    const names = ["intro", "team", "offer"];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctrl = new AbortController();
    const on = { signal: ctrl.signal };
    let hintTimer = 0;
    let raf = 0;
    let geo = null;

    const setIdx = (i) => {
      dots.forEach((dot, j) => dot.setAttribute("aria-current", String(j === i)));
      hint.classList.remove("on");
      hint.dataset.next = String(i + 1);
      clearTimeout(hintTimer);
      if (i < slides.length - 1) hintTimer = setTimeout(() => hint.classList.add("on"), HINT_DELAY_MS);
      trackSection(names[i]);
    };
    const slideObs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setIdx(slides.indexOf(e.target))),
      { root: deck, threshold: 0.6 }
    );
    slides.forEach((slide) => slideObs.observe(slide));

    const size = () => {
      const vw = deck.clientWidth;
      const vh = deck.clientHeight;
      const nw = panimg.naturalWidth || 2067;
      const nh = panimg.naturalHeight || 1136;
      const span = still ? 0 : PAN_RATE * vw * (slides.length - 1);
      const k = Math.max(vh / nh, (vw + span) / nw);
      const iw = nw * k;
      const ih = nh * k;
      panimg.style.width = `${iw}px`;
      panimg.style.height = `${ih}px`;
      geo = { x0: Math.max(0, Math.min(PAN_FOCUS_X * iw - vw / 2, iw - vw - span)), y: -(ih - vh) * PAN_FOCUS_Y };
    };
    const pan = () => {
      raf = 0;
      if (!geo) size();
      const x = geo.x0 + (still ? 0 : deck.scrollLeft * PAN_RATE);
      panimg.style.transform = `translate3d(${-x}px,${geo.y}px,0)`;
    };
    const resize = () => {
      geo = null;
      pan();
    };
    deck.addEventListener("scroll", () => {
      if (!raf) raf = requestAnimationFrame(pan);
    }, { ...on, passive: true });
    window.addEventListener("resize", resize, on);
    if (panimg.complete) pan();
    else panimg.addEventListener("load", resize, on);

    return () => {
      ctrl.abort();
      slideObs.disconnect();
      clearTimeout(hintTimer);
      cancelAnimationFrame(raf);
    };
  }, []);

  function goSlide(i) {
    const slides = deckRef.current?.children;
    slides?.[clamp(i, 0, slides.length - 1)]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  useEffect(() => {
    if (readerOpen) return undefined;
    const onKey = (e) => {
      if (e.target.tagName === "INPUT") return;
      const current = Number(hintRef.current?.dataset.next || 1) - 1;
      if (e.key === "ArrowRight") goSlide(current + 1);
      if (e.key === "ArrowLeft") goSlide(current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readerOpen]);

  function openReader() {
    trackSection("reader");
    setReaderOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!issue || submitting) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError("That email doesn’t look right.");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      await api.unlockReader(email.trim(), issue.slug);
      const result = await api.getReaderPages(issue.id);
      setPages(result.pages);
      trackCta("mailing");
      openReader();
    } catch (err) {
      setFormError(err.message || "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const member = team.find((entry) => entry.id === memberId) || team[0];

  return (
    <div className="rf">
      <div className="rf-pan" aria-hidden="true">
        {panImage ? <img ref={panRef} src={sized(panImage, 2560)} alt="" fetchPriority="high" /> : <img ref={panRef} alt="" />}
      </div>

      <div className="rf-deck" ref={deckRef}>
        <section className="rf-slide" aria-label="About Renowned">
          <div className="rf-copy">
            <h2>{COPY.introHeading}</h2>
            {COPY.introBody.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </section>

        <section className="rf-slide" aria-label="The team">
          <div className="rf-copy">
            <h2>{COPY.teamHeading}</h2>
            <p>{COPY.teamBody}</p>
            <div className="rf-team" role="tablist" aria-label="Team">
              {team.map((entry) => (
                <button
                  key={entry.id}
                  className="rf-who"
                  type="button"
                  role="tab"
                  aria-selected={entry.id === member?.id}
                  onClick={() => setMemberId(entry.id)}
                >
                  <img src={sized(entry.image, 192)} alt="" width="60" height="60" />
                  {String(entry.name || "").split(" ")[0]}
                </button>
              ))}
            </div>
            {member ? (
              <div className="rf-bio" role="tabpanel" aria-live="polite">
                <b>{member.name}</b>
                <span>{member.role}</span>
                <p>{member.bio}</p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="rf-slide" aria-label="Read issue one free">
          <div className="rf-copy">
            {issue?.coverImage ? (
              <img className="rf-cover" src={sized(issue.coverImage, 320)} alt="Renowned issue #1 cover" width="96" height="137" />
            ) : null}
            <h2>{COPY.offerHeading}</h2>
            {pages ? (
              <button className="rf-btn" type="button" onClick={openReader}>
                {COPY.continueButton}
              </button>
            ) : (
              <>
                <p>{COPY.offerBody}</p>
                <form className="rf-form" onSubmit={handleSubmit} noValidate>
                  <input
                    type="email"
                    id="rf-email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@email.com"
                    aria-label="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <button className="rf-btn" type="submit" disabled={submitting}>
                    {submitting ? "Opening…" : COPY.offerButton}
                  </button>
                  <p className="rf-err" role="alert">
                    {formError}
                  </p>
                </form>
              </>
            )}
          </div>
        </section>
      </div>

      {wordmark ? <img className="rf-brand" src={sized(wordmark, 480)} alt="Renowned" /> : null}
      <div className="rf-foot">
        <div className="rf-dots" ref={dotsRef} role="tablist">
          {["About Renowned", "The team", "Read issue one free"].map((label, i) => (
            <button key={label} className="rf-dot" type="button" role="tab" aria-label={label} onClick={() => goSlide(i)} />
          ))}
        </div>
      </div>
      <button
        className="rf-hint"
        ref={hintRef}
        type="button"
        aria-label="Next"
        onClick={() => goSlide(Number(hintRef.current?.dataset.next || 1))}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {readerOpen && pages && issue ? (
        <Reader
          issueId={issue.id}
          pages={pages}
          bundle={bundle}
          onClose={() => setReaderOpen(false)}
          onPage={(page, pageCount) => trackerRef.current.track("reader_page", { page, pageCount })}
          onReady={(pageCount) => trackerRef.current.track("reader_ready", { pageCount })}
          onEnd={() => trackSection("cta")}
          onBuy={() => trackCta("bundle")}
        />
      ) : null}
    </div>
  );
}

function Reader({ issueId, pages, bundle, onClose, onPage, onReady, onEnd, onBuy }) {
  const rootRef = useRef(null);
  const [thumbsOpen, setThumbsOpen] = useState(false);
  const [buyError, setBuyError] = useState("");
  const [buying, setBuying] = useState(false);
  const apiRef = useRef({});
  const N = pages.length;
  const pageUrl = (n, size) => `/api/read/${encodeURIComponent(issueId)}/pages/${n}/${size}`;

  // All gesture/zoom/panel logic runs imperatively on the DOM: it updates on
  // every touchmove, and keeping it out of React state keeps it at 60fps.
  useEffect(() => {
    const root = rootRef.current;
    const track = root.querySelector(".rf-track");
    const chrome = root.querySelector(".rf-chrome");
    const count = root.querySelector(".rf-count");
    const tip = root.querySelector(".rf-tip");
    const guideBtn = root.querySelector(".rf-guide");
    const pgs = [...track.children];
    const fits = pgs.slice(0, N).map((p) => p.querySelector(".rf-fit"));
    const his = fits.map((f) => f.querySelector(".rf-hi"));
    const ctrl = new AbortController();
    const on = { signal: ctrl.signal };
    const timers = [];

    const state = pages.map(() => ({ s: 1, tx: 0, ty: 0 }));
    let cur = 0;
    let ready = false;
    let guided = false;
    let panel = -1;
    let enterAtEnd = false;

    his.forEach((h) => h.addEventListener("load", () => h.classList.add("ok"), on));

    const load = (i, hd) => {
      if (i < 0 || i >= N) return;
      const h = his[i];
      const want = pageUrl(i + 1, hd ? "hd" : "std");
      if (h.dataset.src === want || (!hd && h.dataset.src)) return;
      h.dataset.src = want;
      if (!h.getAttribute("src")) {
        h.src = want;
        return;
      }
      const im = new Image();
      im.onload = () => {
        h.src = want;
      };
      im.src = want;
    };

    const box = (i) => {
      const W = track.clientWidth;
      const H = track.clientHeight;
      const ar = pages[i].ar;
      const fw = Math.min(W, H * ar);
      const fh = fw / ar;
      return { W, H, fw, fh, fx: (W - fw) / 2, fy: (H - fh) / 2 };
    };
    const reset = (i) => {
      state[i] = { s: 1, tx: 0, ty: 0 };
    };
    const apply = (i, anim) => {
      const z = state[i];
      const b = box(i);
      const sw = z.s * b.fw;
      const sh = z.s * b.fh;
      z.tx = sw <= b.W ? (b.W - sw) / 2 - b.fx : clamp(z.tx, b.W - b.fx - sw, -b.fx);
      z.ty = sh <= b.H ? (b.H - sh) / 2 - b.fy : clamp(z.ty, b.H - b.fy - sh, -b.fy);
      fits[i].classList.toggle("anim", Boolean(anim));
      fits[i].style.transform = `translate3d(${z.tx}px,${z.ty}px,0) scale(${z.s})`;
      const zoomed = z.s > 1.01;
      pgs[i].classList.toggle("zoomed", zoomed);
      if (i === cur) track.classList.toggle("locked", zoomed);
      if (z.s > 1.3) load(i, true);
    };
    const guide = (i, anim = true) => {
      const b = box(i);
      const list = pages[i].panels || [];
      const mask = pgs[i].querySelector(".rf-mask");
      if (!guided || panel < 0 || panel >= list.length) {
        reset(i);
        apply(i, anim);
        mask.style.width = `${b.fw}px`;
        mask.style.height = `${b.fh}px`;
        return;
      }
      const [x, y, w, h] = list[panel];
      const pw = w * b.fw;
      const ph = h * b.fh;
      const s = Math.min(b.W / pw, b.H / ph) * 0.98;
      const tx = b.W / 2 - b.fx - s * (x * b.fw + pw / 2);
      const ty = b.H / 2 - b.fy - s * (y * b.fh + ph / 2);
      state[i] = { s, tx, ty };
      fits[i].classList.toggle("anim", anim);
      fits[i].style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
      mask.style.width = `${pw * s}px`;
      mask.style.height = `${ph * s}px`;
      if (s > 1.3) load(i, true);
    };

    const setCur = (i) => {
      if (ready && i === cur) return;
      const prev = cur;
      cur = i;
      ready = true;
      if (prev < N && prev !== i && !guided) {
        reset(prev);
        apply(prev);
      }
      track.classList.remove("locked");
      [i - 1, i, i + 1, i + 2].forEach((k) => load(k, false));
      count.textContent = `${Math.min(i + 1, N)} / ${N}`;
      count.classList.toggle("off", i >= N);
      if (i < N) {
        writeResume(i);
        onPage(i + 1, N);
        if (guided) {
          panel = enterAtEnd && pages[i].panels?.length ? pages[i].panels.length : -1;
          guide(i, false);
        }
      } else {
        onEnd();
      }
      enterAtEnd = false;
    };
    let sraf = 0;
    track.addEventListener("scroll", () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        sraf = 0;
        const i = Math.round(track.scrollLeft / track.clientWidth);
        if (i !== cur) setCur(i);
      });
    }, { ...on, passive: true });
    const goPage = (i, smooth = true) => {
      const target = clamp(i, 0, N);
      track.scrollTo({ left: target * track.clientWidth, behavior: smooth ? "smooth" : "instant" });
      if (!smooth) setCur(target);
    };
    const next = () => {
      if (cur >= N) return;
      const L = pages[cur].panels?.length || 0;
      if (guided && L && panel < L) {
        panel += 1;
        guide(cur);
        return;
      }
      if (!guided && state[cur].s > 1.01) {
        reset(cur);
        apply(cur, true);
      }
      goPage(cur + 1);
    };
    const prev = () => {
      if (guided && cur < N && panel > -1 && pages[cur].panels?.length) {
        panel -= 1;
        guide(cur);
        return;
      }
      if (cur === 0) return;
      if (!guided && cur < N && state[cur].s > 1.01) {
        reset(cur);
        apply(cur, true);
      }
      enterAtEnd = true;
      goPage(cur - 1);
    };

    let chromeTimer = 0;
    const showChrome = (show) => {
      chrome.classList.toggle("on", show);
      clearTimeout(chromeTimer);
      if (show) chromeTimer = setTimeout(() => chrome.classList.remove("on"), 3500);
    };
    const zoomAt = (i, s2, X, Y, anim) => {
      const z = state[i];
      const b = box(i);
      const u = (X - b.fx - z.tx) / z.s;
      const v = (Y - b.fy - z.ty) / z.s;
      z.s = s2;
      z.tx = X - b.fx - s2 * u;
      z.ty = Y - b.fy - s2 * v;
      apply(i, anim);
    };

    // taps: left 30% back, right 30% forward, middle shows controls; double-tap the middle to zoom
    let lastTap = 0;
    let tapTimer = 0;
    let moved = false;
    track.addEventListener("click", (e) => {
      if (cur >= N) return;
      if (moved) {
        moved = false;
        return;
      }
      const W = track.clientWidth;
      const x = e.clientX;
      const now = Date.now();
      const zone = x < W * 0.3 ? -1 : x > W * 0.7 ? 1 : 0;
      const zoomed = !guided && state[cur].s > 1.01;
      if (guided) {
        if (zone < 0) prev();
        else if (zone > 0) next();
        else showChrome(!chrome.classList.contains("on"));
        return;
      }
      if (zone && !zoomed) {
        if (zone > 0) next();
        else prev();
        return;
      }
      clearTimeout(tapTimer);
      if (now - lastTap < 300) {
        lastTap = 0;
        if (zoomed) {
          reset(cur);
          apply(cur, true);
        } else {
          zoomAt(cur, 2.5, x, e.clientY, true);
        }
        return;
      }
      lastTap = now;
      tapTimer = setTimeout(() => showChrome(!chrome.classList.contains("on")), 300);
    }, on);

    // pinch to zoom, drag to pan while zoomed
    let g = null;
    const dist = (a, c) => Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY);
    track.addEventListener("touchstart", (e) => {
      moved = false;
      if (guided || cur >= N) return;
      const z = state[cur];
      const b = box(cur);
      if (e.touches.length === 2) {
        const [a, c] = e.touches;
        const mx = (a.clientX + c.clientX) / 2;
        const my = (a.clientY + c.clientY) / 2;
        g = { type: "pinch", d0: dist(a, c), s0: z.s, u: (mx - b.fx - z.tx) / z.s, v: (my - b.fy - z.ty) / z.s };
        track.classList.add("locked");
      } else if (e.touches.length === 1 && z.s > 1.01) {
        g = { type: "pan", x: e.touches[0].clientX, y: e.touches[0].clientY, tx: z.tx, ty: z.ty };
      }
    }, { ...on, passive: true });
    track.addEventListener("touchmove", (e) => {
      if (!g) return;
      e.preventDefault();
      const z = state[cur];
      const b = box(cur);
      if (g.type === "pinch" && e.touches.length === 2) {
        const [a, c] = e.touches;
        const mx = (a.clientX + c.clientX) / 2;
        const my = (a.clientY + c.clientY) / 2;
        z.s = clamp((g.s0 * dist(a, c)) / g.d0, 1, 4);
        z.tx = mx - b.fx - z.s * g.u;
        z.ty = my - b.fy - z.s * g.v;
        apply(cur, false);
      } else if (g.type === "pan") {
        const t = e.touches[0];
        const dx = t.clientX - g.x;
        const dy = t.clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
        z.tx = g.tx + dx;
        z.ty = g.ty + dy;
        apply(cur, false);
      }
    }, { ...on, passive: false });
    track.addEventListener("touchend", (e) => {
      if (!g) return;
      if (!e.touches.length) {
        if (state[cur].s < 1.05) {
          reset(cur);
          apply(cur, true);
        }
        g = null;
      } else if (g.type === "pinch") {
        const z = state[cur];
        g = { type: "pan", x: e.touches[0].clientX, y: e.touches[0].clientY, tx: z.tx, ty: z.ty };
      }
    }, on);

    const hasPanels = pages.some((page) => page.panels?.length);
    guideBtn.hidden = !hasPanels;
    guideBtn.addEventListener("click", () => {
      guided = !guided;
      guideBtn.setAttribute("aria-pressed", String(guided));
      root.classList.toggle("guided", guided);
      pages.forEach((_, i) => {
        reset(i);
        apply(i);
      });
      panel = -1;
      if (cur < N) guide(cur);
      showChrome(true);
    }, on);

    window.addEventListener("resize", () => {
      track.scrollLeft = cur * track.clientWidth;
      pages.forEach((_, i) => (guided && i === cur ? guide(i, false) : apply(i)));
    }, on);
    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "Escape") onClose();
    }, on);

    apiRef.current = { goPage };
    const start = requestAnimationFrame(() => {
      pages.forEach((_, i) => apply(i));
      goPage(clamp(readResume(), 0, N - 1), false);
      onReady(N);
    });
    tip.classList.add("on");
    timers.push(setTimeout(() => tip.classList.remove("on"), 2600));
    document.documentElement.classList.add("rf-reading");

    return () => {
      ctrl.abort();
      cancelAnimationFrame(start);
      cancelAnimationFrame(sraf);
      clearTimeout(chromeTimer);
      clearTimeout(tapTimer);
      timers.forEach(clearTimeout);
      document.documentElement.classList.remove("rf-reading");
    };
    // pages/issue are fixed for the reader’s lifetime; the callbacks only forward to refs
  }, [pages, issueId]);

  async function buy() {
    if (buying || !bundle) return;
    onBuy();
    setBuying(true);
    setBuyError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [{ kind: "bundle", bundleId: bundle.id, quantity: 1 }], cancelPath: "/read" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error || "Checkout isn’t available right now.");
      window.location.href = result.url;
    } catch (err) {
      setBuyError(err.message);
      setBuying(false);
    }
  }

  return (
    <div className="rf-reader" ref={rootRef} aria-label="Issue 1 reader">
      <div className="rf-track">
        {pages.map((page, i) => (
          <section className="rf-pg" key={page.n}>
            <div className="rf-fit" style={{ "--ar": page.ar }}>
              <img className="rf-lq" src={page.lq} alt="" />
              <img className="rf-hi" alt={`Page ${i + 1}`} decoding="async" />
            </div>
            <div className="rf-mask" />
          </section>
        ))}
        <section className="rf-pg rf-endpg">
          <div className="rf-wrap">
            {bundle?.coverImage ? (
              <img className="rf-art" src={sized(bundle.coverImage, 640)} alt="The Story So Far bundle: the prequel one-shot, issue #1 and issue #2" />
            ) : null}
            <h2>{COPY.endHeading}</h2>
            <p>{COPY.endBody}</p>
            <button className="rf-btn" type="button" onClick={buy} disabled={buying}>
              {buying ? "Opening checkout…" : COPY.buyButton}
            </button>
            {buyError ? (
              <p className="rf-err" role="alert">
                {buyError}
              </p>
            ) : null}
            <button
              className="rf-link"
              type="button"
              onClick={() => {
                writeResume(0);
                apiRef.current.goPage?.(0);
              }}
            >
              Read issue #1 again
            </button>
          </div>
        </section>
      </div>
      <div className="rf-chrome">
        <button className="rf-x" type="button" aria-label="Close reader" onClick={onClose}>
          ×
        </button>
        <button className="rf-guide" type="button" aria-pressed="false">
          Panel view
        </button>
      </div>
      <button className="rf-count" type="button" aria-label="Show all pages" onClick={() => setThumbsOpen(true)} />
      <div className="rf-tip">Tap the edges or swipe to turn</div>
      {thumbsOpen ? (
        <div className="rf-thumbs" aria-label="All pages">
          <button className="rf-x" type="button" aria-label="Close" onClick={() => setThumbsOpen(false)}>
            ×
          </button>
          <div>
            {pages.map((page, i) => (
              <button
                key={page.n}
                type="button"
                onClick={() => {
                  setThumbsOpen(false);
                  apiRef.current.goPage?.(i, false);
                }}
              >
                <img src={pageUrl(i + 1, "std")} alt="" loading="lazy" />
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
