// ---------- helpers ----------
async function api(path, method = "GET", body = null) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}
function val(id) { return document.getElementById(id).value.trim(); }
function setMsg(id, text, ok) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = "msg left " + (ok ? "ok" : "err");
}
function rupee(n) { return "\u20B9" + Number(n).toLocaleString("en-IN"); }

let PRODUCTS = []; // cached for order screen
let PROFILE = { shop_name: "My Shop", owner_name: "", logo: "" };
let pendingLogo = null; // logo chosen in modal but not yet saved

// default SVG shop avatars (warm, retail-themed)
const SVG_AVATARS = {
  shop: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#f6e7cf"/><path d="M10 20l2-6h24l2 6" fill="none" stroke="#a4560f" stroke-width="2.4" stroke-linejoin="round"/><rect x="11" y="20" width="26" height="17" rx="2" fill="#c2691b"/><rect x="20" y="26" width="8" height="11" fill="#f6e7cf"/></svg>`,
  bag: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#e7efe0"/><path d="M16 18h16l2 18a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2z" fill="#4f7a3a"/><path d="M19 18a5 5 0 0 1 10 0" fill="none" stroke="#2f5021" stroke-width="2.4"/></svg>`,
  cart: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#f0e3f1"/><path d="M13 15h3l3 15h14l3-11H18" fill="none" stroke="#7a3a6a" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="21" cy="35" r="2.3" fill="#7a3a6a"/><circle cx="32" cy="35" r="2.3" fill="#7a3a6a"/></svg>`,
  scale: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#fbe9d6"/><path d="M24 13v22M16 35h16" stroke="#a4560f" stroke-width="2.4" stroke-linecap="round"/><path d="M14 17h20" stroke="#a4560f" stroke-width="2.4" stroke-linecap="round"/><path d="M14 17l-4 8h8zM34 17l-4 8h8z" fill="#d99a3a"/></svg>`,
  leaf: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#e2efe2"/><path d="M16 32c0-10 8-16 16-16 0 10-6 16-16 16z" fill="#4f7a3a"/><path d="M18 30c4-4 8-6 12-8" stroke="#2f5021" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`,
  cup: `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="10" fill="#efe6da"/><path d="M15 18h16v8a8 8 0 0 1-16 0z" fill="#7a4a24"/><path d="M31 20h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#7a4a24" stroke-width="2.2"/><path d="M19 12v3M24 12v3" stroke="#c2691b" stroke-width="2" stroke-linecap="round"/></svg>`,
};
const EMOJIS = ["🔔","🏪","🛒","🧺","🥫","🍞","🍪","🧂","🥛","☕","🍬","🛍️","📦","⚖️","🥗","🪔"];

function renderAvatar(logo) {
  // logo can be: "" (default bell), "svg:shop", "emoji:🏪", or a data-URL image
  if (!logo) return "🔔";
  if (logo.startsWith("svg:")) return SVG_AVATARS[logo.slice(4)] || "🔔";
  if (logo.startsWith("emoji:")) return logo.slice(6);
  if (logo.startsWith("data:") || logo.startsWith("http"))
    return `<img src="${logo}" alt="logo" />`;
  return "🔔";
}

function paintAvatars() {
  const html = renderAvatar(PROFILE.logo);
  ["avatar", "menu-avatar"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  });
  const pShop = document.getElementById("profile-shop");
  if (pShop) pShop.textContent = PROFILE.shop_name;
  document.getElementById("menu-shop").textContent = PROFILE.shop_name;
  document.getElementById("menu-owner").textContent = PROFILE.owner_name || "Shopkeeper";
}

// ---------- auth ----------
function showTab(which) {
  const login = which === "login";
  document.getElementById("tab-login").classList.toggle("active", login);
  document.getElementById("tab-register").classList.toggle("active", !login);
  document.getElementById("login-form").classList.toggle("hidden", !login);
  document.getElementById("register-form").classList.toggle("hidden", login);
}

async function register() {
  const body = {
    shop_name: val("reg-shop"), owner_name: val("reg-owner"),
    username: val("reg-username"), password: val("reg-password"),
  };
  const { ok, data } = await api("/api/register", "POST", body);
  if (ok) {
    setMsg("reg-msg", "Shop created. You can sign in now.", true);
    document.getElementById("reg-msg").className = "msg ok";
    setTimeout(() => showTab("login"), 900);
  } else {
    document.getElementById("reg-msg").className = "msg err";
    document.getElementById("reg-msg").textContent = data.error || "Something went wrong";
  }
}

async function login() {
  const body = { username: val("login-username"), password: val("login-password") };
  const { ok, data } = await api("/api/login", "POST", body);
  if (ok) {
    PROFILE = { shop_name: data.shop_name, owner_name: "", logo: data.logo || "" };
    enterApp();
  } else {
    document.getElementById("login-msg").className = "msg err";
    document.getElementById("login-msg").textContent = data.error || "Sign in failed";
  }
}

async function logout() {
  await api("/api/logout", "POST");
  document.getElementById("app-screen").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
}

// ---------- shell ----------
function enterApp() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");
  paintAvatars();
  switchView("dashboard");
}

// ---------- profile dropdown ----------
function toggleProfile(e) {
  e.stopPropagation();
  document.getElementById("profile-menu").classList.toggle("hidden");
}
document.addEventListener("click", (e) => {
  const menu = document.getElementById("profile-menu");
  if (menu && !menu.classList.contains("hidden") && !document.getElementById("profile").contains(e.target)) {
    menu.classList.add("hidden");
  }
});

// ---------- settings modal ----------
function openSettings() {
  document.getElementById("profile-menu").classList.add("hidden");
  pendingLogo = PROFILE.logo;
  document.getElementById("settings-name").value = PROFILE.shop_name;
  document.getElementById("settings-owner").value = PROFILE.owner_name || "";
  buildChoices();
  refreshSettingsAvatar();
  document.getElementById("settings-msg").textContent = "";
  document.getElementById("settings-overlay").classList.remove("hidden");
}
function closeSettings() {
  document.getElementById("settings-overlay").classList.add("hidden");
}
function closeSettingsBackdrop(e) {
  if (e.target.id === "settings-overlay") closeSettings();
}

function buildChoices() {
  const svgWrap = document.getElementById("svg-choices");
  svgWrap.innerHTML = Object.keys(SVG_AVATARS).map(k =>
    `<button class="choice ${pendingLogo === 'svg:'+k ? 'sel' : ''}" onclick="pickLogo('svg:${k}')">${SVG_AVATARS[k]}</button>`
  ).join("");
  const emWrap = document.getElementById("emoji-choices");
  emWrap.innerHTML = EMOJIS.map(em =>
    `<button class="choice emoji ${pendingLogo === 'emoji:'+em ? 'sel' : ''}" onclick="pickLogo('emoji:${em}')">${em}</button>`
  ).join("");
}

function pickLogo(val) {
  pendingLogo = val;
  buildChoices();
  refreshSettingsAvatar();
}

function refreshSettingsAvatar() {
  document.getElementById("settings-avatar").innerHTML = renderAvatar(pendingLogo);
}

function handleUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 700000) {
    // downscale large images before storing
    resizeImage(file, 256, (dataUrl) => { pendingLogo = dataUrl; buildChoices(); refreshSettingsAvatar(); });
  } else {
    const reader = new FileReader();
    reader.onload = () => { pendingLogo = reader.result; buildChoices(); refreshSettingsAvatar(); };
    reader.readAsDataURL(file);
  }
}

function resizeImage(file, size, cb) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      cb(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function saveSettings() {
  const body = {
    shop_name: val("settings-name"),
    owner_name: val("settings-owner"),
    logo: pendingLogo || "",
  };
  if (!body.shop_name) { setMsg("settings-msg", "Shop name can't be empty.", false); return; }
  const { ok, data } = await api("/api/profile", "POST", body);
  if (ok) {
    PROFILE = { shop_name: data.shop_name, owner_name: body.owner_name, logo: data.logo };
    paintAvatars();
    closeSettings();
  } else { setMsg("settings-msg", data.error || "Could not save.", false); }
}

function switchView(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.add("hidden"));
  document.getElementById("view-" + view).classList.remove("hidden");
  document.querySelectorAll(".side-link").forEach(b =>
    b.classList.toggle("active", b.dataset.view === view));
  closeSidebar();
  if (view === "dashboard") loadDashboard();
  if (view === "products") loadProducts();
}

// ---------- sidebar (mobile) ----------
function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("sidebar-backdrop").classList.toggle("hidden");
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.add("hidden");
}

// ---------- overview ----------
async function loadDashboard() {
  const { data } = await api("/api/dashboard");
  document.getElementById("s-products").textContent = data.total_products ?? 0;
  document.getElementById("s-value").textContent = rupee(data.total_stock_value ?? 0);
  document.getElementById("s-revenue").textContent = rupee(data.total_revenue ?? 0);

  renderMini("low-stock-list", data.low_stock,
    p => `<div class="row"><span class="name">${esc(p.name)}</span><span class="pill low">${p.quantity} left</span></div>`,
    "Everything is well stocked.");
  renderMini("best-list", data.best_sellers,
    p => `<div class="row"><span class="name">${esc(p.name)}</span><span class="pill count">${p.total_sold} sold</span></div>`,
    "No sales recorded yet.");
  renderMini("slow-list", data.slow_movers,
    p => `<div class="row"><span class="name">${esc(p.name)}</span><span class="row-sub">not sold yet</span></div>`,
    "Everything is moving.");
}

function renderMini(id, list, fn, emptyText) {
  const el = document.getElementById(id);
  el.innerHTML = (!list || !list.length)
    ? `<div class="empty">${emptyText}</div>`
    : list.map(fn).join("");
}

// ---------- stock ----------
async function loadProducts() {
  const { data } = await api("/api/products");
  PRODUCTS = data;
  const body = document.getElementById("products-body");
  if (!data.length) {
    body.innerHTML = `<tr><td colspan="6" class="empty-cell">No items yet. Add your first one above.</td></tr>`;
    return;
  }
  body.innerHTML = data.map(p => {
    const low = p.quantity <= p.low_stock_threshold;
    const unit = esc(p.unit || 'pcs');
    return `<tr>
      <td class="item-name">${esc(p.name)}</td>
      <td>${p.quantity} ${unit}</td>
      <td>${rupee(p.price)}/${unit}</td>
      <td>${p.total_sold} ${unit}</td>
      <td class="${low ? 'status-low' : 'status-ok'}">${low ? 'Running low' : 'In stock'}</td>
      <td class="row-actions">
        <button class="edit-btn" onclick="openEdit(${p.id})">Edit</button>
        <button class="del-btn" onclick="deleteProduct(${p.id})">Remove</button>
      </td>
    </tr>`;
  }).join("");
}

// ---------- edit stock ----------
function openEdit(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  document.getElementById("edit-id").value = p.id;
  document.getElementById("edit-name").value = p.name;
  document.getElementById("edit-qty").value = p.quantity;
  document.getElementById("edit-unit").value = p.unit || "pcs";
  document.getElementById("edit-price").value = p.price;
  document.getElementById("edit-threshold").value = p.low_stock_threshold;
  document.getElementById("edit-title").textContent = "Edit " + p.name;
  document.getElementById("edit-msg").textContent = "";
  document.getElementById("edit-overlay").classList.remove("hidden");
}
function closeEdit() { document.getElementById("edit-overlay").classList.add("hidden"); }
function closeEditBackdrop(e) { if (e.target.id === "edit-overlay") closeEdit(); }

function bumpQty(delta) {
  const el = document.getElementById("edit-qty");
  const next = Math.max(0, (parseInt(el.value) || 0) + delta);
  el.value = next;
}

async function saveEdit() {
  const id = document.getElementById("edit-id").value;
  const body = {
    name: val("edit-name"),
    quantity: document.getElementById("edit-qty").value,
    unit: document.getElementById("edit-unit").value,
    price: document.getElementById("edit-price").value,
    low_stock_threshold: document.getElementById("edit-threshold").value,
  };
  if (!body.name) { setMsg("edit-msg", "Item name can't be empty.", false); return; }
  const { ok, data } = await api("/api/products/" + id, "PUT", body);
  if (ok) { closeEdit(); loadProducts(); }
  else { setMsg("edit-msg", data.error || "Could not save.", false); }
}

async function addProduct() {
  const body = {
    name: val("p-name"),
    quantity: document.getElementById("p-qty").value || 0,
    unit: document.getElementById("p-unit").value,
    price: document.getElementById("p-price").value || 0,
    low_stock_threshold: document.getElementById("p-threshold").value || 5,
  };
  if (!body.name) { setMsg("add-msg", "Give the item a name first.", false); return; }
  const { ok, data } = await api("/api/products", "POST", body);
  if (ok) {
    setMsg("add-msg", `${body.name} added to the shelf.`, true);
    ["p-name", "p-qty", "p-price"].forEach(id => document.getElementById(id).value = "");
    loadProducts();
  } else { setMsg("add-msg", data.error || "Could not add item.", false); }
}

async function deleteProduct(id) {
  if (!confirm("Remove this item from your shelf?")) return;
  await api("/api/products/" + id, "DELETE");
  loadProducts();
}

// ---------- new order (cart modal) ----------
let CART = {};        // { productId: qty }
let BEST_IDS = [];    // ids of top sellers, for default tiles

async function openOrder() {
  document.getElementById("order-overlay").classList.remove("hidden");
  document.getElementById("order-msg").textContent = "";
  document.getElementById("order-search").value = "";
  CART = {};
  // load products + best sellers in parallel
  const [pr, dash] = await Promise.all([api("/api/products"), api("/api/dashboard")]);
  PRODUCTS = pr.data;
  BEST_IDS = (dash.data.best_sellers || []).map(p => p.id);
  renderProductTiles();
  renderCart();
}
function closeOrder() { document.getElementById("order-overlay").classList.add("hidden"); }
function closeOrderBackdrop(e) { if (e.target.id === "order-overlay") closeOrder(); }

function productById(id) { return PRODUCTS.find(p => p.id === id); }

function renderProductTiles() {
  const q = document.getElementById("order-search").value.trim().toLowerCase();
  const label = document.getElementById("tiles-label");
  let list;
  if (q) {
    list = PRODUCTS.filter(p => p.name.toLowerCase().includes(q));
    label.textContent = list.length ? "Search results" : "No matches";
  } else {
    // default: show the 3 best sellers as tiles
    const best = BEST_IDS.map(id => productById(id)).filter(Boolean);
    list = best.length ? best.slice(0, 3) : PRODUCTS.slice(0, 3);
    label.textContent = best.length ? "Top sellers" : "Products";
  }
  const wrap = document.getElementById("product-tiles");
  if (!PRODUCTS.length) {
    wrap.innerHTML = `<div class="tile-empty">No items yet. Add stock first.</div>`;
    return;
  }
  if (!list.length) {
    wrap.innerHTML = `<div class="tile-empty">Nothing found for “${esc(q)}”.</div>`;
    return;
  }
  wrap.innerHTML = list.map(p => {
    const out = p.quantity <= 0;
    const inCart = CART[p.id] > 0;
    return `<div class="tile ${out ? 'out' : ''}">
      <div class="tile-name">${esc(p.name)}</div>
      <div class="tile-meta">${rupee(p.price)}/${esc(p.unit || 'pcs')}</div>
      <div class="tile-stock ${p.quantity <= p.low_stock_threshold ? 'low' : ''}">Stock: ${p.quantity} ${esc(p.unit || 'pcs')}</div>
      ${out
        ? `<span class="tile-out">Out of stock</span>`
        : `<button class="tile-add ${inCart ? 'added' : ''}" onclick="addToCart(${p.id})">${inCart ? '✓ Added' : '+ Add'}</button>`}
    </div>`;
  }).join("");
}

function addToCart(id) {
  const p = productById(id);
  if (!p || p.quantity <= 0) return;
  const current = CART[id] || 0;
  if (current >= p.quantity) { setMsg("order-msg", `Only ${p.quantity} ${p.unit || 'pcs'} of ${p.name} in stock.`, false); return; }
  CART[id] = current + 1;
  document.getElementById("order-msg").textContent = "";
  renderProductTiles();
  renderCart();
}

function setCartQty(id, qty) {
  const p = productById(id);
  if (!p) return;
  qty = Math.max(0, Math.min(qty, p.quantity)); // clamp to stock
  if (qty === 0) delete CART[id];
  else CART[id] = qty;
  renderProductTiles();
  renderCart();
}

function renderCart() {
  const wrap = document.getElementById("cart-list");
  const ids = Object.keys(CART).map(Number);
  if (!ids.length) {
    wrap.innerHTML = `<div class="cart-empty">No items added yet. Tap a product or search above.</div>`;
    document.getElementById("cart-total").classList.add("hidden");
    return;
  }
  let total = 0;
  wrap.innerHTML = ids.map(id => {
    const p = productById(id);
    const qty = CART[id];
    const line = p.price * qty;
    total += line;
    const unit = esc(p.unit || 'pcs');
    return `<div class="cart-row">
      <div class="cart-info">
        <span class="cart-name">${esc(p.name)}</span>
        <span class="cart-line">${rupee(p.price)}/${unit} · ${rupee(line)}</span>
      </div>
      <div class="cart-qty">
        <button class="qbtn" onclick="setCartQty(${id}, ${qty - 1})">−</button>
        <input class="qinput" type="number" min="0" max="${p.quantity}" value="${qty}"
               onchange="setCartQty(${id}, parseInt(this.value)||0)" />
        <span class="qunit">${unit}</span>
        <button class="qbtn" onclick="setCartQty(${id}, ${qty + 1})">+</button>
      </div>
    </div>`;
  }).join("");
  document.getElementById("cart-total-val").textContent = rupee(total);
  document.getElementById("cart-total").classList.remove("hidden");
}

async function submitOrder() {
  const items = Object.keys(CART).map(id => ({ product_id: Number(id), quantity: CART[id] }));
  if (!items.length) { setMsg("order-msg", "Add at least one item to the order.", false); return; }
  const { ok, data } = await api("/api/order", "POST", { items });
  if (ok) {
    closeOrder();
    // refresh whatever screen is open
    if (!document.getElementById("view-dashboard").classList.contains("hidden")) loadDashboard();
    if (!document.getElementById("view-products").classList.contains("hidden")) loadProducts();
  } else {
    setMsg("order-msg", data.error || "Could not place order.", false);
    // stock may have changed; refresh product data
    const pr = await api("/api/products"); PRODUCTS = pr.data;
    renderProductTiles(); renderCart();
  }
}

// ---------- util ----------
function esc(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- PWA: install + offline ----------
let deferredPrompt = null;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById("install-btn");
  if (btn) btn.style.display = "flex";
});

async function installApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  const btn = document.getElementById("install-btn");
  if (btn) btn.style.display = "none";
}

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  const btn = document.getElementById("install-btn");
  if (btn) btn.style.display = "none";
});

// ---------- on load ----------
(async function () {
  const { data } = await api("/api/me");
  if (data.logged_in) {
    PROFILE = { shop_name: data.shop_name, owner_name: data.owner_name || "", logo: data.logo || "" };
    enterApp();
  }
})();
