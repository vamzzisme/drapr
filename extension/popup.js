/** Drapr popup: verify the account token, then drape the detected product. */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { apiBase: "https://drapr.lovable.app", token: "" };

let settings = { ...DEFAULTS };
let product = null;
let lastJobId = null;

const setStatus = (el, message, isError = false) => {
  el.textContent = message || "";
  el.classList.toggle("error", Boolean(isError));
};

const money = (price, currency) => {
  if (!price) return "";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${currency || ""} ${price}`.trim();
  }
};

async function api(path, body) {
  const base = settings.apiBase.replace(/\/+$/, "");
  const response = await fetch(`${base}/api/public/extension/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${settings.token}` },
    body: JSON.stringify(body || {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

/* ------------------------------- product ------------------------------- */

function renderProduct() {
  if (!product?.ok) {
    $("title").textContent = "No product detected on this page";
    $("sku").textContent = product?.error || "Open a product page on a fashion store.";
    $("drape").disabled = true;
    return;
  }
  $("thumb").style.backgroundImage = product.image ? `url("${product.image}")` : "";
  $("brand").textContent = product.brand || product.host;
  $("title").textContent = product.title || "Untitled piece";
  $("price").textContent = money(product.price, product.currency);
  $("sku").textContent = [
    product.productId ? `ID ${product.productId}` : null,
    product.isFashion ? "fashion" : "unverified category",
  ]
    .filter(Boolean)
    .join(" · ");
  $("drape").disabled = !settings.token;
  if (!settings.token) setStatus($("status"), "Add your extension token to start draping.");
}

async function scan() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url || "")) {
    product = { ok: false, error: "This page cannot be scanned." };
    return renderProduct();
  }
  product = await chrome.runtime.sendMessage({ type: "DRAPR_SCAN_TAB", tabId: tab.id });
  if (product && !product.url) product.url = tab.url;
  renderProduct();
}

/* -------------------------------- account ------------------------------ */

async function verify(silent = false) {
  const target = silent ? $("status") : $("settings-status");
  if (!settings.token) {
    if (!silent) setStatus(target, "Paste a token first.", true);
    return false;
  }
  try {
    setStatus(target, "Checking your account…");
    const result = await api("verify");
    $("account").hidden = false;
    $("account").textContent = result.hasBodyPhoto
      ? `Connected as ${result.displayName || "your closet"}`
      : `Connected as ${result.displayName || "your closet"} - add a body photo in Drapr first`;
    setStatus(target, silent ? "" : "Token verified.");
    $("settings").hidden = true;
    return true;
  } catch (error) {
    $("account").hidden = true;
    setStatus(target, error.message, true);
    return false;
  }
}

/* --------------------------------- drape -------------------------------- */

async function drape() {
  if (!product?.ok) return;
  $("drape").disabled = true;
  $("save").hidden = true;
  setStatus($("status"), "Draping this piece on your photo… this can take a minute.");
  try {
    // content.js read the live page here in the browser, so it gets past walls
    // the server cannot; sending what it found spares a doomed re-scrape.
    const result = await api("drape", {
      productUrl: product.url,
      ...(product.image ? { image: product.image } : {}),
      ...(product.title ? { title: product.title } : {}),
      ...(product.brand ? { brand: product.brand } : {}),
      ...(typeof product.price === "number" ? { price: product.price } : {}),
      ...(product.currency ? { currency: product.currency } : {}),
    });
    lastJobId = result.jobId || null;
    if (result.imageUrl) {
      $("result-img").src = result.imageUrl;
      $("result-engine").textContent = [result.engine, result.engineDetail]
        .filter(Boolean)
        .join(" · ");
      $("result").hidden = false;
      $("save").hidden = false;
      setStatus($("status"), "Done - here is your drape.");
    } else {
      setStatus($("status"), `Drape ${result.status || "queued"} - check Drapr in a moment.`);
    }
  } catch (error) {
    setStatus($("status"), error.message, true);
  } finally {
    $("drape").disabled = false;
  }
}

async function save() {
  if (!lastJobId) return;
  $("save").disabled = true;
  try {
    await api("save", { jobId: lastJobId });
    setStatus($("status"), "Saved to your closet.");
  } catch (error) {
    setStatus($("status"), error.message, true);
  } finally {
    $("save").disabled = false;
  }
}

/* --------------------------------- boot --------------------------------- */

(async function boot() {
  settings = { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
  $("api-base").value = settings.apiBase;
  $("token").value = settings.token;
  $("settings").hidden = Boolean(settings.token);

  $("settings-toggle").addEventListener("click", () => {
    $("settings").hidden = !$("settings").hidden;
  });
  $("verify").addEventListener("click", async () => {
    settings = {
      apiBase: $("api-base").value.trim() || DEFAULTS.apiBase,
      token: $("token").value.trim(),
    };
    await chrome.storage.local.set(settings);
    if (await verify()) renderProduct();
  });
  $("drape").addEventListener("click", drape);
  $("save").addEventListener("click", save);

  await scan();
  if (settings.token) await verify(true);
})();
