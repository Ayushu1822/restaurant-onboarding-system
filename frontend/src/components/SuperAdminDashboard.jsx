import React, { useState, useEffect, useCallback } from "react";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const ALL_MODULES = [
  "Online Orders",
  "Counter POS",
  "Tables",
  "Kitchen",
  "Menu",
  "Reports",
  "Promotions",
  "Customers",
  "Complaints",
  "Gallery",
  "Settings",
];

const getAuthToken = () =>
  localStorage.getItem("auth_token") || sessionStorage.getItem("auth_token") || "";

export default function SuperAdminDashboard({ user, onLogout }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [isError, setIsError] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setStatusMsg("");
    setIsError(false);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/v1/super-admin/users`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) {
        throw new Error(`Failed to load registered users (HTTP ${res.status})`);
      }
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setIsError(true);
      setStatusMsg(err.message || "Error loading registered users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggleModule = (targetUserId, moduleName) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.userId !== targetUserId) return u;
        const current = Array.isArray(u.allowedModules) ? u.allowedModules : [];
        const updated = current.includes(moduleName)
          ? current.filter((m) => m !== moduleName)
          : [...current, moduleName];
        return { ...u, allowedModules: updated };
      })
    );
  };

  const handleSelectAll = (targetUserId, enableAll) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.userId === targetUserId
          ? { ...u, allowedModules: enableAll ? [...ALL_MODULES] : [] }
          : u
      )
    );
  };

  const handleSaveModules = async (targetUser) => {
    setSavingId(targetUser.userId);
    setStatusMsg("");
    setIsError(false);
    try {
      const token = getAuthToken();
      const res = await fetch(
        `${API_BASE_URL}/api/v1/super-admin/users/${encodeURIComponent(
          targetUser.userId
        )}/modules`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            allowedModules: targetUser.allowedModules || [],
          }),
        }
      );
      if (!res.ok) {
        throw new Error(`Failed to update module access (HTTP ${res.status})`);
      }
      const updatedUser = await res.json();
      setUsers((prev) =>
        prev.map((u) => (u.userId === targetUser.userId ? updatedUser : u))
      );
      setIsError(false);
      setStatusMsg(
        `Saved modules for ${updatedUser.businessName || updatedUser.email}`
      );
    } catch (err) {
      setIsError(true);
      setStatusMsg(err.message || "Error saving module access");
    } finally {
      setSavingId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.businessName || "").toLowerCase().includes(q) ||
      (u.ownerName || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.phoneNumber || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Super Admin — Module Access Control
          </h1>
          <p className="text-sm text-slate-500">
            Signed in as {user?.email || "Super Admin"} • Manage allowed modules per
            registered restaurant user
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
        >
          Logout
        </button>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="text"
            placeholder="Search by restaurant name, owner, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-96 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={fetchUsers}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100 cursor-pointer"
          >
            Refresh Users ({users.length})
          </button>
        </div>

        {statusMsg && (
          <div
            className={`px-4 py-3 rounded-lg border text-sm font-medium ${
              isError
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            {statusMsg}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
            Loading registered restaurant users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
            No registered restaurant users found.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUsers.map((u) => {
              const allowed = Array.isArray(u.allowedModules)
                ? u.allowedModules
                : [];
              return (
                <div
                  key={u.userId}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-semibold text-base text-slate-900">
                        {u.businessName || "Unnamed Restaurant"}
                      </h2>
                      <p className="text-sm text-slate-500">
                        Owner: {u.ownerName || "—"} • {u.email}
                        {u.phoneNumber ? ` • ${u.phoneNumber}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectAll(u.userId, true)}
                        className="px-3 py-1.5 text-xs rounded-md border border-slate-300 hover:bg-slate-100 cursor-pointer"
                      >
                        Enable All
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectAll(u.userId, false)}
                        className="px-3 py-1.5 text-xs rounded-md border border-slate-300 hover:bg-slate-100 cursor-pointer"
                      >
                        Disable All
                      </button>
                      <button
                        type="button"
                        disabled={savingId === u.userId}
                        onClick={() => handleSaveModules(u)}
                        className="px-4 py-1.5 text-xs rounded-md bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        {savingId === u.userId ? "Saving..." : "Save Access"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                    {ALL_MODULES.map((mod) => {
                      const checked = allowed.includes(mod);
                      return (
                        <label
                          key={mod}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer select-none ${
                            checked
                              ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                              : "bg-slate-50 border-slate-200 text-slate-600"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleModule(u.userId, mod)}
                            className="rounded text-indigo-600"
                          />
                          <span>{mod}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}