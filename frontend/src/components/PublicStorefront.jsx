import React, { useEffect, useMemo, useState } from "react";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const STATUS_STEPS = ["New", "Accepted", "Preparing", "Ready", "Picked Up"];
const TERMINAL_STATUSES = ["picked up", "completed", "served", "done", "rejected"];
const CUSTOMER_TOKEN_KEY = "orders24_customer_token";
const CUSTOMER_PROFILE_KEY = "orders24_customer_profile";

const readStorage = (key, fallback) => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeStorage = (key, value) => {
  if (typeof window === "undefined") return;
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota / privacy mode errors
  }
};

const loadRazorpayScript = () => {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

function OrdersLogo({ size = 34 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flex: "none", display: "block" }}
    >
      <path d="M39.41 16.82A17 17 0 1 1 28.4 7.58" stroke="#1f2937" strokeWidth="5" />
      <path d="M15.5 25.5L22.5 32.5L36 13.5" stroke="#e8590c" strokeWidth="5" />
    </svg>
  );
}

function CartIcon({ size = 16 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}

const css = `
.cm{--g:#0F6E56;--g-dark:#0b5441;--g-light:#E1F5EE;--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;
  font-family:'Plus Jakarta Sans',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);
  background:#f8fafc;position:fixed;inset:0;width:100vw;height:100dvh;overflow-y:auto;overflow-x:hidden;
  padding-bottom:110px;z-index:10}
.cm *{box-sizing:border-box}

.cm-header{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid var(--line);
  padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
.cm-brand{display:flex;align-items:center;gap:10px;flex:none}
.cm-brand strong{display:block;font-size:17px;line-height:1.15;font-weight:800;letter-spacing:-.01em;color:var(--ink)}
.cm-brand small{display:block;font-size:11px;line-height:1.2;font-weight:600;color:var(--muted)}
.cm-store-right{display:flex;align-items:center;gap:8px;min-width:0;text-align:right}
.cm-store-name{margin:0;font-size:15px;font-weight:700;color:var(--g);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
.cm-table-pill{display:inline-flex;align-items:center;background:var(--g-light);
  color:var(--g);font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px;flex:none}
.cm-user-btn{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 10px;
  border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:var(--ink);
  font-size:12px;font-weight:700;cursor:pointer;flex:none}
.cm-user-btn:hover{background:#f1f5f9}
.cm-cart-btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;
  border-radius:10px;border:1.5px solid var(--g);background:#fff;color:var(--g);
  font-size:13px;font-weight:700;cursor:pointer;flex:none}
.cm-cart-btn:hover{background:var(--g-light)}
.cm-cart-btn.has-items{background:var(--g);color:var(--g-light)}
.cm-cart-btn.has-items:hover{background:var(--g-dark)}
.cm-cart-badge{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;
  padding:0 5px;border-radius:999px;background:#fff;color:var(--g);font-size:11.5px;font-weight:800}

.cm-track-bar{margin-top:12px;padding:11px 14px;border-radius:12px;background:var(--g-light);
  border:1px solid #a7f3d0;display:flex;align-items:center;justify-content:space-between;gap:10px;
  width:100%;cursor:pointer;text-align:left}
.cm-track-bar:hover{background:#d1fae5}
.cm-track-left{display:flex;align-items:center;gap:9px;min-width:0}
.cm-track-dot{width:9px;height:9px;border-radius:50%;background:var(--g);flex:none}
.cm-track-dot.rej{background:#A32D2D}
.cm-track-text{font-size:13.5px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cm-track-cta{font-size:13px;font-weight:800;color:var(--g);flex:none}

.cm-wrap{width:100%;max-width:none;margin:0;padding:0 16px}
.cm-bar{background:#f8fafc;padding:14px 0 6px}
.cm-bar-inner{display:flex;flex-direction:column;gap:10px}
.cm-search{width:100%;height:44px;border:1px solid var(--line);border-radius:12px;background:#fff;
  padding:0 14px;font-size:15px;color:var(--ink);outline:none}
.cm-search::placeholder{color:var(--muted)}
.cm-search:focus{border-color:var(--g);box-shadow:0 0 0 3px rgba(15,110,86,.14)}
.cm-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}
.cm-chips::-webkit-scrollbar{display:none}
.cm-chip{flex:none;padding:8px 16px;border-radius:999px;border:1px solid #cbd5e1;
  background:#fff;font-size:13.5px;font-weight:600;color:var(--ink);cursor:pointer}
.cm-chip.on{background:var(--g);border-color:var(--g);color:var(--g-light)}

.cm-list{display:grid;grid-template-columns:1fr;gap:12px;padding:8px 0 16px}
.cm-item{display:flex;gap:12px;align-items:center;padding:14px;background:#fff;
  border:1px solid var(--line);border-radius:14px;transition:box-shadow .18s ease,border-color .18s ease}
.cm-item:hover{border-color:#cbd5e1;box-shadow:0 6px 18px rgba(15,23,42,.06)}
.cm-thumb{width:76px;height:76px;border-radius:10px;object-fit:cover;border:1px solid var(--line);
  flex:none;background:#f1f5f9}
.cm-info{flex:1;min-width:0}
.cm-cat{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px}
.cm-veg{width:12px;height:12px;border:1.5px solid #3B6D11;border-radius:3px;position:relative;flex:none}
.cm-veg::after{content:"";position:absolute;inset:2px;border-radius:50%;background:#3B6D11}
.cm-veg.non{border-color:#A32D2D}.cm-veg.non::after{background:#A32D2D}
.cm-iname{font-size:15.5px;font-weight:700;margin:4px 0;word-break:break-word;color:var(--ink)}
.cm-price{font-size:15px;font-weight:700;color:var(--g)}
.cm-add{min-width:84px;height:36px;border:1.5px solid var(--g);color:var(--g);background:#fff;
  border-radius:9px;font-size:14px;font-weight:700;cursor:pointer;flex:none}
.cm-add:hover{background:var(--g-light)}
.cm-step{display:inline-flex;align-items:center;justify-content:space-between;min-width:84px;
  height:36px;background:var(--g);color:var(--g-light);border-radius:9px;flex:none}
.cm-step button{border:0;background:none;color:inherit;font-size:20px;width:30px;height:36px;cursor:pointer}
.cm-step span{font-size:14px;font-weight:700;min-width:18px;text-align:center}

.cm-empty{padding:48px 16px;text-align:center;color:var(--muted);font-size:14px}
.cm-err{margin:10px 0 0;padding:10px 12px;border-radius:10px;background:#fef2f2;
  color:#991b1b;border:1px solid #fecaca;font-size:13px;font-weight:600}
.cm-info-banner{margin:0 0 10px;padding:10px 12px;border-radius:10px;background:var(--g-light);
  color:var(--g-dark);border:1px solid #a7f3d0;font-size:12.5px;font-weight:600;
  display:flex;align-items:center;justify-content:space-between;gap:8px}
.cm-link-btn{border:0;background:none;color:var(--g);font-size:12px;font-weight:800;cursor:pointer;text-decoration:underline}

.cm-footer{margin:24px 0 8px;padding-top:16px;border-top:1px solid var(--line);
  display:flex;align-items:center;justify-content:center;gap:8px;color:var(--muted);
  font-size:12.5px;font-weight:600}

.cm-cart{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;width:calc(100% - 28px);
  max-width:520px;background:var(--g);color:var(--g-light);border:0;border-radius:14px;
  padding:14px 18px;display:flex;justify-content:space-between;align-items:center;
  font-size:15px;font-weight:600;cursor:pointer;z-index:30;box-shadow:0 10px 26px rgba(15,110,86,.3)}
.cm-cart:hover{background:var(--g-dark)}
.cm-cart small{display:block;font-size:12px;opacity:.88}
.cm-cart strong{font-size:17px}

.cm-sheet-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;
  align-items:flex-end;justify-content:center;z-index:50}
.cm-sheet{width:100%;max-width:500px;max-height:90vh;overflow-y:auto;background:#fff;
  border-radius:18px 18px 0 0;padding:20px 18px 24px}
.cm-sheet-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px}
.cm-sheet-title{margin:0;font-size:17px;font-weight:700}
.cm-sheet-actions{display:flex;align-items:center;gap:8px}
.cm-clear-btn{border:0;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:700;
  padding:5px 10px;border-radius:8px;cursor:pointer}
.cm-x{width:32px;height:32px;border-radius:50%;border:0;background:#f1f5f9;
  color:var(--ink);font-size:15px;font-weight:700;cursor:pointer}
.cm-summary{background:#f8fafc;border:1px solid var(--line);border-radius:12px;
  padding:12px;margin-bottom:12px}
.cm-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13.5px;padding:4px 0}
.cm-row-item-name{flex:1;min-width:0;font-weight:600;word-break:break-word}
.cm-row-ctrl{display:flex;align-items:center;gap:8px;flex:none}
.cm-mini-step{display:inline-flex;align-items:center;border:1px solid var(--g);border-radius:7px;
  overflow:hidden;background:#fff;height:26px}
.cm-mini-step button{border:0;background:none;color:var(--g);font-size:15px;font-weight:700;
  width:24px;height:26px;cursor:pointer;line-height:1}
.cm-mini-step span{font-size:12.5px;font-weight:700;min-width:18px;text-align:center;color:var(--ink)}
.cm-row.total{border-top:1px dashed #cbd5e1;margin-top:8px;padding-top:8px;
  font-size:15px;font-weight:700;color:var(--g)}
.cm-field{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:10px;
  padding:0 12px;font-size:14px;color:var(--ink);background:#fff;margin-bottom:10px;outline:none}
.cm-field.area{height:64px;padding:10px 12px;resize:none}
.cm-field:focus{border-color:var(--g);box-shadow:0 0 0 2px rgba(15,110,86,.16)}
.cm-submit{width:100%;height:46px;border:0;border-radius:12px;background:var(--g);
  color:var(--g-light);font-size:15px;font-weight:700;cursor:pointer}
.cm-submit:hover:not(:disabled){background:var(--g-dark)}
.cm-submit:disabled{opacity:.6;cursor:not-allowed}
.cm-btn-ghost{width:100%;height:42px;margin-top:10px;border:1px solid #cbd5e1;border-radius:12px;
  background:#fff;color:var(--muted);font-size:14px;font-weight:700;cursor:pointer}
.cm-btn-ghost:hover{background:#f1f5f9;color:var(--ink)}

.cm-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f1f5f9;padding:4px;border-radius:10px;margin-bottom:12px}
.cm-tab{height:34px;border:0;border-radius:8px;background:transparent;color:var(--muted);font-size:13px;font-weight:700;cursor:pointer}
.cm-tab.on{background:#fff;color:var(--g);box-shadow:0 1px 3px rgba(15,23,42,.08)}

.cm-done{margin:32px auto;max-width:460px;background:#fff;border:1px solid var(--line);
  border-radius:16px;padding:24px 20px;text-align:center}
.cm-done-box{background:#f8fafc;border:1px solid var(--line);border-radius:12px;
  padding:12px;margin:14px 0 18px;font-size:14px;line-height:1.8}
.cm-steps{display:flex;justify-content:space-between;gap:4px;margin-bottom:20px}
.cm-step-col{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px}
.cm-dot{width:11px;height:11px;border-radius:50%;background:#cbd5e1}
.cm-dot.on{background:var(--g)}
.cm-step-lbl{font-size:11px;color:var(--muted)}
.cm-step-lbl.on{color:var(--g);font-weight:700}

.cm button:focus-visible,.cm a:focus-visible,.cm input:focus-visible,.cm textarea:focus-visible{
  outline:2px solid #2563eb;outline-offset:2px}

@media (max-width: 719px) {
  .cm{padding-bottom:76px}
  .cm-header{padding:7px 10px;gap:8px}
  .cm-brand{gap:6px}
  .cm-brand svg{width:24px;height:24px}
  .cm-brand strong{font-size:13.5px}
  .cm-brand small{font-size:9.5px}
  .cm-store-right{gap:5px}
  .cm-store-name{font-size:12px;max-width:105px}
  .cm-table-pill{font-size:9.5px;padding:2px 7px}
  .cm-user-btn{height:30px;padding:0 7px;font-size:11px}
  .cm-cart-btn{height:30px;padding:0 8px;border-radius:8px;font-size:11.5px;gap:4px}
  .cm-cart-badge{min-width:17px;height:17px;font-size:10px}
  .cm-track-bar{margin-top:8px;padding:8px 10px;border-radius:10px}
  .cm-track-text,.cm-track-cta{font-size:11.5px}
  .cm-wrap{padding:0 10px}
  .cm-bar{padding:8px 0 4px}
  .cm-bar-inner{gap:6px}
  .cm-search{height:34px;border-radius:9px;padding:0 10px;font-size:12.5px}
  .cm-chips{gap:5px;padding:0 0 2px}
  .cm-chip{padding:4px 10px;font-size:11px}
  .cm-list{gap:7px;padding:4px 0 10px}
  .cm-item{gap:8px;padding:8px 10px;border-radius:10px}
  .cm-item:hover{box-shadow:none}
  .cm-thumb{width:48px;height:48px;border-radius:7px}
  .cm-cat{font-size:10px;gap:4px}
  .cm-veg{width:10px;height:10px;border-radius:2px}
  .cm-veg::after{inset:1.5px}
  .cm-iname{font-size:12.5px;margin:2px 0;line-height:1.25}
  .cm-price{font-size:12px}
  .cm-add{min-width:62px;height:28px;border-radius:7px;font-size:11.5px}
  .cm-step{min-width:68px;height:28px;border-radius:7px}
  .cm-step button{font-size:15px;width:23px;height:28px}
  .cm-step span{font-size:11.5px;min-width:14px}
  .cm-empty{padding:28px 12px;font-size:12px}
  .cm-err{margin-top:6px;padding:7px 9px;font-size:11.5px;border-radius:8px}
  .cm-footer{margin:14px 0 4px;padding-top:10px;font-size:10.5px;gap:6px}
  .cm-footer svg{width:16px;height:16px}
  .cm-cart{bottom:10px;width:calc(100% - 20px);border-radius:11px;padding:9px 13px;font-size:12.5px}
  .cm-cart small{font-size:10px}
  .cm-cart strong{font-size:14px}
  .cm-sheet{border-radius:14px 14px 0 0;padding:14px 12px 16px;max-height:88dvh}
  .cm-sheet-head{margin-bottom:8px}
  .cm-sheet-title{font-size:14px}
  .cm-x{width:26px;height:26px;font-size:12px}
  .cm-summary{border-radius:9px;padding:8px 10px;margin-bottom:8px}
  .cm-row{font-size:11.5px;padding:3px 0}
  .cm-row.total{margin-top:5px;padding-top:5px;font-size:13px}
  .cm-field{height:34px;border-radius:8px;padding:0 10px;font-size:12.5px;margin-bottom:7px}
  .cm-field.area{height:50px;padding:7px 10px}
  .cm-submit{height:38px;border-radius:9px;font-size:13px}
  .cm-btn-ghost{height:36px;border-radius:9px;font-size:12.5px}
  .cm-mini-step{height:30px}
  .cm-mini-step button{width:30px;height:30px;font-size:16px}
  .cm-mini-step span{min-width:20px;font-size:13px}
  .cm-done{margin:16px auto;border-radius:12px;padding:16px 14px}
  .cm-done-box{border-radius:9px;padding:9px;margin:10px 0 12px;font-size:12px;line-height:1.6}
  .cm-steps{margin-bottom:14px}
  .cm-dot{width:9px;height:9px}
  .cm-step-lbl{font-size:9.5px}
}

@media (max-width: 430px) {
  .cm-cart-btn > span:not(.cm-cart-badge){display:none}
  .cm-store-name{max-width:120px}
}

@media (min-width: 720px) {
  .cm-header{padding:12px 28px}
  .cm-store-name{font-size:16px;max-width:380px}
  .cm-wrap{width:100%;max-width:none;padding:0 28px}
  .cm-bar-inner{flex-direction:row;align-items:center;justify-content:space-between;gap:16px}
  .cm-search{max-width:360px}
  .cm-chips{flex:1;justify-content:flex-end;padding:0}
  .cm-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .cm-sheet-bg{align-items:center;padding:20px}
  .cm-sheet{border-radius:18px}
}
@media (min-width: 1100px) {
  .cm-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
}
@media (min-width: 1440px) {
  .cm-list{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
}
`;

const isNonVegItem = (item) => {
  if (item?.veg === false) return true;
  const text = `${item?.itemName || ""} ${item?.category || ""}`.toLowerCase();
  return /\b(chicken|mutton|fish|prawn|egg|lamb|beef|pork|keema|non[-\s]?veg)\b/.test(text);
};

const getItemImageUrl = (item) =>
  item?.imageUrl || item?.image_url || item?.photoUrl || item?.photo_url || "";

function TopHeader({
  restaurantName,
  tableName,
  cartCount,
  onOpenCart,
  showCartButton = true,
  isOnlineOrder,
  loggedInCustomer,
  onOpenAuth,
}) {
  return (
    <header className="cm-header">
      <div className="cm-brand">
        <OrdersLogo size={34} />
        <div>
          <strong>Orders24</strong>
          <small>By Aadvik</small>
        </div>
      </div>
      <div className="cm-store-right">
        {restaurantName && (
          <h1 className="cm-store-name" title={restaurantName}>
            {restaurantName}
          </h1>
        )}
        {tableName && <span className="cm-table-pill">Table {tableName}</span>}
        {isOnlineOrder && typeof onOpenAuth === "function" && (
          <button type="button" className="cm-user-btn" onClick={onOpenAuth}>
            {loggedInCustomer?.name ? `Hi, ${loggedInCustomer.name.split(" ")[0]}` : "Login"}
          </button>
        )}
        {showCartButton && typeof onOpenCart === "function" && (
          <button
            type="button"
            className={`cm-cart-btn ${cartCount > 0 ? "has-items" : ""}`}
            onClick={onOpenCart}
            aria-label={`Open cart with ${cartCount} items`}
          >
            <CartIcon size={15} />
            <span>Cart</span>
            {cartCount > 0 && <span className="cm-cart-badge">{cartCount}</span>}
          </button>
        )}
      </div>
    </header>
  );
}

function BrandFooter() {
  return (
    <footer className="cm-footer">
      <OrdersLogo size={20} />
      <span>Powered by Orders24 · By Aadvik</span>
    </footer>
  );
}

export default function PublicStorefront({ slug, tableName = "" }) {
  const orderStorageKey = slug ? `orders24_active_order_${slug}` : "";
  const cartStorageKey = slug ? `orders24_cart_${slug}` : "";

  const resolvedTableName = useMemo(() => {
    if (tableName && String(tableName).trim()) return String(tableName).trim();
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    return (params.get("table") || params.get("tableName") || "").trim();
  }, [tableName]);

  const isOnlineOrder = !resolvedTableName;

  const [restaurant, setRestaurant] = useState(null);
  const [items, setItems] = useState([]);
  const [galleryMap, setGalleryMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState(() => (cartStorageKey ? readStorage(cartStorageKey, {}) : {}));

  const [showCart, setShowCart] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [customerRequest, setCustomerRequest] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Online Customer Auth + Razorpay State
  const [customerToken, setCustomerToken] = useState(() => readStorage(CUSTOMER_TOKEN_KEY, ""));
  const [loggedInCustomer, setLoggedInCustomer] = useState(() =>
    readStorage(CUSTOMER_PROFILE_KEY, null)
  );
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // "login" | "register"
  const [authName, setAuthName] = useState("");
  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [activeOrder, setActiveOrder] = useState(() =>
    orderStorageKey ? readStorage(orderStorageKey, null) : null
  );
  const [showStatus, setShowStatus] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setQty(readStorage(`orders24_cart_${slug}`, {}));
    setActiveOrder(readStorage(`orders24_active_order_${slug}`, null));
    setShowStatus(false);
  }, [slug]);

  useEffect(() => {
    if (cartStorageKey) writeStorage(cartStorageKey, qty);
  }, [cartStorageKey, qty]);

  useEffect(() => {
    if (orderStorageKey) writeStorage(orderStorageKey, activeOrder);
  }, [orderStorageKey, activeOrder]);

  // Verify saved online customer session & prefill form
  useEffect(() => {
    if (!isOnlineOrder || !customerToken) return;
    fetch(`${API_BASE_URL}/api/v1/customer-auth/me`, {
      headers: { "X-Customer-Token": customerToken },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.customer) {
          setLoggedInCustomer(data.customer);
          writeStorage(CUSTOMER_PROFILE_KEY, data.customer);
          setCustomerName((prev) => prev || data.customer.name || "");
          setCustomerPhone((prev) => prev || data.customer.phone || "");
        } else {
          setCustomerToken("");
          setLoggedInCustomer(null);
          writeStorage(CUSTOMER_TOKEN_KEY, null);
          writeStorage(CUSTOMER_PROFILE_KEY, null);
        }
      })
      .catch(() => {});
  }, [isOnlineOrder, customerToken]);

  // Fetch menu & restaurant info
  useEffect(() => {
    if (!slug) {
      setError("Invalid menu link.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    setGalleryMap({});

    fetch(`${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Restaurant menu not found.");
        return data;
      })
      .then((data) => {
        setRestaurant(data.restaurant || null);
        const list = Array.isArray(data.menu) ? data.menu : [];
        setItems(
          list.map((m) => ({
            ...m,
            name: m.itemName || m.name || "Item",
            price: Number(m.unitPrice ?? m.price ?? 0),
            category: m.category || "Main Course",
            imageUrl: getItemImageUrl(m),
          }))
        );
      })
      .catch((err) => setError(err.message || "Unable to load menu."))
      .finally(() => setLoading(false));
  }, [slug]);

  // Check if this restaurant has Razorpay enabled for online orders
  useEffect(() => {
    if (!isOnlineOrder || !slug) return;
    fetch(`${API_BASE_URL}/api/v1/online-orders/payment-status?slug=${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setRazorpayEnabled(Boolean(data.razorpayEnabled));
      })
      .catch(() => {});
  }, [isOnlineOrder, slug]);

  // Fetch mapped dish photos from GalleryController
  useEffect(() => {
    const restId = restaurant?.restaurantId;
    if (!restId) return;

    fetch(`${API_BASE_URL}/api/v1/gallery?restaurantId=${encodeURIComponent(restId)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((galleryList) => {
        if (!Array.isArray(galleryList)) return;
        const map = {};

        for (const img of galleryList) {
          const rawUrl =
            img.fileUrl || img.file_url || (img.id ? `/api/v1/gallery/image/${img.id}` : "");
          if (!rawUrl) continue;
          const fullUrl = rawUrl.startsWith("http")
            ? rawUrl
            : `${API_BASE_URL}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;

          const ids = img.menuItemIds || img.mappedMenuItemIds || img.menu_item_ids || [];
          if (Array.isArray(ids)) {
            ids.forEach((id) => {
              map[`id:${String(id)}`] = fullUrl;
            });
          }

          const mapped =
            img.mappedMenuItems || img.menuItems || img.menuItemNames || img.mappedItems || [];
          if (Array.isArray(mapped)) {
            mapped.forEach((m) => {
              if (typeof m === "object" && m !== null) {
                const mId = m.id || m.menuItemId;
                const mName = m.itemName || m.name || m.dishName || m.dish_name || "";
                if (mId) map[`id:${String(mId)}`] = fullUrl;
                if (mName) map[`name:${mName.trim().toLowerCase()}`] = fullUrl;
              } else if (typeof m === "string" && m.trim()) {
                map[`name:${m.trim().toLowerCase()}`] = fullUrl;
              }
            });
          }
        }

        setGalleryMap(map);
      })
      .catch(() => {});
  }, [restaurant?.restaurantId]);

  // Poll active order status
  useEffect(() => {
    if (!activeOrder?.orderId || !slug) return undefined;
    const normalized = String(activeOrder.status || "").trim().toLowerCase();
    if (TERMINAL_STATUSES.includes(normalized)) return undefined;

    const fetchStatus = () => {
      fetch(
        `${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}/orders/${activeOrder.orderId}`
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.status) {
            setActiveOrder((prev) => (prev ? { ...prev, status: data.status } : prev));
          }
        })
        .catch(() => {});
    };

    fetchStatus();
    const timer = window.setInterval(fetchStatus, 6000);
    return () => window.clearInterval(timer);
  }, [activeOrder?.orderId, activeOrder?.status, slug]);

  useEffect(() => {
    if (!showCart && !showAuthModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (showAuthModal) setShowAuthModal(false);
        else setShowCart(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCart, showAuthModal]);

  const categories = useMemo(
    () => ["All", ...new Set(items.map((i) => i.category))],
    [items]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (category === "All" || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q))
    );
  }, [items, category, query]);

  const change = (id, delta) =>
    setQty((q) => {
      const n = (q[id] || 0) + delta;
      const next = { ...q };
      if (n <= 0) delete next[id];
      else next[id] = n;
      return next;
    });

  const selectedItems = useMemo(
    () =>
      Object.entries(qty)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => {
          const found = items.find((i) => String(i.id) === String(id));
          return found ? { ...found, quantity: n } : null;
        })
        .filter(Boolean),
    [qty, items]
  );

  const count = selectedItems.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = selectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const taxRate = Number(restaurant?.defaultTaxRate ?? 5);
  const taxAmount = (subtotal * taxRate) / 100;
  const total = Math.round(subtotal + taxAmount);

  const handleOpenCart = () => {
    setError("");
    setShowStatus(false);
    setShowCart(true);
  };

  const handleCustomerLogout = () => {
    setCustomerToken("");
    setLoggedInCustomer(null);
    writeStorage(CUSTOMER_TOKEN_KEY, null);
    writeStorage(CUSTOMER_PROFILE_KEY, null);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthError("");
    setAuthLoading(true);

    try {
      const endpoint =
        authMode === "register"
          ? `${API_BASE_URL}/api/v1/customer-auth/register`
          : `${API_BASE_URL}/api/v1/customer-auth/login`;

      const payload =
        authMode === "register"
          ? {
              name: authName.trim(),
              phone: authPhone.trim(),
              email: authEmail.trim(),
              password: authPassword,
            }
          : {
              identifier: authIdentifier.trim(),
              password: authPassword,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Authentication failed.");

      setCustomerToken(data.token);
      setLoggedInCustomer(data.customer);
      writeStorage(CUSTOMER_TOKEN_KEY, data.token);
      writeStorage(CUSTOMER_PROFILE_KEY, data.customer);

      if (data.customer?.name) setCustomerName(data.customer.name);
      if (data.customer?.phone) setCustomerPhone(data.customer.phone);

      setAuthPassword("");
      setShowAuthModal(false);
    } catch (err) {
      setAuthError(err.message || "Could not sign in.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOnlineRazorpayCheckout = async () => {
    if (!customerToken || !loggedInCustomer) {
      setAuthError("");
      setShowAuthModal(true);
      return;
    }

    if (!razorpayEnabled) {
      setError("Online payment is not enabled for this restaurant yet.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout. Please check your internet connection.");
      }

      const params = new URLSearchParams();
      if (slug) params.set("slug", slug);
      if (restaurant?.restaurantId) params.set("restaurantId", restaurant.restaurantId);

      const checkoutRes = await fetch(
        `${API_BASE_URL}/api/v1/online-orders/checkout?${params.toString()}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Customer-Token": customerToken,
          },
          body: JSON.stringify({
            customerName: customerName.trim() || loggedInCustomer.name || "",
            customerPhone: customerPhone.trim() || loggedInCustomer.phone || "",
            customerEmail: loggedInCustomer.email || "",
            deliveryAddress: deliveryAddress.trim(),
            customerRequest: customerRequest.trim(),
            channel: "WHATSAPP_ONLINE",
            orderType: "ONLINE",
            subtotal,
            totalAmount: total,
            items: selectedItems.map((i) => ({
              itemName: i.name,
              unitPrice: i.price,
              quantity: i.quantity,
            })),
          }),
        }
      );

      const checkoutData = await checkoutRes.json().catch(() => ({}));
      if (checkoutRes.status === 401) {
        handleCustomerLogout();
        setShowAuthModal(true);
        throw new Error("Session expired. Please log in again.");
      }
      if (!checkoutRes.ok) {
        throw new Error(checkoutData.error || "Could not initialize online payment.");
      }

      const options = {
        key: checkoutData.keyId,
        amount: checkoutData.amountInPaise,
        currency: checkoutData.currency || "INR",
        name: checkoutData.restaurantName || restaurant?.name || "Orders24",
        description: `Online Order ${checkoutData.displayId}`,
        order_id: checkoutData.razorpayOrderId,
        prefill: {
          name: customerName.trim() || checkoutData.customer?.name || "",
          email: checkoutData.customer?.email || "",
          contact: customerPhone.trim() || checkoutData.customer?.phone || "",
        },
        theme: { color: "#0F6E56" },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setError("Payment was cancelled. Your order has not been placed.");
          },
        },
        handler: async (rzpResponse) => {
          try {
            const verifyRes = await fetch(`${API_BASE_URL}/api/v1/online-orders/verify`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) {
              throw new Error(verifyData.error || "Payment verification failed.");
            }

            setActiveOrder(verifyData.order);
            setShowStatus(true);
            setQty({});
            setCustomerRequest("");
            setShowCart(false);
          } catch (verifyErr) {
            setError(
              verifyErr.message ||
                "Payment was received, but confirmation is pending. Please check shortly."
            );
          } finally {
            setSubmitting(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (resp) => {
        setSubmitting(false);
        setError(resp?.error?.description || "Payment failed. Please try again.");
      });
      rzp.open();
    } catch (err) {
      setSubmitting(false);
      setError(err.message || "Could not start payment.");
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (selectedItems.length === 0 || submitting) return;

    // Online QR flow: require customer login + Razorpay payment before confirming order
    if (isOnlineOrder) {
      await handleOnlineRazorpayCheckout();
      return;
    }

    // Table QR flow (unchanged: direct dine-in order)
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/public/store/${encodeURIComponent(slug)}/orders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            deliveryAddress: "",
            customerRequest: customerRequest.trim(),
            orderType: "Dine-In",
            tableName: resolvedTableName,
            items: selectedItems.map((i) => ({
              itemId: i.id,
              quantity: i.quantity,
            })),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not place order.");

      setActiveOrder(data);
      setShowStatus(true);
      setQty({});
      setCustomerRequest("");
      setShowCart(false);
    } catch (err) {
      setError(err.message || "Could not place order.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="cm">
        <style>{css}</style>
        <TopHeader restaurantName="" tableName={resolvedTableName} showCartButton={false} />
        <div className="cm-wrap">
          <p className="cm-empty">Loading live menu...</p>
          <BrandFooter />
        </div>
      </div>
    );
  }

  if (error && !restaurant) {
    return (
      <div className="cm">
        <style>{css}</style>
        <TopHeader restaurantName="" tableName={resolvedTableName} showCartButton={false} />
        <div className="cm-wrap">
          <div className="cm-done">
            <div style={{ fontSize: 34, marginBottom: 8 }}>🍽️</div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{error}</div>
          </div>
          <BrandFooter />
        </div>
      </div>
    );
  }

  if (showStatus && activeOrder) {
    const normalizedConfirmStatus = String(activeOrder.status || "New").trim().toLowerCase();
    const isCompleted = ["completed", "served", "done", "picked up"].includes(
      normalizedConfirmStatus
    );
    const activeIdx = isCompleted
      ? STATUS_STEPS.length - 1
      : STATUS_STEPS.findIndex((st) => st.toLowerCase() === normalizedConfirmStatus);
    const rejected = normalizedConfirmStatus === "rejected";
    const isFinished = isCompleted || rejected;

    return (
      <div className="cm">
        <style>{css}</style>
        <TopHeader
          restaurantName={restaurant?.name}
          tableName={resolvedTableName}
          cartCount={count}
          onOpenCart={handleOpenCart}
          isOnlineOrder={isOnlineOrder}
          loggedInCustomer={loggedInCustomer}
          onOpenAuth={() => setShowAuthModal(true)}
        />
        <div className="cm-wrap">
          <div className="cm-done">
            <div style={{ fontSize: 40 }}>{rejected ? "❌" : "✅"}</div>
            <h2 style={{ margin: "10px 0 4px", fontSize: 20 }}>
              {rejected
                ? "Order Rejected"
                : isCompleted
                ? "Order Completed"
                : "Live Order Status"}
            </h2>
            <p style={{ color: "var(--muted)", fontSize: 13, margin: "2px 0 0" }}>
              {restaurant?.name}
              {resolvedTableName ? ` · Table ${resolvedTableName}` : ""}
            </p>

            <div className="cm-done-box">
              <div>
                <strong>Order:</strong> {activeOrder.displayId}
              </div>
              <div>
                <strong>Status:</strong>{" "}
                <span style={{ color: rejected ? "#A32D2D" : "var(--g)", fontWeight: 700 }}>
                  {activeOrder.status}
                </span>
              </div>
              {activeOrder.paymentStatus && (
                <div>
                  <strong>Payment:</strong>{" "}
                  <span style={{ color: "var(--g)", fontWeight: 700 }}>
                    {activeOrder.paymentStatus}
                  </span>
                </div>
              )}
              <div>
                <strong>Total:</strong> ₹{Number(activeOrder.totalAmount || 0)}
              </div>
            </div>

            {!rejected && (
              <div className="cm-steps">
                {STATUS_STEPS.map((st, idx) => {
                  const reached = activeIdx >= idx;
                  const label = resolvedTableName && st === "Picked Up" ? "Served" : st;
                  return (
                    <div className="cm-step-col" key={st}>
                      <span className={`cm-dot ${reached ? "on" : ""}`} />
                      <span className={`cm-step-lbl ${reached ? "on" : ""}`}>{label}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <button type="button" className="cm-submit" onClick={() => setShowStatus(false)}>
              Back to Menu · Order More
            </button>

            {isFinished && (
              <button
                type="button"
                className="cm-btn-ghost"
                onClick={() => {
                  setActiveOrder(null);
                  setShowStatus(false);
                }}
              >
                Dismiss Past Order
              </button>
            )}
          </div>
          <BrandFooter />
        </div>
      </div>
    );
  }

  return (
    <div className="cm">
      <style>{css}</style>

      <TopHeader
        restaurantName={restaurant?.name || "Menu"}
        tableName={resolvedTableName}
        cartCount={count}
        onOpenCart={handleOpenCart}
        isOnlineOrder={isOnlineOrder}
        loggedInCustomer={loggedInCustomer}
        onOpenAuth={() => {
          setAuthError("");
          setShowAuthModal(true);
        }}
      />

      <div className="cm-wrap">
        {activeOrder && (
          <button type="button" className="cm-track-bar" onClick={() => setShowStatus(true)}>
            <span className="cm-track-left">
              <span
                className={`cm-track-dot ${
                  String(activeOrder.status || "").toLowerCase() === "rejected" ? "rej" : ""
                }`}
              />
              <span className="cm-track-text">
                <strong>Order {activeOrder.displayId}</strong> · Status:{" "}
                <strong>{activeOrder.status}</strong>
              </span>
            </span>
            <span className="cm-track-cta">Track Order →</span>
          </button>
        )}

        <div className="cm-bar">
          <div className="cm-bar-inner">
            <input
              className="cm-search"
              type="search"
              placeholder="Search dishes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="cm-chips">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`cm-chip ${c === category ? "on" : ""}`}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && !showCart && <div className="cm-err">{error}</div>}

        <main className="cm-list">
          {visible.length === 0 && (
            <p className="cm-empty" style={{ gridColumn: "1 / -1" }}>
              No dishes match your search.
            </p>
          )}
          {visible.map((i) => {
            const nonVeg = isNonVegItem(i);
            const dishPhoto =
              i.imageUrl ||
              galleryMap[`id:${String(i.id)}`] ||
              galleryMap[`name:${(i.name || "").trim().toLowerCase()}`] ||
              "";

            return (
              <div className="cm-item" key={i.id}>
                {dishPhoto && (
                  <img
                    src={dishPhoto}
                    alt={i.name}
                    className="cm-thumb"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                )}
                <div className="cm-info">
                  <div className="cm-cat">
                    <span className={`cm-veg ${nonVeg ? "non" : ""}`} />
                    {i.category}
                  </div>
                  <div className="cm-iname">{i.name}</div>
                  <div className="cm-price">₹{i.price}</div>
                </div>
                {qty[i.id] ? (
                  <div className="cm-step">
                    <button
                      type="button"
                      onClick={() => change(i.id, -1)}
                      aria-label={`Remove one ${i.name}`}
                    >
                      −
                    </button>
                    <span>{qty[i.id]}</span>
                    <button
                      type="button"
                      onClick={() => change(i.id, 1)}
                      aria-label={`Add one ${i.name}`}
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <button type="button" className="cm-add" onClick={() => change(i.id, 1)}>
                    Add
                  </button>
                )}
              </div>
            );
          })}
        </main>

        <BrandFooter />
      </div>

      {count > 0 && !showCart && (
        <button type="button" className="cm-cart" onClick={handleOpenCart}>
          <span>
            <small>
              {count} {count === 1 ? "item" : "items"}
            </small>
            <strong>₹{total}</strong>
          </span>
          <span>View cart →</span>
        </button>
      )}

      {showCart && (
        <div className="cm-sheet-bg" onClick={() => setShowCart(false)}>
          <form
            className="cm-sheet"
            onSubmit={handlePlaceOrder}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cm-sheet-head">
              <h3 className="cm-sheet-title">
                Your Cart ({count} {count === 1 ? "item" : "items"})
              </h3>
              <div className="cm-sheet-actions">
                {count > 0 && (
                  <button type="button" className="cm-clear-btn" onClick={() => setQty({})}>
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  className="cm-x"
                  aria-label="Close cart"
                  onClick={() => setShowCart(false)}
                >
                  ✕
                </button>
              </div>
            </div>

            {selectedItems.length === 0 ? (
              <div style={{ textAlign: "center", padding: "22px 8px" }}>
                <p style={{ color: "var(--muted)", fontSize: 14, margin: "0 0 16px" }}>
                  Your cart is empty. Add dishes from the menu to place an order.
                </p>
                <button type="button" className="cm-submit" onClick={() => setShowCart(false)}>
                  Browse Menu
                </button>
              </div>
            ) : (
              <>
                <div className="cm-summary">
                  {selectedItems.map((it) => (
                    <div className="cm-row" key={it.id}>
                      <span className="cm-row-item-name">{it.name}</span>
                      <div className="cm-row-ctrl">
                        <div className="cm-mini-step">
                          <button
                            type="button"
                            onClick={() => change(it.id, -1)}
                            aria-label={`Decrease ${it.name}`}
                          >
                            −
                          </button>
                          <span>{it.quantity}</span>
                          <button
                            type="button"
                            onClick={() => change(it.id, 1)}
                            aria-label={`Increase ${it.name}`}
                          >
                            +
                          </button>
                        </div>
                        <strong style={{ minWidth: 52, textAlign: "right" }}>
                          ₹{it.price * it.quantity}
                        </strong>
                      </div>
                    </div>
                  ))}
                  {taxRate > 0 && (
                    <div className="cm-row" style={{ color: "var(--muted)", marginTop: 6 }}>
                      <span>Est. Tax ({taxRate}%)</span>
                      <span>₹{taxAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="cm-row total">
                    <span>Total</span>
                    <span>₹{total}</span>
                  </div>
                </div>

                {isOnlineOrder && loggedInCustomer && (
                  <div className="cm-info-banner">
                    <span>
                      Logged in as <strong>{loggedInCustomer.name}</strong>
                    </span>
                    <button
                      type="button"
                      className="cm-link-btn"
                      onClick={handleCustomerLogout}
                    >
                      Switch account
                    </button>
                  </div>
                )}

                <input
                  className="cm-field"
                  placeholder="Your name *"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
                <input
                  className="cm-field"
                  type="tel"
                  placeholder="Phone number *"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required
                />
                {isOnlineOrder && (
                  <textarea
                    className="cm-field area"
                    placeholder="Delivery address *"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    required
                  />
                )}
                <input
                  className="cm-field"
                  placeholder="Cooking instructions (optional)"
                  value={customerRequest}
                  onChange={(e) => setCustomerRequest(e.target.value)}
                />

                {error && (
                  <div className="cm-err" style={{ margin: "0 0 10px" }}>
                    {error}
                  </div>
                )}

                <button type="submit" className="cm-submit" disabled={submitting}>
                  {submitting
                    ? isOnlineOrder
                      ? "Opening Payment..."
                      : "Placing order..."
                    : isOnlineOrder
                    ? loggedInCustomer
                      ? `Pay ₹${total} with Razorpay`
                      : `Login & Pay · ₹${total}`
                    : `Place Order · ₹${total}`}
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {showAuthModal && (
        <div className="cm-sheet-bg" style={{ zIndex: 60 }} onClick={() => setShowAuthModal(false)}>
          <form
            className="cm-sheet"
            onSubmit={handleAuthSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cm-sheet-head">
              <h3 className="cm-sheet-title">
                {loggedInCustomer
                  ? "Your Account"
                  : authMode === "login"
                  ? "Login to Continue"
                  : "Create Customer Account"}
              </h3>
              <button
                type="button"
                className="cm-x"
                aria-label="Close login modal"
                onClick={() => setShowAuthModal(false)}
              >
                ✕
              </button>
            </div>

            {loggedInCustomer ? (
              <div>
                <div className="cm-summary">
                  <div className="cm-row">
                    <span>Name</span>
                    <strong>{loggedInCustomer.name}</strong>
                  </div>
                  {loggedInCustomer.phone && (
                    <div className="cm-row">
                      <span>Phone</span>
                      <strong>{loggedInCustomer.phone}</strong>
                    </div>
                  )}
                  {loggedInCustomer.email && (
                    <div className="cm-row">
                      <span>Email</span>
                      <strong>{loggedInCustomer.email}</strong>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="cm-submit"
                  onClick={() => setShowAuthModal(false)}
                >
                  Continue Ordering
                </button>
                <button
                  type="button"
                  className="cm-btn-ghost"
                  onClick={() => {
                    handleCustomerLogout();
                  }}
                >
                  Logout
                </button>
              </div>
            ) : (
              <>
                <div className="cm-tabs">
                  <button
                    type="button"
                    className={`cm-tab ${authMode === "login" ? "on" : ""}`}
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                    }}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    className={`cm-tab ${authMode === "register" ? "on" : ""}`}
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                    }}
                  >
                    Sign Up
                  </button>
                </div>

                {authMode === "register" ? (
                  <>
                    <input
                      className="cm-field"
                      placeholder="Full name *"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      required
                    />
                    <input
                      className="cm-field"
                      type="tel"
                      placeholder="Phone number *"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      required
                    />
                    <input
                      className="cm-field"
                      type="email"
                      placeholder="Email (optional)"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                    />
                    <input
                      className="cm-field"
                      type="password"
                      placeholder="Password (min 4 chars) *"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      minLength={4}
                      required
                    />
                  </>
                ) : (
                  <>
                    <input
                      className="cm-field"
                      placeholder="Phone number or email *"
                      value={authIdentifier}
                      onChange={(e) => setAuthIdentifier(e.target.value)}
                      required
                    />
                    <input
                      className="cm-field"
                      type="password"
                      placeholder="Password *"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      required
                    />
                  </>
                )}

                {authError && (
                  <div className="cm-err" style={{ margin: "0 0 10px" }}>
                    {authError}
                  </div>
                )}

                <button type="submit" className="cm-submit" disabled={authLoading}>
                  {authLoading
                    ? "Please wait..."
                    : authMode === "login"
                    ? "Login & Continue"
                    : "Create Account & Continue"}
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
