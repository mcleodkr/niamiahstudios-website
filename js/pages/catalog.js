(async () => {
  const { sb, $, bookCard, coverSrc } = NM;
  const grid = $("#bookgrid"); if (!grid) return;
  let q = sb.from("books").select("id,slug,title,cover_url,cover_path,featured,sort,created_at,authors(pen_name,slug)").eq("status", "approved");
  if (grid.dataset.mode === "featured") q = q.eq("featured", true);
  const { data, error } = await q.order("sort").order("created_at", { ascending: false });
  if (error || !data || !data.length) return; // keep static markup as fallback
  const cards = await Promise.all(data.map(async (b) => bookCard(b, await coverSrc(b))));
  grid.innerHTML = cards.join("");
})();
