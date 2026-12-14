(async () => {
  const { sb, $, esc, param, coverSrc, safeUrl, openPlayer } = NM;
  const box = $("#book"); const slug = param("slug");
  const notFound = () => { box.innerHTML = `<div class="copy"><h2>Book not found.</h2><p class="muted">It may be under review or no longer listed.</p><a class="action" href="/read">All books ↗</a></div>`; box.removeAttribute("aria-busy"); };
  if (!slug) return notFound();
  const { data: b } = await sb.from("books").select("*,authors(pen_name,slug),book_links(id,retailer,url,sort)").eq("slug", slug).maybeSingle();
  if (!b) return notFound();
  document.title = `${b.title} | Nia Miah Studios`;
  const [cover, seriesRes, trailersRes] = await Promise.all([
    coverSrc(b),
    sb.from("series").select("slug,title").eq("related_book_id", b.id).limit(1),
    sb.from("trailers").select("id,title,video_url").eq("book_id", b.id).eq("status", "approved").limit(1)
  ]);
  const links = (b.book_links || []).sort((x, y) => x.sort - y.sort).filter((l) => safeUrl(l.url));
  const series = seriesRes.data && seriesRes.data[0];
  const trailer = trailersRes.data && trailersRes.data[0];
  const meta = [b.genre, b.publication_year, b.isbn ? `ISBN ${b.isbn}` : null].filter(Boolean).map(esc).join(" · ");
  box.innerHTML = `${cover ? `<img src="${esc(cover)}" alt="${esc(b.title)} cover">` : `<div class="art" style="min-height:420px"><span class="micro">Cover pending</span></div>`}
  <div class="copy"><span class="micro">${series ? "Original book · Now in production" : "Book"}</span><h2>${esc(b.title)}</h2>
  ${b.subtitle ? `<p class="muted">${esc(b.subtitle)}</p>` : ""}
  <p>By ${b.authors ? `<a class="quiet" href="/author?slug=${encodeURIComponent(b.authors.slug)}">${esc(b.authors.pen_name)}</a>` : ""}</p>
  ${b.synopsis ? `<p>${esc(b.synopsis).replace(/\n/g, "<br>")}</p>` : `<p class="muted">Description coming soon.</p>`}
  ${meta ? `<span class="micro">${meta}</span>` : ""}
  <div style="display:flex;gap:12px;flex-wrap:wrap">${links.length ? links.map((l) => `<a class="action" data-buy="${b.id}" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">Buy on ${esc(l.retailer)} ↗</a>`).join("") : `<span class="preview">Purchase link not yet supplied.</span>`}</div>
  ${series ? `<a class="textlink" href="/series?slug=${encodeURIComponent(series.slug)}">Explore the series ↗</a>` : ""}
  ${trailer ? `<div><button class="action ghost" id="playtrailer">Watch the trailer ▶</button></div>` : `<p class="muted">Book trailer: not yet supplied.</p>`}</div>`;
  box.removeAttribute("aria-busy");
  if (trailer) $("#playtrailer").addEventListener("click", () => openPlayer({ url: trailer.video_url, title: trailer.title || `${b.title} trailer`, refId: trailer.id, kind: "trailer_play" }));
})();
