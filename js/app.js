/* Nia Miah Studios: shared client */
(function () {
  const cfg = window.NM_CONFIG;
  const sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
  });

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const param = (k) => new URLSearchParams(location.search).get(k);
  const slugify = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
  const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };

  // ---- session id (light, per tab) ----
  function sessionId() {
    try {
      let id = sessionStorage.getItem("nm_sid");
      if (!id) { id = crypto.randomUUID().replace(/-/g, ""); sessionStorage.setItem("nm_sid", id); }
      return id;
    } catch { return null; }
  }
  const isBot = () => navigator.webdriver || /bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(navigator.userAgent);

  let currentUser = null;
  async function track(type, extra = {}) {
    if (isBot()) return;
    try {
      await sb.from("events").insert({
        type, path: (extra.path || location.pathname + location.search).slice(0, 300),
        ref_id: extra.ref_id || null, session_id: sessionId(),
        user_id: currentUser ? currentUser.id : null,
        referrer: document.referrer ? document.referrer.slice(0, 300) : null
      });
    } catch (e) { /* analytics never blocks the page */ }
  }

  // ---- covers ----
  const signedCache = new Map();
  async function coverSrc(book) {
    if (book.cover_url) return book.cover_url;
    if (!book.cover_path) return null;
    if (signedCache.has(book.cover_path)) return signedCache.get(book.cover_path);
    const { data } = await sb.storage.from("covers").createSignedUrl(book.cover_path, 3600);
    const url = data ? data.signedUrl : null;
    signedCache.set(book.cover_path, url);
    return url;
  }

  // ---- video embeds (YouTube / Vimeo only) ----
  function embedFor(url) {
    // self-hosted episodes live on this site under /video/
    if (typeof url === "string" && /^\/video\/[\w.-]+\.mp4$/.test(url)) return { file: url, vertical: false };
    const u = safeUrl(url); if (!u) return null;
    const x = new URL(u); const h = x.hostname.replace(/^www\.|^m\./, "");
    let id = null;
    if (h === "youtu.be") id = x.pathname.slice(1);
    else if (h === "youtube.com" || h === "youtube-nocookie.com") {
      id = x.searchParams.get("v") || (x.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/) || [])[1];
    }
    if (id && /^[\w-]{6,20}$/.test(id)) return { src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`, vertical: /\/shorts\//.test(x.pathname) };
    if (h === "vimeo.com" || h === "player.vimeo.com") {
      const vid = (x.pathname.match(/(\d{6,})/) || [])[1];
      if (vid) return { src: `https://player.vimeo.com/video/${vid}?dnt=1`, vertical: false };
    }
    return null;
  }
  function openPlayer({ url, title, refId, poster, kind = "episode_play" }) {
    const em = embedFor(url);
    if (!em) { const s = safeUrl(url); if (s) window.open(s, "_blank", "noopener"); return; }
    let d = $("#nm-player");
    if (!d) {
      d = document.createElement("dialog"); d.id = "nm-player"; d.className = "player";
      d.innerHTML = `<div class="frame"></div><div class="bar"><strong class="ptitle"></strong><form method="dialog"><button class="action">Close</button></form></div>`;
      d.addEventListener("close", () => { $(".frame", d).innerHTML = ""; });
      document.body.appendChild(d);
    }
    d.classList.toggle("vertical", !!em.vertical);
    $(".ptitle", d).textContent = title || "";
    if (em.file) {
      const v = document.createElement("video");
      v.src = em.file; v.controls = true; v.autoplay = true; v.playsInline = true; v.preload = "metadata"; if (poster) v.poster = poster;
      v.setAttribute("controlsList", "nodownload"); v.addEventListener("contextmenu", (e) => e.preventDefault());
      $(".frame", d).replaceChildren(v); d.showModal(); track(kind, { ref_id: refId }); return;
    }
    const f = document.createElement("iframe");
    f.src = em.src; f.title = title || "Video player";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true;
    f.referrerPolicy = "strict-origin-when-cross-origin";
    $(".frame", d).replaceChildren(f);
    d.showModal();
    track(kind, { ref_id: refId });
  }

  // ---- header account link ----
  async function initHeader() {
    const { data } = await sb.auth.getSession();
    currentUser = data.session ? data.session.user : null;
    const nav = $("header nav");
    if (nav && !$(".navacct", nav)) {
      const a = document.createElement("a"); a.className = "navacct";
      a.href = currentUser ? "/account" : "/signin"; a.textContent = currentUser ? "Account" : "Sign in";
      nav.appendChild(a);
    }
    return currentUser;
  }

  async function getProfile() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    return data ? { ...data, email: user.email } : { id: user.id, email: user.email, role: "reader" };
  }

  function bookCard(b, coverUrl) {
    const href = `/book?slug=${encodeURIComponent(b.slug)}`;
    const author = b.authors ? b.authors.pen_name : "";
    return `<article class="book"><a href="${href}">${coverUrl ? `<img src="${esc(coverUrl)}" alt="${esc(b.title)} cover" loading="lazy">` : `<div class="art" style="min-height:340px"><span class="micro">Cover pending</span></div>`}</a>
      <span class="micro">${esc(author)}</span><h3>${esc(b.title)}</h3><a class="textlink" href="${href}">Explore the book ↗</a></article>`;
  }

  // purchase-link tracking
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-buy]");
    if (a) track("purchase_click", { ref_id: a.dataset.buy, path: location.pathname + location.search });
  });

  window.NM = { sb, $, $$, esc, param, slugify, safeUrl, track, coverSrc, embedFor, openPlayer, initHeader, getProfile, bookCard,
    get user() { return currentUser; } };

  document.addEventListener("DOMContentLoaded", async () => {
    await initHeader();
    if (!document.body.dataset.notrack) track("page_view");
  });
})();
