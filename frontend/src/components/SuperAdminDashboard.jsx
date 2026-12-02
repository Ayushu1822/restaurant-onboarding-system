import React, { useState, useEffect, useCallback, useRef } from "react";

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

const getInitials = (name) =>
  String(name || "R")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "R";

export default function SuperAdminDashboard({ user, onLogout }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [dirtyIds, setDirtyIds] = useState({});
  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [isError, setIsError] = useState(false);

  const savedSnapshotRef = useRef({});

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
      const list = Array.isArray(data) ? data : [];
      const snap = {};
      list.forEach((u) => {
        snap[u.userId] = Array.isArray(u.allowedModules) ? [...u.allowedModules] : [];
      });
      savedSnapshotRef.current = snap;
      setUsers(list);
      setDirtyIds({});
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

  const markDirtyIfChanged = (targetUserId, nextModules) => {
    const prevSaved = savedSnapshotRef.current[targetUserId] || [];
    const sortedNext = [...nextModules].sort();
    const sortedPrev = [...prevSaved].sort();
    const isChanged =
      sortedNext.length !== sortedPrev.length ||
      sortedNext.some((val, idx) => val !== sortedPrev[idx]);

    setDirtyIds((prev) => {
      const copy = { ...prev };
      if (isChanged) copy[targetUserId] = true;
      else delete copy[targetUserId];
      return copy;
    });
  };

  const handleToggleModule = (targetUserId, moduleName) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.userId !== targetUserId) return u;
        const current = Array.isArray(u.allowedModules) ? u.allowedModules : [];
        const updated = current.includes(moduleName)
          ? current.filter((m) => m !== moduleName)
          : [...current, moduleName];
        markDirtyIfChanged(targetUserId, updated);
        return { ...u, allowedModules: updated };
      })
    );
  };

  const handleSelectAll = (targetUserId, enableAll) => {
    const updated = enableAll ? [...ALL_MODULES] : [];
    setUsers((prev) =>
      prev.map((u) =>
        u.userId === targetUserId ? { ...u, allowedModules: updated } : u
      )
    );
    markDirtyIfChanged(targetUserId, updated);
  };

  const handleResetUser = (targetUserId) => {
    const restored = [...(savedSnapshotRef.current[targetUserId] || [])];
    setUsers((prev) =>
      prev.map((u) =>
        u.userId === targetUserId ? { ...u, allowedModules: restored } : u
      )
    );
    setDirtyIds((prev) => {
      const copy = { ...prev };
      delete copy[targetUserId];
      return copy;
    });
  };

  const handleSaveModules = async (targetUser) => {
    setSavingId(targetUser.userId);
    setStatusMsg("");
    setIsError(false);
    try {
      const token = getAuthToken();
      const modulesToSave = Array.isArray(targetUser.allowedModules)
        ? targetUser.allowedModules
        : [];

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
            allowedModules: modulesToSave,
          }),
        }
      );
      if (!res.ok) {
        throw new Error(`Failed to update module access (HTTP ${res.status})`);
      }
      const updatedUser = await res.json();
      const finalModules = Array.isArray(updatedUser.allowedModules)
        ? updatedUser.allowedModules
        : modulesToSave;

      savedSnapshotRef.current[targetUser.userId] = [...finalModules];

      setUsers((prev) =>
        prev.map((u) =>
          u.userId === targetUser.userId
            ? { ...u, ...updatedUser, allowedModules: finalModules }
            : u
        )
      );
      setDirtyIds((prev) => {
        const next = { ...prev };
        delete next[targetUser.userId];
        return next;
      });
      setIsError(false);
      setStatusMsg(
        `Saved module permissions for ${updatedUser.businessName || targetUser.businessName || targetUser.email}`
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

  const totalActiveModules = users.reduce(
    (sum, u) => sum + (Array.isArray(u.allowedModules) ? u.allowedModules.length : 0),
    0
  );

  return (
    <div className="saRoot">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

        .saRoot {
          --brand: #1b7652;
          --brand-d: #10593c;
          --brand-l: #2f9468;
          --brand-tint: #d5f0e3;
          --brand-wash: #eefaf3;
          --brand-line: #8fd0b0;
          --ink: #0f172a;
          --muted: #64748b;
          --line: #e2e8f0;
          --ease: cubic-bezier(.22, .8, .3, 1);

          width: 100%;
          min-height: 100dvh;
          display: flex;
          flex-direction: column;
          align-items: stretch;
          background: linear-gradient(180deg, #edf4f1 0%, #e7efec 100%);
          color: var(--ink);
          font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
          overflow-x: hidden;
        }

        .saRoot *, .saRoot *::before, .saRoot *::after {
          box-sizing: border-box;
        }

        @keyframes saFadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes saPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, .65); }
          50% { box-shadow: 0 0 0 7px rgba(34, 197, 94, 0); }
        }

        @keyframes saShimmer {
          from { background-position: 200% 0; }
          to { background-position: -200% 0; }
        }

        /* Top Navigation Bar */
        .saTopbar {
          position: sticky;
          top: 0;
          z-index: 30;
          width: 100%;
          max-width: 100%;
          margin: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 14px 24px;
          background: rgba(255, 255, 255, 0.92);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #dbe7e1;
          box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
        }

        .saBrand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .saBrand strong {
          display: block;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--ink);
          line-height: 1.15;
        }

        .saBrand small {
          display: block;
          margin-top: 2px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--brand);
          text-transform: uppercase;
        }

        .saTopRight {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .saAdminPill {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 14px;
          border-radius: 999px;
          background: var(--brand-wash);
          border: 1.5px solid var(--brand-line);
          color: var(--brand-d);
          font-size: 12px;
          font-weight: 700;
        }

        .saLiveDot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #22c55e;
          animation: saPulse 1.8s infinite;
        }

        .saLogoutBtn {
          padding: 10px 18px;
          border: 1.5px solid #fecaca;
          border-radius: 12px;
          background: #fff;
          color: #dc2626;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: transform .22s var(--ease), background-color .22s var(--ease),
                      border-color .22s var(--ease), box-shadow .22s var(--ease), color .22s var(--ease);
        }

        .saLogoutBtn:hover {
          background: #dc2626;
          border-color: #dc2626;
          color: #fff;
          transform: translateY(-2px) scale(1.03);
          box-shadow: 0 8px 20px rgba(220, 38, 38, 0.25);
        }

        .saLogoutBtn:active {
          transform: scale(0.96);
        }

        /* Main Full-Width Container */
        .saMain {
          width: 100%;
          max-width: 100%;
          flex: 1 0 auto;
          margin: 0;
          padding: 20px 24px 44px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        /* Hero Banner */
        .saHero {
          width: 100%;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          padding: 26px 30px;
          border-radius: 26px;
          background: linear-gradient(125deg, #10593c 0%, #0d4d33 55%, #083d28 100%);
          color: #ffffff;
          box-shadow: 0 16px 34px rgba(16, 89, 60, 0.22);
          animation: saFadeUp .45s var(--ease) both;
        }

        .saRoot .saHero .saHeroHeaderBlock {
          flex: 1 1 320px;
          align-self: flex-start !important;
          margin-right: auto !important;
          text-align: left !important;
        }

        .saRoot .saHero .saHeroHeaderBlock .saHeroTitle {
          margin: 0 !important;
          font-size: 28px !important;
          font-weight: 800 !important;
          letter-spacing: 0.04em !important;
          line-height: 1.2 !important;
          color: #ffffff !important;
          text-align: left !important;
          text-transform: uppercase !important;
        }

        .saRoot .saHero .saHeroHeaderBlock .saHeroSub {
          margin: 8px 0 0 !important;
          font-size: 14px !important;
          color: rgba(255, 255, 255, 0.88) !important;
          text-align: left !important;
          max-width: 640px;
        }

        .saHeroStats {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }

        .saStatTile {
          min-width: 146px;
          padding: 14px 20px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.16);
          transition: transform .25s var(--ease), background-color .25s var(--ease), border-color .25s var(--ease);
        }

        .saStatTile:hover {
          transform: translateY(-3px) scale(1.03);
          background: rgba(255, 255, 255, 0.2);
          border-color: rgba(255, 255, 255, 0.35);
        }

        .saStatTile b {
          display: block;
          font-size: 26px;
          font-weight: 800;
          line-height: 1.1;
          color: #ffffff;
        }

        .saStatTile small {
          display: block;
          margin-top: 5px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.8);
          font-weight: 600;
        }

        /* Search & Actions Toolbar */
        .saToolbar {
          width: 100%;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          animation: saFadeUp .45s var(--ease) .06s both;
        }

        .saSearchWrap {
          position: relative;
          flex: 1 1 340px;
          max-width: 540px;
        }

        .saSearchIcon {
          position: absolute;
          left: 15px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 17px;
          color: var(--muted);
          pointer-events: none;
        }

        .saSearchInput {
          width: 100%;
          height: 46px;
          padding: 0 16px 0 42px;
          border: 2px solid #d8e5de;
          border-radius: 14px;
          background: #fff;
          color: var(--ink);
          font-family: inherit;
          font-size: 14px;
          font-weight: 600;
          outline: none;
          transition: border-color .22s var(--ease), box-shadow .22s var(--ease), transform .22s var(--ease);
        }

        .saSearchInput:hover {
          border-color: var(--brand-line);
        }

        .saSearchInput:focus {
          border-color: var(--brand);
          box-shadow: 0 0 0 4px rgba(27, 118, 82, 0.14);
          transform: scale(1.01);
        }

        .saRefreshBtn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 46px;
          padding: 0 18px;
          border: 2px solid #d8e5de;
          border-radius: 14px;
          background: #fff;
          color: var(--ink);
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: transform .22s var(--ease), border-color .22s var(--ease),
                      background-color .22s var(--ease), color .22s var(--ease), box-shadow .22s var(--ease);
        }

        .saRefreshBtn:hover {
          border-color: var(--brand);
          background: var(--brand-wash);
          color: var(--brand-d);
          transform: translateY(-2px) scale(1.02);
          box-shadow: 0 8px 18px rgba(16, 89, 60, 0.12);
        }

        .saRefreshBtn:active {
          transform: scale(0.96);
        }

        /* Status Toast Banner */
        .saBanner {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 18px;
          border-radius: 14px;
          font-size: 13px;
          font-weight: 700;
          animation: saFadeUp .3s var(--ease) both;
        }

        .saBanner.ok {
          background: #ecfdf5;
          border: 2px solid #6ee7b7;
          color: #065f46;
        }

        .saBanner.err {
          background: #fef2f2;
          border: 2px solid #fca5a5;
          color: #991b1b;
        }

        /* Restaurant User Cards */
        .saUserList {
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .saUserCard {
          width: 100%;
          background: #fff;
          border: 2px solid #dcebe3;
          border-radius: 24px;
          overflow: hidden;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
          animation: saFadeUp .45s var(--ease) both;
          transition: transform .25s var(--ease), border-color .25s var(--ease), box-shadow .25s var(--ease);
        }

        .saUserCard:hover {
          transform: translateY(-3px);
          border-color: var(--brand);
          box-shadow: 0 16px 34px rgba(16, 89, 60, 0.14);
        }

        .saUserCard.isDirty {
          border-color: #f59e0b;
          box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.14);
        }

        .saCardHeader {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 20px 24px;
          background: linear-gradient(90deg, #e5f6ed 0%, #f5fbf8 100%);
          border-bottom: 1.5px solid #d5ebe0;
        }

        .saUserIdentity {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }

        .saAvatar {
          width: 50px;
          height: 50px;
          flex: 0 0 auto;
          border-radius: 16px;
          display: grid;
          place-items: center;
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #fff;
          font-size: 16px;
          font-weight: 800;
          box-shadow: 0 6px 14px rgba(16, 89, 60, 0.25);
          transition: transform .25s var(--ease);
        }

        .saUserCard:hover .saAvatar {
          transform: scale(1.07) rotate(-2deg);
        }

        .saUserMeta h2 {
          margin: 0;
          font-size: 18px;
          font-weight: 800;
          color: var(--ink);
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .saCountBadge {
          padding: 3px 10px;
          border-radius: 999px;
          background: #fff;
          border: 1.5px solid var(--brand-line);
          color: var(--brand-d);
          font-size: 11px;
          font-weight: 700;
        }

        .saUnsavedBadge {
          padding: 3px 10px;
          border-radius: 999px;
          background: #fef3c7;
          border: 1.5px solid #fcd34d;
          color: #92400e;
          font-size: 11px;
          font-weight: 700;
        }

        .saUserMeta p {
          margin: 5px 0 0;
          font-size: 13px;
          color: #475569;
          font-weight: 500;
        }

        /* Card Action Buttons */
        .saCardActions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }

        .saBtnGhost {
          padding: 9px 14px;
          border: 1.5px solid #cbd5e1;
          border-radius: 12px;
          background: #fff;
          color: #334155;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: transform .2s var(--ease), border-color .2s var(--ease),
                      background-color .2s var(--ease), color .2s var(--ease);
        }

        .saBtnGhost:hover {
          border-color: var(--brand);
          background: var(--brand-wash);
          color: var(--brand-d);
          transform: translateY(-2px) scale(1.03);
        }

        .saBtnGhost:active {
          transform: scale(0.95);
        }

        .saBtnSave {
          padding: 10px 20px;
          border: 0;
          border-radius: 12px;
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #fff;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 6px 16px rgba(16, 89, 60, 0.28);
          transition: transform .22s var(--ease), box-shadow .22s var(--ease), filter .22s var(--ease);
        }

        .saBtnSave:hover:not(:disabled) {
          transform: translateY(-2px) scale(1.04);
          box-shadow: 0 12px 24px rgba(16, 89, 60, 0.36);
          filter: brightness(1.05);
        }

        .saBtnSave:active:not(:disabled) {
          transform: scale(0.96);
        }

        .saBtnSave:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        /* Module Toggle Chips Grid */
        .saModulesGrid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
          gap: 10px;
          padding: 20px 24px;
        }

        .saModuleChip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 11px 14px;
          border-radius: 14px;
          border: 1.5px solid #e2e8f0;
          background: #f8fafc;
          color: #475569;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          user-select: none;
          transition: transform .22s var(--ease), border-color .22s var(--ease),
                      background-color .22s var(--ease), color .22s var(--ease), box-shadow .22s var(--ease);
        }

        .saModuleChip:hover {
          transform: translateY(-2px) scale(1.03);
          border-color: var(--brand-line);
          background: #f2fbf6;
          color: var(--brand-d);
          box-shadow: 0 6px 14px rgba(16, 89, 60, 0.1);
        }

        .saModuleChip:active {
          transform: scale(0.96);
        }

        .saModuleChip.isEnabled {
          background: var(--brand-wash);
          border-color: var(--brand);
          color: var(--brand-d);
          box-shadow: 0 3px 10px rgba(27, 118, 82, 0.12);
        }

        .saModuleChip.isEnabled:hover {
          background: var(--brand-tint);
          border-color: var(--brand-d);
          box-shadow: 0 8px 18px rgba(27, 118, 82, 0.2);
        }

        .saModuleChip input {
          position: absolute;
          opacity: 0;
          pointer-events: none;
        }

        /* Animated Switch Pill inside each Module Chip */
        .saSwitch {
          position: relative;
          width: 36px;
          height: 20px;
          flex: 0 0 auto;
          border-radius: 999px;
          background: #cbd5e1;
          transition: background-color .25s var(--ease);
        }

        .saSwitch::after {
          content: "";
          position: absolute;
          top: 2px;
          left: 2px;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #fff;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
          transition: transform .25s var(--ease);
        }

        .saModuleChip.isEnabled .saSwitch {
          background: var(--brand);
        }

        .saModuleChip.isEnabled .saSwitch::after {
          transform: translateX(16px);
        }

        /* Loading Skeleton & Empty State */
        .saSkeleton {
          height: 170px;
          border-radius: 24px;
          background: linear-gradient(90deg, #e2ece7 25%, #f4faf7 37%, #e2ece7 63%);
          background-size: 400% 100%;
          animation: saShimmer 1.4s linear infinite;
        }

        .saEmpty {
          padding: 48px 24px;
          text-align: center;
          background: #fff;
          border: 2px dashed var(--brand-line);
          border-radius: 24px;
          color: var(--muted);
          font-size: 15px;
          font-weight: 700;
        }

        /* Responsive Rules */
        @media (max-width: 768px) {
          .saTopbar {
            padding: 12px 16px;
          }
          .saAdminPill {
            display: none;
          }
          .saMain {
            padding: 16px 14px 36px;
          }
          .saHero {
            padding: 20px;
            border-radius: 20px;
          }
          .saRoot .saHero .saHeroHeaderBlock .saHeroTitle {
            font-size: 22px !important;
          }
          .saHeroStats {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr 1fr;
          }
          .saStatTile {
            min-width: 0;
          }
          .saCardHeader {
            padding: 16px;
          }
          .saCardActions {
            width: 100%;
          }
          .saCardActions button {
            flex: 1 1 auto;
            text-align: center;
          }
          .saModulesGrid {
            grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
            padding: 16px;
          }
        }
      `}</style>

      {/* Top Navigation Bar */}
      <header className="saTopbar">
        <div className="saBrand">
          <svg
            aria-hidden="true"
            width="38"
            height="38"
            viewBox="0 0 48 48"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M39.41 16.82A17 17 0 1 1 28.4 7.58"
              stroke="#1f2937"
              strokeWidth="5"
            />
            <path
              d="M15.5 25.5L22.5 32.5L36 13.5"
              stroke="#e8590c"
              strokeWidth="5"
            />
          </svg>
          <div>
            <strong>Orders24</strong>
            <small>Super Admin Console</small>
          </div>
        </div>

        <div className="saTopRight">
          <span className="saAdminPill">
            <i className="saLiveDot" />
            {user?.email || "ayush.chaturvedi@aadviktechie.in"}
          </span>
          <button type="button" onClick={onLogout} className="saLogoutBtn">
            Logout
          </button>
        </div>
      </header>

      <main className="saMain">
        {/* Hero Overview Banner */}
        <section className="saHero">
          <div className="saHeroHeaderBlock">
            <h1 className="saHeroTitle" style={{ color: "#ffffff", textAlign: "left" }}>
              MODULE ACCESS CONTROL
            </h1>
            <p className="saHeroSub" style={{ textAlign: "left" }}>
              Enable or restrict dashboard modules for each registered restaurant
              account in real time.
            </p>
          </div>

          <div className="saHeroStats">
            <div className="saStatTile">
              <b>{users.length}</b>
              <small>Registered Restaurants</small>
            </div>
            <div className="saStatTile">
              <b>{ALL_MODULES.length}</b>
              <small>Total Modules</small>
            </div>
            <div className="saStatTile">
              <b>{totalActiveModules}</b>
              <small>Active Permissions</small>
            </div>
          </div>
        </section>

        {/* Search & Refresh Toolbar */}
        <div className="saToolbar">
          <div className="saSearchWrap">
            <span className="saSearchIcon">⌕</span>
            <input
              type="text"
              className="saSearchInput"
              placeholder="Search by restaurant name, owner, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="button" onClick={fetchUsers} className="saRefreshBtn">
            ↻ Refresh Users ({users.length})
          </button>
        </div>

        {/* Feedback Banner */}
        {statusMsg && (
          <div className={`saBanner ${isError ? "err" : "ok"}`} role="status">
            <span>
              {isError ? "⚠️ " : "✅ "}
              {statusMsg}
            </span>
          </div>
        )}

        {/* Restaurant List */}
        {loading ? (
          <div className="saUserList">
            <div className="saSkeleton" />
            <div className="saSkeleton" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="saEmpty">No registered restaurant users found.</div>
        ) : (
          <div className="saUserList">
            {filteredUsers.map((u, idx) => {
              const allowed = Array.isArray(u.allowedModules)
                ? u.allowedModules
                : [];
              const isDirty = Boolean(dirtyIds[u.userId]);
              return (
                <article
                  key={u.userId}
                  className={`saUserCard${isDirty ? " isDirty" : ""}`}
                  style={{ animationDelay: `${Math.min(idx, 8) * 50}ms` }}
                >
                  <div className="saCardHeader">
                    <div className="saUserIdentity">
                      <span className="saAvatar">
                        {getInitials(u.businessName || u.ownerName)}
                      </span>
                      <div className="saUserMeta">
                        <h2>
                          {u.businessName || "Unnamed Restaurant"}
                          <span className="saCountBadge">
                            {allowed.length} / {ALL_MODULES.length} modules
                          </span>
                          {isDirty && (
                            <span className="saUnsavedBadge">Unsaved changes</span>
                          )}
                        </h2>
                        <p>
                          Owner: <strong>{u.ownerName || "—"}</strong> •{" "}
                          {u.email}
                          {u.phoneNumber ? ` • ${u.phoneNumber}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="saCardActions">
                      <button
                        type="button"
                        className="saBtnGhost"
                        onClick={() => handleSelectAll(u.userId, true)}
                      >
                        Enable All
                      </button>
                      <button
                        type="button"
                        className="saBtnGhost"
                        onClick={() => handleSelectAll(u.userId, false)}
                      >
                        Disable All
                      </button>
                      {isDirty && (
                        <button
                          type="button"
                          className="saBtnGhost"
                          onClick={() => handleResetUser(u.userId)}
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="saBtnSave"
                        disabled={savingId === u.userId}
                        onClick={() => handleSaveModules(u)}
                      >
                        {savingId === u.userId ? "Saving..." : "Save Access"}
                      </button>
                    </div>
                  </div>

                  <div className="saModulesGrid">
                    {ALL_MODULES.map((mod) => {
                      const checked = allowed.includes(mod);
                      return (
                        <label
                          key={mod}
                          className={`saModuleChip${checked ? " isEnabled" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleModule(u.userId, mod)}
                          />
                          <span>{mod}</span>
                          <span className="saSwitch" aria-hidden="true" />
                        </label>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}