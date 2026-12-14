(async () => {
  const { sb, $, $$, esc, slugify, safeUrl, coverSrc } = NM;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace("/signin?next=/admin"); return; }
  const me = await NM.getProfile();
  if (!me || me.role !== "admin") { $("#gate").innerHTML = `<p>This area is for studio administrators.</p><a class="action" href="/account">Your account ↗</a>`; return; }
  $("#gate").remove(); $("#adminui").classList.remove("hidden");

  const chip = (s) => `<span class="chip ${esc(s)}">${esc(s)}</span>`;
  const panel = (n) => $(`[data-panel="${n}"]`);
  const loaders = { queue: loadQueue, catalog: loadCatalog, watch: loadWatch, members: loadMembers, stats: loadStats };
  $(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    $$(".tabs [data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b));
    $$("[data-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== b.dataset.tab));
    loaders[b.dataset.tab]();
  });
  const note = (id) => { const el = $(`#note-${id}`); return el ? el.value.trim() || null : null; };
  const reviewBtns = (kind, id) => `<input id="note-${id}" placeholder="Note to author (optional)" style="min-width:200px"><button class="action" data-approve="${kind}:${id}">Approve</button><button class="action ghost" data-reject="${kind}:${id}">Reject</button>`;

  // ============ Review queue ============
  async function loadQueue() {
    const p = panel("queue"); p.innerHTML = `<p class="muted">Loading…</p>`;
    const [a, b, t] = await Promise.all([
      sb.from("authors").select("*").eq("status", "pending").order("created_at"),
      sb.from("books").select("*,authors(pen_name,status),book_links(retailer,url,sort),trailers(id,video_url,status)").eq("status", "pending").order("updated_at"),
      sb.from("trailers").select("*,books(title,status)").eq("status", "pending").order("created_at")
    ]);
    const authors = await Promise.all((a.data || []).map(async (x) => {
      let photo = null; if (x.photo_path) { const r = await sb.storage.from("covers").createSignedUrl(x.photo_path, 600); photo = r.data && r.data.signedUrl; }
      return `<div class="row"><div>${photo ? `<img src="${esc(photo)}" alt="">` : ""}</div><div class="meta"><span class="micro">Author profile</span><strong>${esc(x.pen_name)}</strong>
        ${x.bio ? `<p class="muted">${esc(x.bio)}</p>` : ""}${x.website ? `<span class="hint">${esc(x.website)}</span>` : ""}</div><div class="actions">${reviewBtns("authors", x.id)}</div></div>`;
    }));
    const bookRows = await Promise.all((b.data || []).map(async (x) => {
      const cover = await coverSrc(x);
      const links = (x.book_links || []).sort((m, n) => m.sort - n.sort).map((l) => `${esc(l.retailer)}: <a class="quiet" href="${esc(safeUrl(l.url) || "#")}" target="_blank" rel="noopener noreferrer">${esc(l.url)}</a>`).join("<br>");
      const tr = (x.trailers || [])[0];
      return `<div class="row"><div>${cover ? `<a href="${esc(cover)}" target="_blank" rel="noopener"><img src="${esc(cover)}" alt=""></a>` : ""}</div><div class="meta"><span class="micro">Book · by ${esc(x.authors ? x.authors.pen_name : "")} ${x.authors && x.authors.status !== "approved" ? "(author profile not yet approved)" : ""}</span>
        <strong>${esc(x.title)}</strong>${x.synopsis ? `<p class="muted">${esc(x.synopsis.slice(0, 500))}${x.synopsis.length > 500 ? "…" : ""}</p>` : ""}
        ${links ? `<span class="hint">${links}</span>` : `<span class="hint">No purchase links</span>`}
        ${tr ? `<span class="hint">Trailer: <a class="quiet" href="${esc(safeUrl(tr.video_url) || "#")}" target="_blank" rel="noopener noreferrer">${esc(tr.video_url)}</a> ${chip(tr.status)}</span>` : ""}
        <span class="hint">Rights confirmed ${x.rights_attested_at ? new Date(x.rights_attested_at).toLocaleString() : "no"}</span></div>
        <div class="actions">${reviewBtns("books", x.id)}</div></div>`;
    }));
    const trailers = (t.data || []).filter((x) => x.books && x.books.status !== "pending").map((x) => `<div class="row"><div></div><div class="meta"><span class="micro">Trailer</span><strong>${esc(x.books ? x.books.title : x.title)}</strong>
      <a class="quiet" href="${esc(safeUrl(x.video_url) || "#")}" target="_blank" rel="noopener noreferrer">${esc(x.video_url)}</a></div><div class="actions">${reviewBtns("trailers", x.id)}</div></div>`);
    const all = [...authors, ...bookRows, ...trailers];
    p.innerHTML = `<div class="sectionhead"><h2>Review queue.</h2><span class="micro">${all.length} waiting</span></div>
      <p class="hint" style="margin-bottom:20px">Approving a book also approves its pending trailer. A book appears publicly only when its author profile is approved too.</p>
      <div class="rows">${all.join("") || `<p class="muted">Nothing waiting. All caught up.</p>`}</div><p class="status" id="qstatus" role="status"></p>`;
  }
  panel("queue").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-approve],[data-reject]"); if (!b) return;
    const approve = !!b.dataset.approve; const [table, id] = (b.dataset.approve || b.dataset.reject).split(":");
    const row = { status: approve ? "approved" : "rejected", review_note: note(id) };
    if (table !== "trailers") row.reviewed_at = new Date().toISOString();
    b.disabled = true;
    const { error } = await sb.from(table).update(row).eq("id", id);
    if (!error && table === "books" && approve) await sb.from("trailers").update({ status: "approved" }).eq("book_id", id).eq("status", "pending");
    $("#qstatus").textContent = error ? error.message : approve ? "Approved." : "Rejected.";
    loadQueue();
  });

  // ============ Books & authors ============
  async function loadCatalog() {
    const p = panel("catalog"); p.innerHTML = `<p class="muted">Loading…</p>`;
    const [b, a] = await Promise.all([
      sb.from("books").select("id,slug,title,status,featured,sort,authors(pen_name)").order("sort").order("created_at", { ascending: false }),
      sb.from("authors").select("id,slug,pen_name,status,user_id").order("created_at")
    ]);
    p.innerHTML = `<h2>Books.</h2><p class="hint" style="margin:12px 0 20px">Featured books appear on the home page. Lower sort numbers show first.</p>
      <table><thead><tr><th>Title</th><th>Author</th><th>Status</th><th>Featured</th><th>Sort</th><th></th></tr></thead><tbody>
      ${(b.data || []).map((x) => `<tr><td>${x.status === "approved" ? `<a class="quiet" href="/book?slug=${encodeURIComponent(x.slug)}">${esc(x.title)}</a>` : esc(x.title)}</td><td>${esc(x.authors ? x.authors.pen_name : "")}</td><td>${chip(x.status)}</td>
        <td><input type="checkbox" data-feat="${x.id}" ${x.featured ? "checked" : ""} aria-label="Featured"></td><td><input type="number" data-sort="${x.id}" value="${x.sort}" style="width:80px"></td>
        <td>${x.status === "approved" ? `<button class="action ghost" data-unpub="${x.id}">Unpublish</button>` : ""}</td></tr>`).join("")}</tbody></table>
      <h2 style="margin-top:50px">Authors.</h2><table><thead><tr><th>Pen name</th><th>Status</th><th>Account</th><th></th></tr></thead><tbody>
      ${(a.data || []).map((x) => `<tr><td>${x.status === "approved" ? `<a class="quiet" href="/author?slug=${encodeURIComponent(x.slug)}">${esc(x.pen_name)}</a>` : esc(x.pen_name)}</td><td>${chip(x.status)}</td>
        <td>${x.user_id ? (x.user_id === me.id ? "You" : "Linked") : "No account linked"}</td>
        <td>${!x.user_id ? `<button class="action ghost" data-claim="${x.id}">Manage as me</button>` : ""}${x.status === "approved" && x.user_id !== me.id ? `<button class="action ghost" data-suspend="${x.id}">Suspend</button>` : ""}</td></tr>`).join("")}</tbody></table>
      <p class="status" id="cstatus" role="status"></p>`;
  }
  panel("catalog").addEventListener("change", async (e) => {
    const t = e.target; let res;
    if (t.dataset.feat) res = await sb.from("books").update({ featured: t.checked }).eq("id", t.dataset.feat);
    if (t.dataset.sort) res = await sb.from("books").update({ sort: parseInt(t.value, 10) || 100 }).eq("id", t.dataset.sort);
    if (res) $("#cstatus").textContent = res.error ? res.error.message : "Saved.";
  });
  panel("catalog").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return; let res;
    if (b.dataset.unpub) res = await sb.from("books").update({ status: "draft" }).eq("id", b.dataset.unpub);
    if (b.dataset.suspend) res = await sb.from("authors").update({ status: "rejected", review_note: "Suspended by admin" }).eq("id", b.dataset.suspend);
    if (b.dataset.claim) {
      const mine = await sb.from("authors").select("id").eq("user_id", me.id).maybeSingle();
      if (mine.data) { $("#cstatus").textContent = "Your account already manages an author profile."; return; }
      res = await sb.from("authors").update({ user_id: me.id }).eq("id", b.dataset.claim);
    }
    if (res) { $("#cstatus").textContent = res.error ? res.error.message : "Saved."; loadCatalog(); }
  });

  // ============ Series & episodes ============
  let books = [];
  async function loadWatch() {
    const p = panel("watch"); p.innerHTML = `<p class="muted">Loading…</p>`;
    const [s, b] = await Promise.all([
      sb.from("series").select("*,seasons(id,number,title,episodes(*))").order("sort"),
      sb.from("books").select("id,title").order("title")
    ]);
    books = b.data || [];
    p.innerHTML = (s.data || []).map(seriesBlock).join("") + `<div class="panel" style="margin-top:50px"><h2>Add a series.</h2><form data-newseries>${seriesFields({})}<div><button class="action">Create series</button></div></form></div><p class="status" id="wstatus" role="status"></p>`;
  }
  const bookOpts = (sel) => `<option value="">None</option>` + books.map((x) => `<option value="${x.id}" ${x.id === sel ? "selected" : ""}>${esc(x.title)}</option>`).join("");
  function seriesFields(s) {
    return `<div class="grid2"><label>Title<input name="title" required value="${esc(s.title || "")}"></label><label>Genre<input name="genre" value="${esc(s.genre || "")}"></label></div>
      <label>Logline<input name="logline" value="${esc(s.logline || "")}"></label>
      <label>Description<textarea name="description" style="min-height:90px">${esc(s.description || "")}</textarea></label>
      <div class="grid2"><label>Stage<select name="stage">${["upcoming", "in_production", "released"].map((v) => `<option value="${v}" ${s.stage === v ? "selected" : ""}>${v.replace("_", " ")}</option>`).join("")}</select></label>
      <label>Based on book<select name="related_book_id">${bookOpts(s.related_book_id)}</select></label></div>
      <div class="grid2"><label>Artwork path or https link<input name="cover_url" value="${esc(s.cover_url || "")}" placeholder="/img/covers/…"></label><label class="check" style="align-self:end"><input type="checkbox" name="published" ${s.published ? "checked" : ""}><span>Published</span></label></div>`;
  }
  function seriesBlock(s) {
    const seasons = (s.seasons || []).sort((a, b) => a.number - b.number);
    return `<div class="panel" style="margin-bottom:50px"><div class="sectionhead"><h2>${esc(s.title)}.</h2>${s.published ? `<a class="quiet" href="/series?slug=${encodeURIComponent(s.slug)}">View ↗</a>` : chip("draft")}</div>
      <details><summary class="micro" style="cursor:pointer">Series details</summary><form data-series="${s.id}" style="margin-top:16px">${seriesFields(s)}<div><button class="action">Save series</button></div></form></details>
      ${seasons.map((se) => `<h3 style="margin-top:20px">Season ${se.number}</h3>
        <table><thead><tr><th>#</th><th>Title</th><th>Synopsis</th><th>Video (YouTube/Vimeo link or /video/file.mp4)</th><th>Live</th><th></th></tr></thead><tbody>
        ${(se.episodes || []).sort((a, b) => a.number - b.number).map((ep) => `<tr data-ep="${ep.id}"><td>${ep.number}</td><td><input name="title" value="${esc(ep.title)}"></td><td><input name="synopsis" value="${esc(ep.synopsis || "")}"></td>
          <td><input name="video_url" type="url" placeholder="https:// or /video/…" value="${esc(ep.video_url || "")}"></td><td><input type="checkbox" name="published" ${ep.published ? "checked" : ""} aria-label="Published"></td>
          <td><button class="action ghost" data-saveep="${ep.id}">Save</button></td></tr>`).join("")}</tbody></table>
        <div style="margin-top:12px"><button class="action ghost" data-addep="${se.id}" data-next="${Math.max(0, ...(se.episodes || []).map((x) => x.number)) + 1}">Add episode</button></div>`).join("")}
      <div><button class="action ghost" data-addseason="${s.id}" data-next="${Math.max(0, ...seasons.map((x) => x.number)) + 1}">Add season</button></div></div>`;
  }
  const seriesRow = (f) => {
    const cover = f.cover_url.value.trim();
    return { title: f.title.value.trim(), genre: f.genre.value.trim() || null, logline: f.logline.value.trim() || null, description: f.description.value.trim() || null,
      stage: f.stage.value, related_book_id: f.related_book_id.value || null, published: f.published.checked,
      cover_url: cover && (cover.startsWith("/") || safeUrl(cover)) ? cover : null };
  };
  panel("watch").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target; let res;
    if (f.dataset.series) res = await sb.from("series").update(seriesRow(f)).eq("id", f.dataset.series);
    if (f.dataset.newseries !== undefined) res = await sb.from("series").insert({ ...seriesRow(f), slug: slugify(f.title.value) || `series-${Date.now()}` });
    $("#wstatus").textContent = res && res.error ? res.error.message : "Saved."; if (res && !res.error) loadWatch();
  });
  panel("watch").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.closest("form")) return;
    let res;
    if (b.dataset.saveep) {
      e.preventDefault(); const tr = b.closest("tr"); const v = tr.querySelector("[name=video_url]").value.trim();
      if (v && !NM.embedFor(v)) { $("#wstatus").textContent = "Video must be a YouTube or Vimeo link, or a site file like /video/name.mp4."; return; }
      res = await sb.from("episodes").update({ title: tr.querySelector("[name=title]").value.trim() || "Episode", synopsis: tr.querySelector("[name=synopsis]").value.trim() || null,
        video_url: v || null, published: tr.querySelector("[name=published]").checked }).eq("id", b.dataset.saveep);
      $("#wstatus").textContent = res.error ? res.error.message : "Episode saved."; return;
    }
    if (b.dataset.addep) res = await sb.from("episodes").insert({ season_id: b.dataset.addep, number: +b.dataset.next, title: `Episode ${b.dataset.next}`, published: false });
    if (b.dataset.addseason) res = await sb.from("seasons").insert({ series_id: b.dataset.addseason, number: +b.dataset.next, title: `Season ${b.dataset.next}` });
    if (res) { $("#wstatus").textContent = res.error ? res.error.message : "Added."; loadWatch(); }
  });

  // ============ Membership interest ============
  async function loadMembers() {
    const p = panel("members"); p.innerHTML = `<p class="muted">Loading…</p>`;
    const { data } = await sb.from("membership_interest").select("*").order("created_at", { ascending: false });
    const rows = data || [];
    p.innerHTML = `<div class="sectionhead"><h2>Membership interest.</h2><span class="micro">${rows.length} people</span></div>
      ${rows.length ? `<div style="margin-bottom:20px"><button class="action ghost" id="csv">Download CSV</button></div>` : ""}
      <table><thead><tr><th>Email</th><th>Interests</th><th>Selection</th><th>Format</th><th>Joined</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.email)}</td><td>${esc((r.genres || []).join(", "))}</td><td>${esc(r.selection_pref || "")}</td><td>${esc(r.format || "")}</td><td>${new Date(r.created_at).toLocaleDateString()}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No sign-ups yet.</td></tr>`}</tbody></table>`;
    const btn = $("#csv");
    if (btn) btn.addEventListener("click", () => {
      const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = ["email,interests,selection,format,joined", ...rows.map((r) => [r.email, (r.genres || []).join("; "), r.selection_pref, r.format, r.created_at].map(q).join(","))].join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "membership-interest.csv"; a.click();
    });
  }

  // ============ Analytics ============
  async function loadStats(days = 30) {
    const p = panel("stats"); p.innerHTML = `<p class="muted">Loading…</p>`;
    const [s, t] = await Promise.all([sb.rpc("admin_stats", { days }), sb.rpc("admin_top_pages", { days })]);
    if (s.error) { p.innerHTML = `<p class="error">${esc(s.error.message)}</p>`; return; }
    const m = Object.fromEntries((s.data || []).map((r) => [r.metric, Number(r.total)]));
    const tile = (label, v) => `<div class="stat"><span class="micro">${label}</span><strong>${(v || 0).toLocaleString()}</strong></div>`;
    p.innerHTML = `<div class="sectionhead"><h2>Audience.</h2><div class="tabs" style="margin:0"><button data-days="7" aria-selected="${days === 7}">7 days</button><button data-days="30" aria-selected="${days === 30}">30 days</button><button data-days="90" aria-selected="${days === 90}">90 days</button></div></div>
      <div class="stats">${tile("Visits", m.unique_sessions)}${tile("Page views", m.page_view)}${tile("Episode plays", m.episode_play)}${tile("Trailer plays", m.trailer_play)}
      ${tile("Purchase clicks", m.purchase_click)}${tile("Sign-ups", m.signup)}${tile("Membership interest", m.membership_interest)}${tile("Accounts (all time)", m.accounts)}</div>
      <p class="hint" style="margin-top:14px">Counts exclude known bots and admin pages. Waiting for review: ${m.authors_pending || 0} authors, ${m.books_pending || 0} books, ${m.trailers_pending || 0} trailers.</p>
      <h2 style="margin-top:50px">Top pages.</h2><table><thead><tr><th>Page</th><th>Views</th></tr></thead><tbody>
      ${(t.data || []).map((r) => `<tr><td>${esc(r.path)}</td><td>${Number(r.views).toLocaleString()}</td></tr>`).join("") || `<tr><td colspan="2" class="muted">No visits yet.</td></tr>`}</tbody></table>`;
    p.querySelectorAll("[data-days]").forEach((b) => b.addEventListener("click", () => loadStats(+b.dataset.days)));
  }

  loadQueue();
})();
