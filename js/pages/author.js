(async () => {
  const { sb, $, esc, param, safeUrl, coverSrc, bookCard } = NM;
  const slug = param("slug");
  const { data: a } = slug ? await sb.from("authors").select("*").eq("slug", slug).eq("status", "approved").maybeSingle() : { data: null };
  if (!a) { $("#author").innerHTML = `<div class="copy"><h2>Author not found.</h2><a class="action" href="/read">All books ↗</a></div>`; return; }
  document.title = `${a.pen_name} | Nia Miah Studios`;
  let photo = null;
  if (a.photo_path) { const { data } = await sb.storage.from("covers").createSignedUrl(a.photo_path, 3600); photo = data && data.signedUrl; }
  $("#author").innerHTML = `<div class="copy"><span class="micro">Author</span><h1 style="font-size:clamp(54px,9vw,120px)">${esc(a.pen_name)}<span class="dot">.</span></h1>
   ${a.website && safeUrl(a.website) ? `<a class="textlink" href="${esc(safeUrl(a.website))}" target="_blank" rel="noopener noreferrer">Author website ↗</a>` : ""}</div>
   <div class="copy">${photo ? `<img src="${esc(photo)}" alt="${esc(a.pen_name)}" style="width:100%;max-height:420px;object-fit:cover">` : ""}${a.bio ? `<p>${esc(a.bio).replace(/\n/g, "<br>")}</p>` : `<p class="muted">Author biography coming soon.</p>`}</div>`;
  const { data: books } = await sb.from("books").select("id,slug,title,cover_url,cover_path,authors(pen_name,slug)").eq("author_id", a.id).eq("status", "approved").order("sort");
  $("#authorbooks").innerHTML = books && books.length ? (await Promise.all(books.map(async (b) => bookCard(b, await coverSrc(b))))).join("") : `<p class="muted">No books listed yet.</p>`;
})();
