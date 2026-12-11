import React, { useState, useEffect, useCallback } from "react";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const WA_API = `${API_BASE_URL}/api/wa`;

const TABS = [
  { id: "inbox", label: "Inbox & Chat", icon: "inbox" },
  { id: "contacts", label: "Contacts", icon: "contacts" },
  { id: "templates", label: "Templates", icon: "templates" },
  { id: "rules", label: "Automation Rules", icon: "rules" },
  { id: "settings", label: "Webhook & Settings", icon: "settings" },
];

function NavIcon({ type }) {
  const paths = {
    inbox: (
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    ),
    contacts: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    templates: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </>
    ),
    rules: (
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06-.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[type]}
    </svg>
  );
}

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

export default function WhatsAppDashboard({ user, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState("");
  const [contacts, setContacts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [rules, setRules] = useState([]);
  const [settingsData, setSettingsData] = useState({
    settings: [],
    recentEvents: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [newRule, setNewRule] = useState({
    name: "",
    priority: 10,
    triggerType: "CONTAINS",
    triggerValue: "",
    replyText: "",
    handoffAction: "NONE",
  });

  const adminEmail =
    user?.email ||
    localStorage.getItem("user_email") ||
    sessionStorage.getItem("user_email") ||
    "novio4794@gmail.com";

  const fetchConversations = useCallback(async (query = "") => {
    setLoading(true);
    setError("");
    try {
      const url = query.trim()
        ? `${WA_API}/conversations?q=${encodeURIComponent(query.trim())}`
        : `${WA_API}/conversations`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Conversations request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setConversations(list);
      setSelectedConv((prev) => {
        if (!list.length) return null;
        if (!prev) return list[0];
        return list.find((c) => c.id === prev.id) || list[0];
      });
    } catch (err) {
      setError(err.message || "Unable to load conversations.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMessages = useCallback(async (conversationId) => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    try {
      const res = await fetch(
        `${WA_API}/conversations/${conversationId}/messages`
      );
      if (!res.ok) {
        throw new Error(`Messages request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load messages.");
    }
  }, []);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${WA_API}/contacts`);
      if (!res.ok) {
        throw new Error(`Contacts request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setContacts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load contacts.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${WA_API}/templates`);
      if (!res.ok) {
        throw new Error(`Templates request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setTemplates(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${WA_API}/rules`);
      if (!res.ok) {
        throw new Error(`Rules request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setRules(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load automation rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSettingsStatus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${WA_API}/settings/status`);
      if (!res.ok) {
        throw new Error(`Settings request failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setSettingsData({
        settings: Array.isArray(data?.settings) ? data.settings : [],
        recentEvents: Array.isArray(data?.recentEvents) ? data.recentEvents : [],
      });
    } catch (err) {
      setError(err.message || "Unable to load webhook settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "inbox") fetchConversations(searchQuery);
    else if (activeTab === "contacts") fetchContacts();
    else if (activeTab === "templates") fetchTemplates();
    else if (activeTab === "rules") fetchRules();
    else if (activeTab === "settings") fetchSettingsStatus();
  }, [
    activeTab,
    fetchConversations,
    fetchContacts,
    fetchTemplates,
    fetchRules,
    fetchSettingsStatus,
  ]);

  useEffect(() => {
    if (activeTab === "inbox" && selectedConv?.id) {
      fetchMessages(selectedConv.id);
    }
  }, [activeTab, selectedConv, fetchMessages]);

  const handleSelectTab = (tabId) => {
    setNotice("");
    setError("");
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchConversations(searchQuery);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!selectedConv?.id || !draftText.trim()) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `${WA_API}/conversations/${selectedConv.id}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "text", text: draftText.trim() }),
        }
      );
      if (!res.ok) {
        throw new Error(`Send message failed (HTTP ${res.status})`);
      }
      setDraftText("");
      setNotice("Outbound message queued.");
      await fetchMessages(selectedConv.id);
      await fetchConversations(searchQuery);
    } catch (err) {
      setError(err.message || "Failed to send message.");
    }
  };

  const handleToggleBotMode = async () => {
    if (!selectedConv?.id) return;
    const nextMode = selectedConv.bot_mode === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `${WA_API}/conversations/${selectedConv.id}/bot-mode`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ botMode: nextMode }),
        }
      );
      if (!res.ok) {
        throw new Error(`Bot mode update failed (HTTP ${res.status})`);
      }
      setSelectedConv((prev) =>
        prev ? { ...prev, bot_mode: nextMode } : prev
      );
      setNotice(`Bot mode updated to ${nextMode}.`);
      await fetchConversations(searchQuery);
    } catch (err) {
      setError(err.message || "Failed to update bot mode.");
    }
  };

  const handleCreateRule = async (e) => {
    e.preventDefault();
    if (!newRule.name.trim() || !newRule.replyText.trim()) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(`${WA_API}/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newRule.name.trim(),
          priority: Number(newRule.priority) || 100,
          triggerType: newRule.triggerType,
          triggerValue: newRule.triggerValue.trim(),
          replyText: newRule.replyText.trim(),
          handoffAction: newRule.handoffAction,
        }),
      });
      if (!res.ok) {
        throw new Error(`Create rule failed (HTTP ${res.status})`);
      }
      setNewRule({
        name: "",
        priority: 10,
        triggerType: "CONTAINS",
        triggerValue: "",
        replyText: "",
        handoffAction: "NONE",
      });
      setNotice("Automation rule created.");
      await fetchRules();
    } catch (err) {
      setError(err.message || "Failed to create automation rule.");
    }
  };

  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="waRoot">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

        .waRoot {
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

          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          background: linear-gradient(180deg, #edf4f1 0%, #e7efec 100%);
          color: var(--ink);
          font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
          box-sizing: border-box;
        }

        .waRoot *, .waRoot *::before, .waRoot *::after {
          box-sizing: border-box;
        }

        @keyframes waFadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes waPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, .65); }
          50% { box-shadow: 0 0 0 7px rgba(34, 197, 94, 0); }
        }

        @keyframes waShimmer {
          from { background-position: 200% 0; }
          to { background-position: -200% 0; }
        }

        .waTopbar {
          position: relative;
          z-index: 35;
          width: 100%;
          height: 68px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 10px 22px;
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(10px);
          border-bottom: 1.5px solid #dcebe3;
        }

        .waTopLeft {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .waCollapseBtn {
          width: 38px;
          height: 38px;
          border-radius: 11px;
          border: 1.5px solid #d8e5de;
          background: #fff;
          color: var(--ink);
          display: grid;
          place-items: center;
          cursor: pointer;
          font-size: 16px;
          font-weight: 700;
          transition: transform .2s var(--ease), border-color .2s var(--ease),
                      background-color .2s var(--ease), color .2s var(--ease);
        }

        .waCollapseBtn:hover {
          border-color: var(--brand);
          background: var(--brand-wash);
          color: var(--brand-d);
          transform: scale(1.04);
        }

        .waMobileMenuBtn {
          display: none;
          width: 38px;
          height: 38px;
          border-radius: 11px;
          border: 1.5px solid #d8e5de;
          background: #fff;
          color: var(--ink);
          place-items: center;
          cursor: pointer;
          font-size: 18px;
          font-weight: 700;
        }

        .waBrand {
          display: flex;
          align-items: center;
          gap: 11px;
        }

        .waBrand strong {
          display: block;
          font-size: 17px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--ink);
          line-height: 1.15;
        }

        .waBrand small {
          display: block;
          margin-top: 2px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--brand);
          text-transform: uppercase;
        }

        .waTopRight {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .waAdminPill {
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

        .waLiveDot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #22c55e;
          animation: waPulse 1.8s infinite;
        }

        .waLogoutBtn {
          padding: 9px 16px;
          border: 1.5px solid #fecaca;
          border-radius: 12px;
          background: #fff;
          color: #dc2626;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: transform .2s var(--ease), background-color .2s var(--ease),
                      border-color .2s var(--ease), color .2s var(--ease);
        }

        .waLogoutBtn:hover {
          background: #dc2626;
          border-color: #dc2626;
          color: #fff;
          transform: translateY(-1px);
        }

        .waShell {
          flex: 1;
          min-height: 0;
          width: 100%;
          display: flex;
          overflow: hidden;
          position: relative;
        }

        .waSidebar {
          width: 252px;
          flex-shrink: 0;
          background: #ffffff;
          border-right: 1.5px solid #dcebe3;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 16px 12px;
          transition: width .25s var(--ease), transform .25s var(--ease);
          overflow-y: auto;
          z-index: 25;
        }

        .waSidebar.isCollapsed {
          width: 76px;
          padding: 16px 10px;
        }

        .waNavSectionLabel {
          padding: 0 10px 8px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted);
          white-space: nowrap;
          overflow: hidden;
        }

        .waSidebar.isCollapsed .waNavSectionLabel {
          text-align: center;
          padding: 0 0 8px;
        }

        .waNavList {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .waNavItem {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          border-radius: 14px;
          border: 1.5px solid transparent;
          background: transparent;
          color: #475569;
          font-family: inherit;
          font-size: 13.5px;
          font-weight: 700;
          text-align: left;
          cursor: pointer;
          transition: transform .2s var(--ease), background-color .2s var(--ease),
                      border-color .2s var(--ease), color .2s var(--ease);
        }

        .waSidebar.isCollapsed .waNavItem {
          justify-content: center;
          padding: 12px;
        }

        .waNavItem:hover {
          background: var(--brand-wash);
          color: var(--brand-d);
          border-color: var(--brand-line);
          transform: translateX(2px);
        }

        .waNavItem.isActive {
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #ffffff;
          border-color: var(--brand-d);
          box-shadow: 0 8px 18px rgba(16, 89, 60, 0.24);
        }

        .waNavLabel {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .waSidebar.isCollapsed .waNavLabel {
          display: none;
        }

        .waSidebarFooter {
          margin-top: 16px;
          padding: 12px;
          border-radius: 14px;
          background: #f4faf7;
          border: 1px solid #d5ebe0;
          font-size: 11.5px;
          color: #475569;
          word-break: break-all;
        }

        .waSidebar.isCollapsed .waSidebarFooter {
          display: none;
        }

        .waContentArea {
          flex: 1;
          min-width: 0;
          height: 100%;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 20px 24px 40px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .waHero {
          width: 100%;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
          padding: 24px 28px;
          border-radius: 24px;
          background: linear-gradient(125deg, #10593c 0%, #0d4d33 55%, #083d28 100%);
          color: #ffffff;
          box-shadow: 0 16px 34px rgba(16, 89, 60, 0.2);
          animation: waFadeUp .4s var(--ease) both;
        }

        .waHeroTitle {
          margin: 0;
          font-size: 25px;
          font-weight: 800;
          letter-spacing: 0.03em;
          line-height: 1.2;
          color: #ffffff;
          text-transform: uppercase;
        }

        .waHeroSub {
          margin: 6px 0 0;
          font-size: 13.5px;
          color: rgba(255, 255, 255, 0.88);
        }

        .waHeroStats {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }

        .waStatTile {
          min-width: 132px;
          padding: 12px 18px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.16);
          transition: transform .22s var(--ease), background-color .22s var(--ease);
        }

        .waStatTile:hover {
          transform: translateY(-2px);
          background: rgba(255, 255, 255, 0.18);
        }

        .waStatTile b {
          display: block;
          font-size: 23px;
          font-weight: 800;
          line-height: 1.1;
          color: #ffffff;
        }

        .waStatTile small {
          display: block;
          margin-top: 4px;
          font-size: 11.5px;
          color: rgba(255, 255, 255, 0.82);
          font-weight: 600;
        }

        .waBanner {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 13px 18px;
          border-radius: 14px;
          font-size: 13px;
          font-weight: 700;
        }

        .waBanner.ok {
          background: #ecfdf5;
          border: 2px solid #6ee7b7;
          color: #065f46;
        }

        .waBanner.err {
          background: #fef2f2;
          border: 2px solid #fca5a5;
          color: #991b1b;
        }

        .waCard {
          width: 100%;
          background: #ffffff;
          border: 2px solid #dcebe3;
          border-radius: 22px;
          padding: 20px 22px;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
          animation: waFadeUp .35s var(--ease) both;
        }

        .waInboxGrid {
          width: 100%;
          display: grid;
          grid-template-columns: 340px 1fr;
          min-height: 540px;
          background: #ffffff;
          border: 2px solid #dcebe3;
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
        }

        .waConvSidebar {
          border-right: 1.5px solid #dcebe3;
          background: #f8fcfa;
          display: flex;
          flex-direction: column;
        }

        .waSearchForm {
          padding: 12px;
          border-bottom: 1.5px solid #e2ece7;
          display: flex;
          gap: 8px;
        }

        .waInput {
          flex: 1;
          height: 40px;
          padding: 0 12px;
          border: 1.5px solid #d8e5de;
          border-radius: 11px;
          background: #ffffff;
          color: var(--ink);
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          outline: none;
        }

        .waInput:focus {
          border-color: var(--brand);
          box-shadow: 0 0 0 3px rgba(27, 118, 82, 0.12);
        }

        .waConvList {
          flex: 1;
          overflow-y: auto;
        }

        .waConvItem {
          padding: 13px 15px;
          border-bottom: 1px solid #eef4f0;
          cursor: pointer;
          transition: background-color .18s var(--ease);
        }

        .waConvItem:hover {
          background: var(--brand-wash);
        }

        .waConvItem.isSelected {
          background: var(--brand-tint);
          border-left: 4px solid var(--brand);
        }

        .waChatPane {
          display: flex;
          flex-direction: column;
          background: #eef5f1;
          min-width: 0;
        }

        .waChatHeader {
          background: #ffffff;
          padding: 13px 18px;
          border-bottom: 1.5px solid #dcebe3;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }

        .waMessagesBox {
          flex: 1;
          padding: 16px 18px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
          max-height: 410px;
        }

        .waBubble {
          max-width: 72%;
          padding: 10px 14px;
          border-radius: 14px;
          font-size: 13.5px;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
        }

        .waBubble.inbound {
          align-self: flex-start;
          background: #ffffff;
          color: var(--ink);
          border: 1px solid #dcebe3;
        }

        .waBubble.outbound {
          align-self: flex-end;
          background: var(--brand-tint);
          color: #064e3b;
          border: 1px solid var(--brand-line);
        }

        .waComposer {
          background: #ffffff;
          padding: 12px 16px;
          border-top: 1.5px solid #dcebe3;
          display: flex;
          gap: 10px;
        }

        .waBtnPrimary {
          height: 40px;
          padding: 0 18px;
          border: 0;
          border-radius: 11px;
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #ffffff;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .waBtnSecondary {
          height: 36px;
          padding: 0 13px;
          border: 1.5px solid #cbd5e1;
          border-radius: 10px;
          background: #ffffff;
          color: #334155;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .waBtnSecondary:hover {
          border-color: var(--brand);
          background: var(--brand-wash);
          color: var(--brand-d);
        }

        .waFormGrid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
          gap: 10px;
          margin-top: 12px;
        }

        .waTableWrap {
          width: 100%;
          overflow-x: auto;
        }

        .waTable {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .waTable th {
          text-align: left;
          padding: 10px 12px;
          border-bottom: 2px solid #dcebe3;
          background: #f4faf7;
          color: var(--brand-d);
          font-weight: 800;
        }

        .waTable td {
          padding: 10px 12px;
          border-bottom: 1px solid #eef3f0;
          vertical-align: top;
        }

        .waSkeleton {
          height: 150px;
          border-radius: 22px;
          background: linear-gradient(90deg, #e2ece7 25%, #f4faf7 37%, #e2ece7 63%);
          background-size: 400% 100%;
          animation: waShimmer 1.4s linear infinite;
        }

        .waBackdrop {
          display: none;
        }

        @media (max-width: 900px) {
          .waInboxGrid {
            grid-template-columns: 1fr;
          }
          .waConvSidebar {
            border-right: 0;
            border-bottom: 1.5px solid #dcebe3;
            max-height: 240px;
          }
        }

        @media (max-width: 768px) {
          .waCollapseBtn {
            display: none;
          }
          .waMobileMenuBtn {
            display: grid;
          }
          .waAdminPill {
            display: none;
          }
          .waSidebar {
            position: fixed;
            top: 68px;
            left: 0;
            bottom: 0;
            width: 256px !important;
            padding: 16px 12px !important;
            transform: translateX(-100%);
            box-shadow: 12px 0 32px rgba(15, 23, 42, 0.18);
          }
          .waSidebar .waNavLabel {
            display: inline !important;
          }
          .waSidebar .waSidebarFooter {
            display: block !important;
          }
          .waSidebar.isMobileOpen {
            transform: translateX(0);
          }
          .waBackdrop.isOpen {
            display: block;
            position: fixed;
            inset: 68px 0 0;
            background: rgba(15, 23, 42, 0.35);
            z-index: 20;
          }
          .waContentArea {
            padding: 16px 14px 36px;
          }
          .waHero {
            padding: 18px;
            border-radius: 18px;
          }
          .waHeroTitle {
            font-size: 20px;
          }
        }
      `}</style>

      <header className="waTopbar">
        <div className="waTopLeft">
          <button
            type="button"
            className="waMobileMenuBtn"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            ☰
          </button>
          <button
            type="button"
            className="waCollapseBtn"
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            {sidebarOpen ? "◧" : "◨"}
          </button>

          <div className="waBrand">
            <svg
              aria-hidden="true"
              width="36"
              height="36"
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
              <small>WhatsApp Cloud Admin</small>
            </div>
          </div>
        </div>

        <div className="waTopRight">
          <span className="waAdminPill">
            <i className="waLiveDot" />
            {adminEmail}
          </span>
          {typeof onLogout === "function" && (
            <button type="button" onClick={onLogout} className="waLogoutBtn">
              Logout
            </button>
          )}
        </div>
      </header>

      <div className="waShell">
        <div
          className={`waBackdrop${mobileNavOpen ? " isOpen" : ""}`}
          onClick={() => setMobileNavOpen(false)}
        />

        <aside
          className={`waSidebar${!sidebarOpen ? " isCollapsed" : ""}${
            mobileNavOpen ? " isMobileOpen" : ""
          }`}
          aria-label="WhatsApp Navigation"
        >
          <div>
            <div className="waNavSectionLabel">
              {sidebarOpen ? "WhatsApp Modules" : "WA"}
            </div>
            <nav className="waNavList">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    title={tab.label}
                    className={`waNavItem${isActive ? " isActive" : ""}`}
                    onClick={() => handleSelectTab(tab.id)}
                  >
                    <NavIcon type={tab.icon} />
                    <span className="waNavLabel">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="waSidebarFooter">
            <strong>Endpoint:</strong>
            <div>{WA_API}</div>
          </div>
        </aside>

        <main className="waContentArea">
          <section className="waHero">
            <div>
              <h1 className="waHeroTitle">{currentTabMeta.label}</h1>
              <p className="waHeroSub">
                Manage Orders24 WhatsApp conversations, contacts, approved
                templates, bot rules, and webhooks.
              </p>
            </div>

            <div className="waHeroStats">
              <div className="waStatTile">
                <b>{conversations.length}</b>
                <small>Chats</small>
              </div>
              <div className="waStatTile">
                <b>{rules.length}</b>
                <small>Rules</small>
              </div>
              <div className="waStatTile">
                <b>{templates.length}</b>
                <small>Templates</small>
              </div>
            </div>
          </section>

          {error && (
            <div className="waBanner err" role="alert">
              <span>⚠️ {error}</span>
              <button
                type="button"
                className="waBtnSecondary"
                onClick={() => setError("")}
              >
                Dismiss
              </button>
            </div>
          )}

          {notice && (
            <div className="waBanner ok" role="status">
              <span>✅ {notice}</span>
            </div>
          )}

          {loading ? (
            <div className="waSkeleton" />
          ) : activeTab === "inbox" ? (
            <div className="waInboxGrid">
              <aside className="waConvSidebar">
                <form className="waSearchForm" onSubmit={handleSearchSubmit}>
                  <input
                    type="text"
                    className="waInput"
                    placeholder="Search name or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button type="submit" className="waBtnSecondary">
                    Find
                  </button>
                </form>
                <div className="waConvList">
                  {conversations.length === 0 ? (
                    <p
                      style={{
                        padding: "16px",
                        fontSize: "13px",
                        color: "#64748b",
                      }}
                    >
                      No conversations found.
                    </p>
                  ) : (
                    conversations.map((conv) => {
                      const isSelected = selectedConv?.id === conv.id;
                      return (
                        <div
                          key={conv.id}
                          className={`waConvItem${
                            isSelected ? " isSelected" : ""
                          }`}
                          onClick={() => setSelectedConv(conv)}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "8px",
                            }}
                          >
                            <strong style={{ fontSize: "13.5px" }}>
                              {conv.display_name || conv.phone_e164 || conv.wa_id}
                            </strong>
                            <span
                              style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: "#10593c",
                              }}
                            >
                              {conv.bot_mode || "ACTIVE"}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              color: "#475569",
                              marginTop: "2px",
                            }}
                          >
                            {conv.phone_e164 || conv.wa_id}
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              color: "#64748b",
                              marginTop: "5px",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {conv.last_preview || "No messages yet"}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>

              <section className="waChatPane">
                {selectedConv ? (
                  <>
                    <div className="waChatHeader">
                      <div>
                        <strong>
                          {selectedConv.display_name || selectedConv.wa_id}
                        </strong>
                        <div style={{ fontSize: "12px", color: "#64748b" }}>
                          {selectedConv.phone_e164} • State:{" "}
                          {selectedConv.state || "OPEN"}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="waBtnSecondary"
                          onClick={handleToggleBotMode}
                        >
                          Bot: {selectedConv.bot_mode || "ACTIVE"}
                        </button>
                        <button
                          type="button"
                          className="waBtnSecondary"
                          onClick={() => fetchMessages(selectedConv.id)}
                        >
                          Refresh
                        </button>
                      </div>
                    </div>

                    <div className="waMessagesBox">
                      {messages.length === 0 ? (
                        <p style={{ fontSize: "13px", color: "#475569" }}>
                          No messages in this conversation yet.
                        </p>
                      ) : (
                        messages.map((msg) => {
                          const isInbound = msg.direction === "INBOUND";
                          return (
                            <div
                              key={msg.id}
                              className={`waBubble ${
                                isInbound ? "inbound" : "outbound"
                              }`}
                            >
                              <div>
                                {msg.text_body ||
                                  `[${msg.message_type || "message"}]`}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#64748b",
                                  marginTop: "4px",
                                }}
                              >
                                {msg.direction} • {msg.status || "RECEIVED"} •{" "}
                                {formatTime(msg.created_at)}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form className="waComposer" onSubmit={handleSendMessage}>
                      <input
                        type="text"
                        className="waInput"
                        placeholder="Type a reply message..."
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                      />
                      <button type="submit" className="waBtnPrimary">
                        Send
                      </button>
                    </form>
                  </>
                ) : (
                  <div
                    style={{
                      padding: "24px",
                      fontSize: "14px",
                      color: "#475569",
                    }}
                  >
                    Select a conversation on the left to view and send messages.
                  </div>
                )}
              </section>
            </div>
          ) : activeTab === "contacts" ? (
            <div className="waCard">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "12px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                  WhatsApp Contacts ({contacts.length})
                </h2>
                <button
                  type="button"
                  className="waBtnSecondary"
                  onClick={fetchContacts}
                >
                  Reload
                </button>
              </div>
              <div className="waTableWrap">
                <table className="waTable">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone (E.164)</th>
                      <th>WA ID</th>
                      <th>Opt-In Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ color: "#64748b" }}>
                          No contacts synced yet.
                        </td>
                      </tr>
                    ) : (
                      contacts.map((c) => (
                        <tr key={c.id}>
                          <td>{c.display_name || "—"}</td>
                          <td>{c.phone_e164 || "—"}</td>
                          <td>{c.wa_id}</td>
                          <td>{c.opt_in_status || "OPTED_IN"}</td>
                          <td>{formatTime(c.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeTab === "templates" ? (
            <div className="waCard">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "12px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                  Message Templates ({templates.length})
                </h2>
                <button
                  type="button"
                  className="waBtnSecondary"
                  onClick={fetchTemplates}
                >
                  Reload
                </button>
              </div>
              <div className="waTableWrap">
                <table className="waTable">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Language</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Last Synced</th>
                    </tr>
                  </thead>
                  <tbody>
                    {templates.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ color: "#64748b" }}>
                          No message templates synced yet.
                        </td>
                      </tr>
                    ) : (
                      templates.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <strong>{t.name}</strong>
                          </td>
                          <td>{t.language}</td>
                          <td>{t.category}</td>
                          <td>{t.status}</td>
                          <td>{formatTime(t.last_synced_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeTab === "rules" ? (
            <>
              <div className="waCard">
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                  Create Auto-Reply Rule
                </h2>
                <form onSubmit={handleCreateRule}>
                  <div className="waFormGrid">
                    <input
                      type="text"
                      className="waInput"
                      placeholder="Rule name (e.g. Menu Inquiry)"
                      value={newRule.name}
                      onChange={(e) =>
                        setNewRule({ ...newRule, name: e.target.value })
                      }
                      required
                    />
                    <input
                      type="number"
                      className="waInput"
                      placeholder="Priority"
                      value={newRule.priority}
                      onChange={(e) =>
                        setNewRule({ ...newRule, priority: e.target.value })
                      }
                    />
                    <select
                      className="waInput"
                      value={newRule.triggerType}
                      onChange={(e) =>
                        setNewRule({ ...newRule, triggerType: e.target.value })
                      }
                    >
                      <option value="CONTAINS">CONTAINS</option>
                      <option value="EXACT">EXACT</option>
                      <option value="DEFAULT">DEFAULT</option>
                    </select>
                    <input
                      type="text"
                      className="waInput"
                      placeholder="Trigger keyword"
                      value={newRule.triggerValue}
                      onChange={(e) =>
                        setNewRule({ ...newRule, triggerValue: e.target.value })
                      }
                    />
                    <select
                      className="waInput"
                      value={newRule.handoffAction}
                      onChange={(e) =>
                        setNewRule({
                          ...newRule,
                          handoffAction: e.target.value,
                        })
                      }
                    >
                      <option value="NONE">NONE</option>
                      <option value="PAUSE_BOT">PAUSE_BOT</option>
                    </select>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      marginTop: "10px",
                    }}
                  >
                    <input
                      type="text"
                      className="waInput"
                      placeholder="Auto-reply message text..."
                      value={newRule.replyText}
                      onChange={(e) =>
                        setNewRule({ ...newRule, replyText: e.target.value })
                      }
                      required
                    />
                    <button type="submit" className="waBtnPrimary">
                      Save Rule
                    </button>
                  </div>
                </form>
              </div>

              <div className="waCard">
                <h2
                  style={{
                    margin: "0 0 12px",
                    fontSize: "16px",
                    fontWeight: 800,
                  }}
                >
                  Active Rules ({rules.length})
                </h2>
                <div className="waTableWrap">
                  <table className="waTable">
                    <thead>
                      <tr>
                        <th>Priority</th>
                        <th>Name</th>
                        <th>Trigger</th>
                        <th>Reply Payload</th>
                        <th>Handoff</th>
                        <th>Enabled</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rules.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ color: "#64748b" }}>
                            No automation rules configured yet.
                          </td>
                        </tr>
                      ) : (
                        rules.map((r) => (
                          <tr key={r.id}>
                            <td>{r.priority}</td>
                            <td>
                              <strong>{r.name}</strong>
                            </td>
                            <td>
                              {r.trigger_type}: {r.trigger_value || "*"}
                            </td>
                            <td>{r.reply_payload}</td>
                            <td>{r.handoff_action || "NONE"}</td>
                            <td>{String(r.enabled)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="waCard">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "12px",
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                    Non-Secret App Settings
                  </h2>
                  <button
                    type="button"
                    className="waBtnSecondary"
                    onClick={fetchSettingsStatus}
                  >
                    Refresh
                  </button>
                </div>
                <div className="waTableWrap">
                  <table className="waTable">
                    <thead>
                      <tr>
                        <th>Setting Key</th>
                        <th>Value</th>
                        <th>Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settingsData.settings.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ color: "#64748b" }}>
                            No non-secret settings found.
                          </td>
                        </tr>
                      ) : (
                        settingsData.settings.map((s, idx) => (
                          <tr key={s.setting_key || idx}>
                            <td>
                              <strong>{s.setting_key}</strong>
                            </td>
                            <td>{s.nonsecret_value}</td>
                            <td>{formatTime(s.updated_at)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="waCard">
                <h2
                  style={{
                    margin: "0 0 12px",
                    fontSize: "16px",
                    fontWeight: 800,
                  }}
                >
                  Recent Webhook Events ({settingsData.recentEvents.length})
                </h2>
                <div className="waTableWrap">
                  <table className="waTable">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Received</th>
                        <th>Processed</th>
                        <th>Last Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settingsData.recentEvents.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ color: "#64748b" }}>
                            No recent webhook events recorded.
                          </td>
                        </tr>
                      ) : (
                        settingsData.recentEvents.map((ev, idx) => (
                          <tr key={ev.id || idx}>
                            <td>
                              <strong>{ev.processing_status}</strong>
                            </td>
                            <td>{ev.attempts}</td>
                            <td>{formatTime(ev.received_at)}</td>
                            <td>{formatTime(ev.processed_at)}</td>
                            <td>{ev.last_error || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
