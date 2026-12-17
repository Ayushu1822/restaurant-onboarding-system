import React, { useState, useEffect } from "react";
import LoginScreen from "./components/LoginScreen";
import Dashboard from "./components/Dashboard";
import SuperAdminDashboard from "./components/SuperAdminDashboard";
import WhatsAppDashboard from "./components/WhatsAppDashboard";
import PublicStorefront from "./components/PublicStorefront";
import { LanguageProvider } from "./components/LanguageContext";

const ROOT_DOMAIN = (import.meta.env?.VITE_ROOT_DOMAIN || "")
  .trim()
  .toLowerCase();
const RESERVED_SUBDOMAINS = new Set(["www", "app", "admin", "api", "portal"]);

const getStoredAuthItem = (key) =>
  localStorage.getItem(key) || sessionStorage.getItem(key) || "";

const parseStoredModules = () => {
  const raw = getStoredAuthItem("allowed_modules");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

// Detects either /menu/<slug>?table=T1 or <slug>.<VITE_ROOT_DOMAIN>?table=T1
const getPublicMenuRoute = () => {
  const pathname = window.location.pathname || "/";
  const params = new URLSearchParams(window.location.search);
  const tableName = (params.get("table") || "").trim();

  // 1. Path-based QR route: /menu/<slug>
  const pathMatch = pathname.match(/^\/menu\/([^/?#]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    return {
      slug: decodeURIComponent(pathMatch[1]).trim().toLowerCase(),
      tableName,
    };
  }

  // 2. Optional subdomain QR route: <slug>.<VITE_ROOT_DOMAIN>
  if (ROOT_DOMAIN) {
    const host = (window.location.hostname || "").toLowerCase();
    const suffix = `.${ROOT_DOMAIN}`;
    if (host.endsWith(suffix)) {
      const sub = host.slice(0, -suffix.length);
      if (sub && !sub.includes(".") && !RESERVED_SUBDOMAINS.has(sub)) {
        return { slug: sub, tableName };
      }
    }
  }

  return null;
};

export default function App() {
  const [publicRoute, setPublicRoute] = useState(() => getPublicMenuRoute());

  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    Boolean(getStoredAuthItem("auth_token"))
  );

  const [user, setUser] = useState(() => {
    const email =
      getStoredAuthItem("userEmail") || getStoredAuthItem("user_email") || "";
    const role = getStoredAuthItem("user_role") || "RESTAURANT_USER";
    const allowedModules = parseStoredModules();
    return email || role ? { email, role, allowedModules } : null;
  });

  useEffect(() => {
    const onPopState = () => setPublicRoute(getPublicMenuRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const token = getStoredAuthItem("auth_token");
    if (token) {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLoginSuccess = (loginData = {}) => {
    const role =
      loginData.role ||
      loginData.user?.role ||
      getStoredAuthItem("user_role") ||
      "RESTAURANT_USER";
    const email =
      loginData.email ||
      loginData.user?.email ||
      getStoredAuthItem("userEmail") ||
      getStoredAuthItem("user_email") ||
      "";
    const allowedModules = Array.isArray(loginData.allowedModules)
      ? loginData.allowedModules
      : Array.isArray(loginData.user?.allowedModules)
      ? loginData.user.allowedModules
      : user?.allowedModules ?? parseStoredModules();

    setUser({ email, role, allowedModules });
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    [
      "auth_token",
      "user_role",
      "allowed_modules",
      "user_email",
      "userEmail",
    ].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <LanguageProvider>
      {publicRoute ? (
        <PublicStorefront
          slug={publicRoute.slug}
          tableName={publicRoute.tableName}
        />
      ) : !isAuthenticated ? (
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      ) : user?.role === "SUPER_ADMIN" ? (
        <SuperAdminDashboard user={user} onLogout={handleLogout} />
      ) : user?.role === "WHATSAPP_ADMIN" ? (
        <WhatsAppDashboard user={user} onLogout={handleLogout} />
      ) : (
        <Dashboard user={user} onLogout={handleLogout} />
      )}
    </LanguageProvider>
  );
}
