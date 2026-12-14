(() => {
  const { sb, $, esc, param, track } = NM;
  const f = $("#authform"), st = $("#authstatus");
  const nxt = (() => { const n = param("next") || "/account"; return /^\/(?!\/)[\w\-\/?=&.]*$/.test(n) ? n : "/account"; })();
  let mode = param("mode") || "signin";
  const MODES = {
    signin: { label: "Account", title: "SIGN IN", copy: "Welcome back.", btn: "Sign in ↗" },
    signup: { label: "Join free", title: "JOIN", copy: "Create your free account. Readers and authors start here.", btn: "Create account ↗" },
    reset: { label: "Password", title: "RESET", copy: "We'll email you a link to set a new password.", btn: "Send reset link ↗" },
    update: { label: "Password", title: "NEW PASSWORD", copy: "Choose a new password for your account.", btn: "Save password ↗" }
  };
  function render() {
    const m = MODES[mode];
    $("#modelabel").textContent = m.label;
    $("#modetitle").innerHTML = `${esc(m.title)}<span class="dot">.</span>`;
    $("#modecopy").textContent = m.copy; $("#authsubmit").textContent = m.btn;
    $("#namefield").classList.toggle("hidden", mode !== "signup");
    $("#agreefield").classList.toggle("hidden", mode !== "signup");
    $("#pwfield").classList.toggle("hidden", mode === "reset");
    f.email.closest("label").classList.toggle("hidden", mode === "update");
    f.password.autocomplete = mode === "signin" ? "current-password" : "new-password";
    const sw = { signin: `New here? <a class="quiet" href="#" data-m="signup">Create an account</a> · <a class="quiet" href="#" data-m="reset">Forgot password?</a>`,
      signup: `Have an account? <a class="quiet" href="#" data-m="signin">Sign in</a>`, reset: `<a class="quiet" href="#" data-m="signin">Back to sign in</a>`, update: "" };
    $("#switchers").innerHTML = sw[mode]; st.textContent = "";
  }
  $("#switchers").addEventListener("click", (e) => { const a = e.target.closest("[data-m]"); if (a) { e.preventDefault(); mode = a.dataset.m; render(); } });
  sb.auth.onAuthStateChange((evt) => { if (evt === "PASSWORD_RECOVERY") { mode = "update"; render(); } });
  f.addEventListener("submit", async (e) => {
    e.preventDefault(); if (f.website.value) return;
    const email = f.email.value.trim(), pw = f.password.value, btn = $("#authsubmit");
    if (mode !== "update" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { st.textContent = "Please enter a valid email."; return; }
    if ((mode === "signup" || mode === "update") && pw.length < 8) { st.textContent = "Passwords need at least 8 characters."; return; }
    if (mode === "signup" && !f.agree.checked) { st.textContent = "Please confirm you are 13 or older and agree to the Terms."; return; }
    btn.disabled = true; st.textContent = "One moment…";
    let error;
    if (mode === "signin") {
      ({ error } = await sb.auth.signInWithPassword({ email, password: pw }));
      if (!error) { location.href = nxt; return; }
    } else if (mode === "signup") {
      const res = await sb.auth.signUp({ email, password: pw, options: { data: { display_name: f.display_name.value.trim().slice(0, 80) }, emailRedirectTo: location.origin + nxt } });
      error = res.error;
      if (!error) { track("signup"); st.textContent = res.data.session ? "Account created." : "Check your email to confirm your account, then sign in."; if (res.data.session) location.href = nxt; }
    } else if (mode === "reset") {
      ({ error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/signin?mode=update" }));
      if (!error) st.textContent = "If that email has an account, a reset link is on its way.";
    } else if (mode === "update") {
      ({ error } = await sb.auth.updateUser({ password: pw }));
      if (!error) { st.textContent = "Password saved."; setTimeout(() => (location.href = "/account"), 800); }
    }
    btn.disabled = false;
    if (error) st.textContent = /invalid login/i.test(error.message) ? "That email and password don't match." : /not confirmed/i.test(error.message) ? "Please confirm your email first. Check your inbox." : error.message;
  });
  if (mode === "update" && !location.search.includes("code=")) mode = "signin";
  render();
})();
