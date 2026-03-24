const listingsEl = document.getElementById("listings");
const template = document.getElementById("cardTemplate");
const sourceEl = document.getElementById("source");
const lastUpdatedEl = document.getElementById("lastUpdated");
const intervalEl = document.getElementById("intervalMins");
const errorTextEl = document.getElementById("errorText");
const installBtn = document.getElementById("installBtn");
const refreshBtn = document.getElementById("refreshBtn");
const loadingHint = document.getElementById("loadingHint");
const emptyState = document.getElementById("emptyState");
const emptyRetryBtn = document.getElementById("emptyRetryBtn");

let deferredPrompt;
let firstLoad = true;

function money(value, currency) {
  if (typeof value !== "number") return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "GBP",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatInt(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);
}

function renderListings(items) {
  listingsEl.innerHTML = "";
  for (const item of items) {
    const node = template.content.cloneNode(true);
    node.querySelector(".score").textContent = String(item.score ?? 0);
    node.querySelector(".title").textContent = item.title;
    node.querySelector(".meta").textContent = `${item.brand}  ·  ${item.size}  ·  ${item.condition}`;

    const listingEl = node.querySelector(".price.val");
    const totalEl = node.querySelector(".full-price.val");
    const feeEl = node.querySelector(".fee.val");
    const feeWrap = node.querySelector(".fee-line");

    listingEl.textContent = money(item.price, item.currency);
    totalEl.textContent = money(item.fullPrice, item.currency);
    if (item.feeAmount != null && item.feeAmount > 0) {
      feeEl.textContent = money(item.feeAmount, item.currency);
      feeWrap.classList.remove("hidden");
    } else {
      feeWrap.classList.add("hidden");
    }

    node.querySelector(".favourites").textContent = `${formatInt(item.favourites)} favourites`;
    node.querySelector(".views").textContent = `${formatInt(item.views)} views`;

    node.querySelector(".seller").textContent = `@${item.seller}`;

    const img = node.querySelector(".item-image");
    img.src = item.image || "/placeholder.svg";
    img.loading = "lazy";
    img.decoding = "async";

    const link = node.querySelector(".link");
    link.href = item.url || "#";
    const isDemo = String(item.id || "").startsWith("demo");
    if (!item.url || isDemo) {
      link.setAttribute("aria-disabled", "true");
      link.classList.add("link-muted");
    }

    listingsEl.appendChild(node);
  }
}

async function postRefresh() {
  const headers = { Accept: "application/json" };
  const res = await fetch("/api/refresh", { method: "POST", headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const extra = body.error === "rate_limited" ? " (please wait before refreshing again)" : "";
    throw new Error((body.error || res.statusText) + extra);
  }
  return body;
}

async function loadListings() {
  const response = await fetch("/api/listings", { headers: { Accept: "application/json" } });
  const payload = await response.json();

  sourceEl.textContent = payload.source || "—";
  lastUpdatedEl.textContent = payload.lastUpdated
    ? new Date(payload.lastUpdated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "—";
  intervalEl.textContent = payload.refreshMinutes ?? 5;

  if (payload.error) {
    errorTextEl.classList.remove("hidden");
    errorTextEl.textContent = payload.error;
  } else {
    errorTextEl.classList.add("hidden");
    errorTextEl.textContent = "";
  }

  const items = payload.items || [];
  if (firstLoad) {
    loadingHint.classList.add("hidden");
    firstLoad = false;
  }

  if (!items.length) {
    emptyState.classList.remove("hidden");
    listingsEl.classList.add("hidden");
  } else {
    emptyState.classList.add("hidden");
    listingsEl.classList.remove("hidden");
    renderListings(items);
  }
}

async function onRefresh() {
  refreshBtn.disabled = true;
  try {
    await postRefresh();
    await loadListings();
  } catch (e) {
    errorTextEl.classList.remove("hidden");
    errorTextEl.textContent = String(e.message || e);
  } finally {
    refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener("click", onRefresh);
emptyRetryBtn.addEventListener("click", onRefresh);

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
  installBtn.classList.remove("hidden");
});

installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/service-worker.js").catch(console.error);
}

setInterval(() => {
  loadListings().catch(() => {});
}, 45000);

loadListings().catch((error) => {
  loadingHint.classList.add("hidden");
  errorTextEl.classList.remove("hidden");
  errorTextEl.textContent = String(error.message || error);
});
