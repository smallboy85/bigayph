// BigayPH — vanilla JS, no frameworks, no network beyond our own API.
"use strict";

const $ = (sel) => document.querySelector(sel);
const state = { categories: [], conditions: [], q: "", category: "" };
// Mirror mode: the live API lives on the main site; GET requests are CORS-allowed.
const API_BASE = location.hostname.endsWith("github.io") ? "https://bigay.rmqueonlinebusiness.com" : "";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

function peso(n) {
  return "₱" + Number(n).toLocaleString("en-PH", { maximumFractionDigits: 2 });
}

async function api(path, opts) {
  const res = await fetch(API_BASE + path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);
  return data;
}

async function loadMeta() {
  const meta = await api("/api/meta");
  state.categories = meta.categories;
  state.conditions = meta.conditions;
  const catSel = $("#category"), postCat = $("#post-category");
  for (const c of meta.categories) {
    catSel.insertAdjacentHTML("beforeend", `<option value="${esc(c.key)}">${esc(c.label)}</option>`);
    postCat.insertAdjacentHTML("beforeend", `<option value="${esc(c.key)}">${esc(c.label)}</option>`);
  }
  for (const c of meta.conditions) {
    $("#post-condition").insertAdjacentHTML("beforeend", `<option>${esc(c)}</option>`);
  }
}

async function loadImpact() {
  const imp = await api("/api/impact");
  $("#imp-posted").textContent = imp.posted;
  $("#imp-rehomed").textContent = imp.rehomed;
  $("#imp-kg").textContent = imp.kg_diverted.toLocaleString("en-PH");
  $("#imp-co2").textContent = imp.co2_kg_est.toLocaleString("en-PH");
}

function cardHtml(item) {
  const photo = item.photo
    ? `<div class="ph"><img src="/photo/${esc(item.photo)}" alt="" loading="lazy"></div>`
    : `<div class="ph">${esc((state.categories.find(c => c.key === item.category) || { label: "📦" }).label)}</div>`;
  const price = item.price_mode === "free"
    ? `<span class="badge free">FREE</span>`
    : `<span class="badge price">${item.price != null ? peso(item.price) : "Discounted"}</span>`;
  const loc = item.location ? `<span class="badge loc">📍 ${esc(item.location)}</span>` : "";
  const done = item.status === "rehomed" ? `<span class="badge done">♻️ Rehomed</span>` : "";
  const claimBtn = item.status === "available"
    ? `<button class="claim" data-claim="${esc(item.id)}">I want this 🙋</button>`
    : `<button class="claim" disabled style="background:#9e9e9e">Rehomed</button>`;
  return `<article class="card ${item.status === "rehomed" ? "rehomed" : ""}">
    ${photo}
    <div class="body">
      <h3>${esc(item.title)}</h3>
      <p class="desc">${esc(item.description)}</p>
      <div class="badges">${price}${done}<span class="badge">${esc(item.condition)}</span>${loc}</div>
      <div class="actions">${claimBtn}</div>
    </div>
  </article>`;
}

async function loadFeed() {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.category) params.set("category", state.category);
  const data = await api("/api/items?" + params.toString());
  const feed = $("#feed");
  feed.innerHTML = data.items.map(cardHtml).join("");
  $("#empty").hidden = data.items.length > 0;
}

async function claim(id) {
  try {
    const data = await api(`/api/items/${id}/claim`, { method: "POST" });
    const contact = data.contact_type === "phone"
      ? `<a href="tel:${esc(data.contact_value)}">${esc(data.contact_value)}</a>`
      : data.contact_type === "email"
        ? `<a href="mailto:${esc(data.contact_value)}">${esc(data.contact_value)}</a>`
        : `<a href="${esc(data.contact_value)}" target="_blank" rel="noopener">${esc(data.contact_value)}</a>`;
    $("#claim-body").innerHTML = `
      <div style="padding:20px">
        <h2>Great! Contact the giver 🎉</h2>
        <p><b>${esc(data.title)}</b> — ${data.claims} interested so far.</p>
        <div class="claim-contact">📩 ${contact}</div>
        <ul class="safety-list">${data.safety.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>`;
    $("#claim-dialog").showModal();
    loadFeed();
  } catch (err) {
    alert(err.message);
    loadFeed();
  }
}

function openPost() { $("#post-dialog").showModal(); }

async function submitPost(ev) {
  ev.preventDefault();
  const form = ev.target;
  const fd = new FormData(form);
  if (fd.get("price_mode") === "free") fd.delete("price");
  const out = $("#post-result");
  out.className = "hint";
  out.textContent = "Posting…";
  $("#post-submit").disabled = true;
  try {
    const data = await api("/api/items", { method: "POST", body: fd });
    out.className = "hint ok";
    out.innerHTML = `Posted! 🎁 Your edit code is <b>${esc(data.edit_code)}</b> — save it to mark the item rehomed or delete it.`;
    form.reset();
    $("#post-price").disabled = true;
    loadFeed();
    loadImpact();
  } catch (err) {
    out.className = "hint err";
    out.textContent = err.message;
  } finally {
    $("#post-submit").disabled = false;
  }
}

function wire() {
  $("#open-post").addEventListener("click", openPost);
  $("#post-cancel").addEventListener("click", () => $("#post-dialog").close());
  $("#post-form").addEventListener("submit", submitPost);
  $("#claim-close").addEventListener("click", () => $("#claim-dialog").close());
  $("#post-mode").addEventListener("change", (e) => {
    $("#post-price").disabled = e.target.value !== "discount";
  });
  $("#post-ctype").addEventListener("change", (e) => {
    $("#post-contact-value").placeholder =
      e.target.value === "messenger" ? "m.me/…" : e.target.value === "phone" ? "0917…" : "you@email.com";
  });
  let deb;
  $("#q").addEventListener("input", (e) => {
    clearTimeout(deb);
    deb = setTimeout(() => { state.q = e.target.value.trim(); loadFeed(); }, 300);
  });
  $("#category").addEventListener("change", (e) => { state.category = e.target.value; loadFeed(); });
  $("#feed").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-claim]");
    if (btn) claim(btn.dataset.claim);
  });
}

loadMeta().then(loadImpact).then(loadFeed).then(wire).catch((err) => {
  $("#feed").innerHTML = `<p class="empty">🌍 The live demo is offline right now — ang aming server ay nagpapahinga. This page never sleeps (hosted free on GitHub), but live items + Inday AI chat need the main site: <a href="https://bigay.rmqueonlinebusiness.com/">bigay.rmqueonlinebusiness.com</a></p>`;
  console.error(err);
});
