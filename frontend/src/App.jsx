import React, { useState, useEffect } from "react";
import LoginScreen from "./components/LoginScreen";
import Dashboard from "./components/Dashboard";
import SuperAdminDashboard from "./components/SuperAdminDashboard";
import WhatsAppDashboard from "./components/WhatsAppDashboard";
import { LanguageProvider } from "./components/LanguageContext";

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

export default function App() {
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
      {!isAuthenticated ? (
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
