(async () => {
  const { sb, $, esc, slugify, safeUrl, coverSrc } = NM;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace("/signin?next=/account"); return; }
  const me = await NM.getProfile();
  const isAdmin = me.role === "admin";
  const RIGHTS = "I own or am authorized to share this work, its cover and any trailer, and I keep all rights to my work. I agree to the Author Submission Terms.";

  $("#hello").innerHTML = `${esc((me.display_name || "Welcome").toUpperCase())}<span class="dot">.</span>`;
  $("#whoami").textContent = `${me.email} · ${me.role}`;
  if (isAdmin) $("#adminlink").classList.remove("hidden");
  $("#signout").addEventListener("click", async () => { await sb.auth.signOut(); location.href = "/"; });

  const pf = $("#profileform"); pf.display_name.value = me.display_name || "";
  pf.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.from("profiles").update({ display_name: pf.display_name.value.trim().slice(0, 80) }).eq("id", me.id);
    $("#profilestatus").textContent = error ? error.message : "Saved.";
  });

  const chip = (s) => `<span class="chip ${esc(s)}">${esc({ approved: "Live", pending: "In review", rejected: "Not approved", draft: "Draft" }[s] || s)}</span>`;
  const validImage = (file) => file && ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 5 * 1024 * 1024;
  const ext = (file) => ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type]);
  async function upload(file, prefix) {
    const path = `${me.id}/${prefix}-${Date.now()}.${ext(file)}`;
    const { error } = await sb.storage.from("covers").upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return path;
  }

  // ================= Author profile =================
  let author = null;
  async function loadAuthor() {
    const { data } = await sb.from("authors").select("*").eq("user_id", me.id).maybeSingle();
    author = data; renderAuthor();
  }
  function renderAuthor() {
    const box = $("#authorbox");
    if (!author) {
      box.innerHTML = `<div class="split"><div class="copy"><span class="micro">For authors</span><h2>List your books.<br><span class="italic accent">Free.</span></h2>
        <p>Create an author profile to list books, covers, purchase links and trailers. Every listing is reviewed before it goes live. You keep all rights. No adaptation purchase required.</p></div>
        <form id="authorform">${authorFields({})}
        <label class="check"><input type="checkbox" name="adult" required><span>I am 18 or older and agree to the <a class="quiet" href="/author-terms" target="_blank">Author Submission Terms</a>.</span></label>
        <div><button class="action">Create author profile ↗</button></div><p class="status" id="authorstatus" role="status"></p></form></div>`;
    } else {
      box.innerHTML = `<div class="split"><div class="copy"><span class="micro">Author profile</span><h2>${esc(author.pen_name)}.</h2>
        <div>${chip(author.status)}</div>
        ${author.status === "approved" ? `<a class="textlink" href="/author?slug=${encodeURIComponent(author.slug)}">View public profile ↗</a>` : `<p class="hint">Your profile and books appear publicly once approved.</p>`}
        ${author.status === "rejected" && author.review_note ? `<p class="error">Reviewer note: ${esc(author.review_note)}</p>` : ""}
        ${!isAdmin && author.status === "approved" ? `<p class="hint">Saving changes sends your profile back for a quick review.</p>` : ""}</div>
        <form id="authorform">${authorFields(author)}<div><button class="action">Save profile</button></div><p class="status" id="authorstatus" role="status"></p></form></div>`;
    }
    $("#authorform").addEventListener("submit", saveAuthor);
    $("#booksbox").classList.toggle("hidden", !author);
    if (author) loadBooks();
  }
  function authorFields(a) {
    return `<label>Pen name<input name="pen_name" required maxlength="80" value="${esc(a.pen_name || "")}"></label>
      <label>Biography<textarea name="bio" maxlength="3000">${esc(a.bio || "")}</textarea></label>
      <label>Website (https://)<input name="website" type="url" placeholder="https://" value="${esc(a.website || "")}"></label>
      <label>Author photo (optional, JPG/PNG/WebP, 5 MB max)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>`;
  }
  async function saveAuthor(e) {
    e.preventDefault();
    const f = e.target, st = $("#authorstatus"), btn = f.querySelector("button");
    const website = f.website.value.trim();
    if (website && !safeUrl(website)) { st.textContent = "Website must start with https://"; return; }
    const photo = f.photo.files[0];
    if (photo && !validImage(photo)) { st.textContent = "Photo must be JPG, PNG or WebP under 5 MB."; return; }
    btn.disabled = true; st.textContent = "Saving…";
    try {
      const row = { pen_name: f.pen_name.value.trim(), bio: f.bio.value.trim() || null, website: website || null };
      if (photo) row.photo_path = await upload(photo, "author");
      let res;
      if (!author) {
        let base = slugify(row.pen_name) || "author";
        for (let i = 0; i < 4; i++) {
          const slug = i ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;
          res = await sb.from("authors").insert({ ...row, slug, user_id: me.id }).select().single();
          if (!res.error || res.error.code !== "23505") break;
        }
      } else {
        res = await sb.from("authors").update(row).eq("id", author.id).select().single();
      }
      if (res.error) throw res.error;
      author = res.data; st.textContent = isAdmin ? "Saved." : "Saved and sent for review.";
      renderAuthor();
    } catch (err) { st.textContent = err.message || "Could not save."; btn.disabled = false; }
  }

  // ================= Books =================
  let books = [];
  async function loadBooks() {
    const { data } = await sb.from("books").select("*,book_links(id,retailer,url,sort),trailers(id,video_url,status)").eq("author_id", author.id).order("created_at", { ascending: false });
    books = data || [];
    const rows = await Promise.all(books.map(async (b) => {
      const cover = await coverSrc(b);
      return `<div class="row"><div>${cover ? `<img src="${esc(cover)}" alt="">` : `<div style="width:72px;height:108px;background:#222"></div>`}</div>
        <div class="meta"><strong>${esc(b.title)}</strong><div>${chip(b.status)}</div>
        ${b.status === "rejected" && b.review_note ? `<span class="error">Reviewer note: ${esc(b.review_note)}</span>` : ""}
        ${b.status === "approved" ? `<a class="quiet" href="/book?slug=${encodeURIComponent(b.slug)}">View live page ↗</a>` : ""}</div>
        <div class="actions"><button class="action ghost" data-edit="${b.id}">Edit</button>${["draft", "rejected"].includes(b.status) ? `<button class="action ghost" data-del="${b.id}">Delete</button>` : ""}</div></div>`;
    }));
    $("#booksbox").innerHTML = `<div class="sectionhead"><h2>Your books.</h2><button class="action" id="newbook">Add a book ↗</button></div>
      <div class="rows">${rows.join("") || `<p class="muted">No books yet. Add your first one.</p>`}</div><div id="editor"></div>`;
    $("#newbook").addEventListener("click", () => openEditor(null));
  }
  $("#booksbox").addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
    if (ed) openEditor(books.find((b) => b.id === ed.dataset.edit));
    if (del && confirmDelete()) { await sb.from("books").delete().eq("id", del.dataset.del); loadBooks(); }
  });
  let delArmed = 0;
  function confirmDelete() { const now = Date.now(); if (now - delArmed < 4000) return true; delArmed = now; flash("Press Delete again to confirm."); return false; }
  function flash(msg) { const p = document.createElement("p"); p.className = "status"; p.textContent = msg; $("#booksbox .sectionhead").after(p); setTimeout(() => p.remove(), 4000); }

  function openEditor(b) {
    b = b || {};
    const links = (b.book_links || []).sort((x, y) => x.sort - y.sort);
    const trailer = (b.trailers || [])[0];
    const linkRow = (i) => `<div class="grid2"><label>Retailer<input name="retailer${i}" maxlength="60" placeholder="Amazon" value="${esc(links[i] ? links[i].retailer : "")}"></label><label>Purchase link (https://)<input name="url${i}" type="url" placeholder="https://" value="${esc(links[i] ? links[i].url : "")}"></label></div>`;
    $("#editor").innerHTML = `<div class="panel" style="margin-top:40px"><h2>${b.id ? "Edit book." : "Add a book."}</h2>
      ${b.status === "approved" && !isAdmin ? `<p class="hint">This book is live. Saving changes sends it back for review and hides it until approved.</p>` : ""}
      <form id="bookform" novalidate>
      <label>Title<input name="title" required maxlength="200" value="${esc(b.title || "")}"></label>
      <label>Subtitle<input name="subtitle" maxlength="200" value="${esc(b.subtitle || "")}"></label>
      <div class="grid2"><label>Genre<input name="genre" maxlength="60" value="${esc(b.genre || "")}"></label><label>Publication year<input name="publication_year" type="number" min="1900" max="2100" value="${esc(b.publication_year || "")}"></label></div>
      <label>ISBN<input name="isbn" maxlength="20" value="${esc(b.isbn || "")}"></label>
      <label>Description<textarea name="synopsis" maxlength="4000">${esc(b.synopsis || "")}</textarea></label>
      <label>Cover image (JPG/PNG/WebP, 5 MB max)${b.cover_path || b.cover_url ? " · leave empty to keep the current cover" : ""}<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <fieldset><legend>Where to buy</legend>${linkRow(0)}${linkRow(1)}${linkRow(2)}</fieldset>
      <fieldset><legend>Book trailer (optional)</legend><label>Video link (YouTube or Vimeo, https://)<input name="trailer" type="url" placeholder="https://" value="${esc(trailer ? trailer.video_url : "")}"></label>
        ${trailer ? `<span>${chip(trailer.status)}</span>` : ""}</fieldset>
      <label class="check"><input type="checkbox" name="rights"><span>${esc(RIGHTS)}</span></label>
      <div style="display:flex;gap:12px;flex-wrap:wrap"><button class="action" value="submit">${isAdmin ? "Save and publish ↗" : "Submit for review ↗"}</button><button class="action ghost" value="draft">Save draft</button><button class="action ghost" type="button" id="cancel">Cancel</button></div>
      <p class="status" id="bookstatus" role="status" aria-live="polite"></p></form></div>`;
    $("#editor").scrollIntoView({ behavior: "smooth" });
    $("#cancel").addEventListener("click", () => ($("#editor").innerHTML = ""));
    $("#bookform").addEventListener("submit", (e) => saveBook(e, b));
  }

  async function saveBook(e, b) {
    e.preventDefault();
    const f = e.target, st = $("#bookstatus"), action = (e.submitter && e.submitter.value) || "draft";
    const title = f.title.value.trim();
    if (!title) { st.textContent = "Title is required."; return; }
    const cover = f.cover.files[0];
    if (cover && !validImage(cover)) { st.textContent = "Cover must be JPG, PNG or WebP under 5 MB."; return; }
    const links = [0, 1, 2].map((i) => ({ retailer: f[`retailer${i}`].value.trim(), url: f[`url${i}`].value.trim(), sort: i })).filter((l) => l.retailer || l.url);
    if (links.some((l) => !l.retailer || !safeUrl(l.url))) { st.textContent = "Each purchase link needs a retailer name and an https:// link."; return; }
    const trailerUrl = f.trailer.value.trim();
    if (trailerUrl && !NM.embedFor(trailerUrl)) { st.textContent = "Trailer must be a YouTube or Vimeo link."; return; }
    const submitting = action === "submit";
    if ((submitting || trailerUrl) && !f.rights.checked) { st.textContent = "Please confirm the rights statement to submit."; return; }
    if (submitting && !cover && !b.cover_path && !b.cover_url) { st.textContent = "Please add a cover before submitting."; return; }
    f.querySelectorAll("button").forEach((x) => (x.disabled = true)); st.textContent = "Saving…";
    try {
      const yr = parseInt(f.publication_year.value, 10);
      const row = { title, subtitle: f.subtitle.value.trim() || null, genre: f.genre.value.trim() || null,
        publication_year: Number.isFinite(yr) ? yr : null, isbn: f.isbn.value.trim() || null, synopsis: f.synopsis.value.trim() || null,
        status: submitting ? (isAdmin ? "approved" : "pending") : "draft" };
      if (f.rights.checked) { row.rights_attested_at = new Date().toISOString(); row.rights_statement = RIGHTS; }
      if (cover) row.cover_path = await upload(cover, "cover");
      let res;
      if (b.id) res = await sb.from("books").update(row).eq("id", b.id).select().single();
      else {
        const slug = `${slugify(title) || "book"}-${Math.random().toString(36).slice(2, 6)}`;
        res = await sb.from("books").insert({ ...row, slug, author_id: author.id }).select().single();
      }
      if (res.error) throw res.error;
      const book = res.data;
      // purchase links: replace set
      const old = (b.book_links || []).map((l) => l.id);
      const same = JSON.stringify((b.book_links || []).sort((x, y) => x.sort - y.sort).map((l) => [l.retailer, l.url])) === JSON.stringify(links.map((l) => [l.retailer, l.url]));
      if (!same) {
        if (old.length) { const r = await sb.from("book_links").delete().in("id", old); if (r.error) throw r.error; }
        if (links.length) { const r = await sb.from("book_links").insert(links.map((l) => ({ ...l, book_id: book.id }))); if (r.error) throw r.error; }
      }
      // trailer
      const existing = (b.trailers || [])[0];
      if (trailerUrl && (!existing || existing.video_url !== trailerUrl)) {
        const t = { video_url: trailerUrl, title: `${title} trailer`, rights_attested_at: new Date().toISOString(), status: isAdmin ? "approved" : "pending" };
        const r = existing ? await sb.from("trailers").update(t).eq("id", existing.id) : await sb.from("trailers").insert({ ...t, book_id: book.id });
        if (r.error) throw r.error;
      } else if (!trailerUrl && existing) {
        await sb.from("trailers").delete().eq("id", existing.id);
      }
      st.textContent = submitting ? (isAdmin ? "Published." : "Submitted. We'll review it soon.") : "Draft saved.";
      setTimeout(() => { $("#editor").innerHTML = ""; loadBooks(); }, 700);
    } catch (err) {
      st.textContent = err.message || "Could not save."; f.querySelectorAll("button").forEach((x) => (x.disabled = false));
    }
  }

  await loadAuthor();
})();
