(async () => {
  const { sb, $, esc, param, openPlayer } = NM;
  const box = $("#series"); const slug = param("slug");
  const { data: s } = slug ? await sb.from("series").select("*,books:related_book_id(slug,title,status,authors(pen_name))").eq("slug", slug).maybeSingle() : { data: null };
  if (!s) { box.innerHTML = `<div class="copy"><h2>Series not found.</h2><a class="action" href="/watch">Watch ↗</a></div>`; return; }
  document.title = `${s.title} | Nia Miah Studios`;
  const stage = { upcoming: "Coming soon", in_production: "In production", released: "Now streaming" }[s.stage] || "";
  box.innerHTML = `<div class="copy"><span class="micro">Nia Miah Originals</span><h1 style="font-size:clamp(60px,9vw,130px)">${esc(s.title).replace(/ /, "<br>")}<span class="dot">.</span></h1>
    ${s.logline ? `<p>${esc(s.logline)}</p>` : ""}<p class="muted">${[s.genre, stage].filter(Boolean).map(esc).join(" · ")}</p>
    <div><a class="action" href="#episodes">Explore episodes ↓</a></div></div>
    <div class="art poster">${s.cover_url ? `<img alt="${esc(s.title)} artwork" src="${esc(s.cover_url)}">` : ""}</div>`;
  box.removeAttribute("aria-busy");
  const { data: seasons } = await sb.from("seasons").select("id,number,title,episodes(id,number,title,synopsis,video_url,published,release_at)").eq("series_id", s.id).order("number");
  const thumb = (e) => { const m = /^\/video\/([\w.-]+)\.mp4$/.exec(e.video_url || ""); return m ? `/img/episodes/${m[1]}.jpg` : ""; };
  const out = (seasons || []).map((se, i) => {
    const eps = (se.episodes || []).filter((e) => e.published).sort((a, b) => a.number - b.number);
    const live = eps.filter((e) => e.video_url).length;
    return `<section ${i === 0 ? 'id="episodes"' : ""}><div class="sectionhead"><h2>Season ${String(se.number).padStart(2, "0")}.</h2><span class="micro">${eps.length} episodes · ${live ? `${live} streaming free` : "Playback pending"}</span></div>
      <div class="episodes">${eps.map((e) => `<article class="ep${e.video_url ? " live" : ""}">${thumb(e) ? `<img class="epthumb" src="${thumb(e)}" alt="${esc(s.title)} episode ${e.number} still" loading="lazy" width="960" height="540">` : ""}<strong>${String(e.number).padStart(2, "0")}</strong><h3>${esc(e.title)}</h3>
      <p class="muted">${e.video_url ? "Free to watch" : "Playback pending"}</p>${e.synopsis ? `<p class="muted" style="margin-top:8px">${esc(e.synopsis)}</p>` : ""}
      ${e.video_url ? `<button data-ep="${e.id}">Play episode ▶</button>` : `<button data-soon="1">Episode details ↗</button>`}</article>`).join("")}</div></section>`;
  }).join("");
  const yt = s.slug === "courage-forlorn" ? `<p class="muted" style="padding:0 6vw 40px">Also streaming on YouTube: <a class="quiet" href="https://www.youtube.com/@NiaMiahStudios" target="_blank" rel="noopener">@NiaMiahStudios ↗</a></p>` : "";
  $("#seasons").innerHTML = out + yt + `<dialog id="soon"><h3>Coming soon</h3><p>This episode is not streaming yet. Check back soon.</p><form method="dialog"><button class="action">Close</button></form></dialog>`;
  const all = (seasons || []).flatMap((se) => se.episodes || []);
  $("#seasons").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.soon) return $("#soon").showModal();
    const ep = all.find((x) => x.id === b.dataset.ep);
    if (ep) openPlayer({ url: ep.video_url, poster: thumb(ep), title: `${s.title} · Episode ${ep.number}`, refId: ep.id });
  });
  const bk = s.books;
  $("#basedon").innerHTML = bk && bk.status === "approved"
    ? `Based on the original novel <a class="quiet" href="/book?slug=${encodeURIComponent(bk.slug)}">${esc(bk.title)}</a>${bk.authors ? ` by ${esc(bk.authors.pen_name)}` : ""}.` : "";
})();
