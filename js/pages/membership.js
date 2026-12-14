(() => {
  const { sb, $, track } = NM;
  const r = $("#pagesrange");
  if (r) r.addEventListener("input", () => { $("#balance").textContent = 30 - r.value; $("#payout").textContent = (r.value * 0.1).toFixed(2); });
  const f = $("#interest"); if (!f) return;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const st = $("#prefstatus"); const fd = new FormData(f);
    if (fd.get("website")) return; // honeypot
    const email = String(fd.get("email") || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { st.textContent = "Please enter a valid email."; return; }
    const btn = f.querySelector("button"); btn.disabled = true; st.textContent = "Saving…";
    const row = { email, genres: fd.getAll("genres"), selection_pref: fd.get("selection_pref"), format: fd.get("format"), user_id: NM.user ? NM.user.id : null };
    const { error } = await sb.from("membership_interest").insert(row);
    btn.disabled = false;
    if (error && error.code !== "23505") { st.textContent = "Something went wrong. Please try again."; return; }
    st.textContent = error ? "You're already on the list. Thank you." : "You're on the list. We'll email you when membership opens.";
    if (!error) { track("membership_interest"); f.reset(); }
  });
})();
