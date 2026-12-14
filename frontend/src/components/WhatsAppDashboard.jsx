import React, { useState, useEffect, useCallback } from "react";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const WA_API = `${API_BASE_URL}/api/wa`;

const TABS = [
  { id: "inbox", label: "Inbox & Chat", shortLabel: "Inbox", icon: "inbox" },
  { id: "contacts", label: "Contacts", shortLabel: "Contacts", icon: "contacts" },
  { id: "templates", label: "Templates", shortLabel: "Templates", icon: "templates" },
  { id: "rules", label: "Automation Rules", shortLabel: "Rules", icon: "rules" },
  { id: "settings", label: "Webhook & Settings", shortLabel: "Settings", icon: "settings" },
];

function BrandLogo() {
  return (
    <svg
      aria-hidden="true"
      width="34"
      height="34"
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
  );
}

function NavIcon({ type }) {
  const paths = {
    inbox: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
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
    rules: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />,
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l-.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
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

function extractReplyText(rule) {
  if (!rule) return "";
  if (typeof rule.reply_text === "string" && rule.reply_text.trim()) {
    return rule.reply_text;
  }
  const raw = rule.reply_payload ?? rule.reply_payload_json;
  if (!raw) return "";
  if (typeof raw === "object") {
    return String(raw.text || "");
  }
  try {
    const parsed = JSON.parse(String(raw));
    return typeof parsed?.text === "string" ? parsed.text : String(raw);
  } catch {
    return String(raw);
  }
}

function getAutoPriority(triggerType, existingRules, editingId = null) {
  if (triggerType === "DEFAULT") return 999;
  const defaultRule = existingRules.find(
    (r) =>
      r.id !== editingId &&
      String(r.trigger_type || "").toUpperCase() === "DEFAULT"
  );
  const ceiling = defaultRule ? Number(defaultRule.priority) || 100 : 100;
  if (triggerType === "EXACT") return Math.max(1, Math.min(5, ceiling - 2));
  return Math.max(1, Math.min(10, ceiling - 1));
}

const EMPTY_RULE_FORM = {
  name: "",
  triggerType: "CONTAINS",
  triggerValue: "",
  replyText: "",
  handoffAction: "NONE",
  enabled: true,
};

export default function WhatsAppDashboard({ user, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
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

  const [editingRuleId, setEditingRuleId] = useState(null);
  const [ruleForm, setRuleForm] = useState(EMPTY_RULE_FORM);

  const adminEmail =
    user?.email ||
    localStorage.getItem("user_email") ||
    sessionStorage.getItem("user_email") ||
    "novio4794@gmail.com";

  const fetchConversations = useCallback(async (query = "", { silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }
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
      if (!silent) {
        setError(err.message || "Unable to load conversations.");
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  const fetchMessages = useCallback(async (conversationId, { silent = false } = {}) => {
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
      if (!silent) {
        setError(err.message || "Unable to load messages.");
      }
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

  // Auto-sync conversations & active thread every 3.5s while on Inbox tab
  useEffect(() => {
    if (activeTab !== "inbox") return;
    const intervalId = setInterval(() => {
      if (document.hidden) return;
      fetchConversations(searchQuery, { silent: true });
      if (selectedConv?.id) {
        fetchMessages(selectedConv.id, { silent: true });
      }
    }, 3500);
    return () => clearInterval(intervalId);
  }, [activeTab, selectedConv?.id, searchQuery, fetchConversations, fetchMessages]);

  const handleSelectTab = (tabId) => {
    setNotice("");
    setError("");
    setActiveTab(tabId);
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
      setNotice("Message sent to WhatsApp.");
      await fetchMessages(selectedConv.id, { silent: true });
      await fetchConversations(searchQuery, { silent: true });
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
      await fetchConversations(searchQuery, { silent: true });
    } catch (err) {
      setError(err.message || "Failed to update bot mode.");
    }
  };

  const startEditingRule = (rule) => {
    setError("");
    setNotice("");
    setEditingRuleId(rule.id);
    setRuleForm({
      name: rule.name || "",
      triggerType: String(rule.trigger_type || "CONTAINS").toUpperCase(),
      triggerValue: rule.trigger_value || "",
      replyText: extractReplyText(rule),
      handoffAction: String(rule.handoff_action || "NONE").toUpperCase(),
      enabled: rule.enabled !== false,
    });
  };

  const cancelEditingRule = () => {
    setEditingRuleId(null);
    setRuleForm(EMPTY_RULE_FORM);
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!ruleForm.name.trim() || !ruleForm.replyText.trim()) return;
    setError("");
    setNotice("");
    const isEditing = Boolean(editingRuleId);
    const existingRule = isEditing
      ? rules.find((r) => r.id === editingRuleId)
      : null;
    const priorityToUse =
      existingRule && existingRule.priority != null
        ? Number(existingRule.priority)
        : getAutoPriority(ruleForm.triggerType, rules, editingRuleId);

    const payload = {
      name: ruleForm.name.trim(),
      priority: priorityToUse,
      triggerType: ruleForm.triggerType,
      triggerValue:
        ruleForm.triggerType === "DEFAULT" ? "" : ruleForm.triggerValue.trim(),
      replyText: ruleForm.replyText.trim(),
      handoffAction: ruleForm.handoffAction,
      enabled: ruleForm.enabled,
    };

    try {
      const url = isEditing
        ? `${WA_API}/rules/${editingRuleId}`
        : `${WA_API}/rules`;
      const method = isEditing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(
          `${isEditing ? "Update" : "Create"} rule failed (HTTP ${res.status})`
        );
      }
      setEditingRuleId(null);
      setRuleForm(EMPTY_RULE_FORM);
      setNotice(
        isEditing ? "Automation rule updated." : "Automation rule created."
      );
      await fetchRules();
    } catch (err) {
      setError(err.message || "Failed to save automation rule.");
    }
  };

  const handleDeleteRule = async (ruleId) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch(`${WA_API}/rules/${ruleId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(`Delete rule failed (HTTP ${res.status})`);
      }
      if (editingRuleId === ruleId) {
        cancelEditingRule();
      }
      setNotice("Automation rule deleted.");
      await fetchRules();
    } catch (err) {
      setError(err.message || "Failed to delete automation rule.");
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

        @keyframes waPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, .65); }
          50% { box-shadow: 0 0 0 7px rgba(34, 197, 94, 0); }
        }

        .waTopbar {
          position: relative;
          z-index: 35;
          width: 100%;
          height: 62px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 20px;
          background: rgba(255, 255, 255, 0.96);
          border-bottom: 1.5px solid #dcebe3;
        }

        .waBrandLeft {
          display: flex;
          align-items: center;
          gap: 10px;
          text-align: left;
        }

        .waBrandText {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
        }

        .waBrandText strong {
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--ink);
          line-height: 1.15;
          text-align: left;
        }

        .waBrandText small {
          margin-top: 2px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--brand);
          text-transform: uppercase;
          text-align: left;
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
          padding: 6px 13px;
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
          padding: 8px 14px;
          border: 1.5px solid #fecaca;
          border-radius: 10px;
          background: #fff;
          color: #dc2626;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }

        .waLogoutBtn:hover {
          background: #dc2626;
          border-color: #dc2626;
          color: #fff;
        }

        .waShell {
          flex: 1;
          min-height: 0;
          width: 100%;
          display: flex;
          overflow: hidden;
        }

        .waSidebar {
          width: 66px;
          flex-shrink: 0;
          background: #ffffff;
          border-right: 1.5px solid #dcebe3;
          display: flex;
          flex-direction: column;
          padding: 12px 10px;
          gap: 8px;
          transition: width .22s var(--ease);
          overflow-y: auto;
        }

        .waSidebar.isOpen {
          width: 232px;
        }

        .waHamburgerBtn {
          width: 100%;
          height: 40px;
          border-radius: 11px;
          border: 1.5px solid #d8e5de;
          background: #f8fcfa;
          color: var(--ink);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          padding: 0 12px;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .waSidebar.isOpen .waHamburgerBtn {
          justify-content: flex-start;
        }

        .waHamburgerBtn:hover {
          border-color: var(--brand);
          background: var(--brand-wash);
          color: var(--brand-d);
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
          justify-content: center;
          gap: 11px;
          padding: 10px 11px;
          border-radius: 11px;
          border: 1.5px solid transparent;
          background: transparent;
          color: #475569;
          font-family: inherit;
          font-size: 13px;
          font-weight: 700;
          text-align: left;
          cursor: pointer;
        }

        .waSidebar.isOpen .waNavItem {
          justify-content: flex-start;
        }

        .waNavItem:hover {
          background: var(--brand-wash);
          color: var(--brand-d);
          border-color: var(--brand-line);
        }

        .waNavItem.isActive {
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #ffffff;
          border-color: var(--brand-d);
        }

        .waNavLabel {
          display: none;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .waSidebar.isOpen .waNavLabel {
          display: inline;
        }

        .waContentArea {
          flex: 1;
          min-width: 0;
          width: 100%;
          height: 100%;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 14px 18px 20px;
          display: flex;
          flex-direction: column;
          align-items: stretch;
          text-align: left;
          gap: 12px;
        }

        .waContentArea.isInboxMode {
          overflow: hidden;
        }

        .waHeroFull {
          width: 100%;
          flex-shrink: 0;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 12px 18px;
          border-radius: 16px;
          background: linear-gradient(125deg, #10593c 0%, #083d28 100%);
          color: #ffffff;
          text-align: left;
        }

        .waHeroText {
          text-align: left;
        }

        .waHeroFull h1 {
          margin: 0;
          font-size: 18px;
          font-weight: 800;
          color: #ffffff;
          text-transform: uppercase;
          text-align: left;
        }

        .waStatsRow {
          display: flex;
          gap: 10px;
        }

        .waStatBox {
          min-width: 90px;
          padding: 6px 12px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.14);
          text-align: center;
        }

        .waStatBox b {
          display: block;
          font-size: 16px;
          line-height: 1.1;
        }

        .waStatBox small {
          font-size: 11px;
          opacity: 0.85;
        }

        .waBanner {
          width: 100%;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 14px;
          border-radius: 12px;
          font-size: 12.5px;
          font-weight: 700;
          text-align: left;
        }

        .waBanner.ok {
          background: #ecfdf5;
          border: 1.5px solid #6ee7b7;
          color: #065f46;
        }

        .waBanner.err {
          background: #fef2f2;
          border: 1.5px solid #fca5a5;
          color: #991b1b;
        }

        .waInboxFull {
          flex: 1;
          min-height: 0;
          width: 100%;
          height: 100%;
          display: grid;
          grid-template-columns: 320px 1fr;
          background: #ffffff;
          border: 1.5px solid #dcebe3;
          border-radius: 16px;
          overflow: hidden;
          text-align: left;
        }

        .waConvSidebar {
          border-right: 1.5px solid #dcebe3;
          background: #f8fcfa;
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        .waSearchForm {
          padding: 10px;
          border-bottom: 1px solid #e2ece7;
          display: flex;
          gap: 6px;
        }

        .waInput {
          flex: 1;
          height: 36px;
          padding: 0 11px;
          border: 1.5px solid #d8e5de;
          border-radius: 9px;
          background: #ffffff;
          color: var(--ink);
          font-family: inherit;
          font-size: 12.5px;
          outline: none;
        }

        .waInput:focus {
          border-color: var(--brand);
        }

        .waConvList {
          flex: 1;
          overflow-y: auto;
        }

        .waConvItem {
          padding: 10px 12px;
          border-bottom: 1px solid #eef4f0;
          cursor: pointer;
          text-align: left;
        }

        .waConvItem:hover {
          background: var(--brand-wash);
        }

        .waConvItem.isSelected {
          background: var(--brand-tint);
          border-left: 3px solid var(--brand);
        }

        .waChatPane {
          display: flex;
          flex-direction: column;
          background: #eef5f1;
          min-width: 0;
          min-height: 0;
          text-align: left;
        }

        .waChatHeader {
          flex-shrink: 0;
          background: #ffffff;
          padding: 10px 16px;
          border-bottom: 1px solid #dcebe3;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          text-align: left;
        }

        .waMessagesBox {
          flex: 1;
          min-height: 0;
          padding: 14px 16px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .waBubble {
          max-width: 72%;
          padding: 8px 12px;
          border-radius: 12px;
          font-size: 13px;
          text-align: left;
        }

        .waBubble.inbound {
          align-self: flex-start;
          background: #ffffff;
          border: 1px solid #dcebe3;
        }

        .waBubble.outbound {
          align-self: flex-end;
          background: var(--brand-tint);
          border: 1px solid var(--brand-line);
        }

        .waComposer {
          flex-shrink: 0;
          background: #ffffff;
          padding: 10px 14px;
          border-top: 1px solid #dcebe3;
          display: flex;
          gap: 8px;
        }

        .waCardFull {
          width: 100%;
          background: #ffffff;
          border: 1.5px solid #dcebe3;
          border-radius: 18px;
          padding: 16px 18px;
          text-align: left;
        }

        .waCardHead {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 10px;
          text-align: left;
        }

        .waCardTitle {
          margin: 0;
          font-size: 14.5px;
          font-weight: 800;
          color: var(--ink);
          text-align: left;
        }

        .waBtnPrimary {
          height: 36px;
          padding: 0 16px;
          border: 0;
          border-radius: 9px;
          background: linear-gradient(135deg, var(--brand-l), var(--brand-d));
          color: #ffffff;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .waBtnSecondary {
          height: 33px;
          padding: 0 11px;
          border: 1.5px solid #cbd5e1;
          border-radius: 9px;
          background: #ffffff;
          color: #334155;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .waBtnDanger {
          height: 33px;
          padding: 0 11px;
          border: 1.5px solid #fecaca;
          border-radius: 9px;
          background: #fff5f5;
          color: #dc2626;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .waFormGrid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 10px;
          margin-top: 8px;
        }

        .waTableWrap {
          width: 100%;
          overflow-x: auto;
        }

        .waTable {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
          text-align: left;
        }

        .waTable th {
          text-align: left;
          padding: 8px 12px;
          border-bottom: 1.5px solid #dcebe3;
          background: #f4faf7;
          color: var(--brand-d);
        }

        .waTable td {
          text-align: left;
          padding: 8px 12px;
          border-bottom: 1px solid #eef3f0;
          vertical-align: top;
        }

        .waMobileBottomNav {
          display: none;
        }

        @media (max-width: 780px) {
          .waTopbar {
            height: 56px;
            padding: 6px 14px;
          }
          .waBrandText strong {
            font-size: 16px;
          }
          .waBrandText small {
            font-size: 10px;
          }
          .waAdminPill {
            display: none;
          }
          .waLogoutBtn {
            padding: 6px 11px;
            font-size: 12px;
          }
          .waSidebar {
            display: none;
          }
          .waContentArea {
            padding: 10px 10px 72px;
            gap: 8px;
          }
          .waContentArea.isInboxMode {
            overflow-y: auto;
          }
          .waHeroFull {
            padding: 10px 12px;
            border-radius: 14px;
            flex-direction: column;
            align-items: flex-start;
          }
          .waHeroFull h1 {
            font-size: 16px;
          }
          .waStatsRow {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 6px;
          }
          .waStatBox {
            min-width: 0;
            padding: 6px 8px;
          }
          .waStatBox b {
            font-size: 14px;
          }
          .waInboxFull {
            flex: none;
            grid-template-columns: 1fr;
            height: calc(100vh - 210px);
            min-height: 360px;
            border-radius: 14px;
          }
          .waConvSidebar {
            border-right: 0;
            border-bottom: 1.5px solid #dcebe3;
            max-height: 130px;
          }
          .waChatHeader {
            flex-wrap: wrap;
            padding: 8px 12px;
          }
          .waMessagesBox {
            min-height: 0;
            max-height: none;
            padding: 10px 12px;
          }
          .waBubble {
            max-width: 86%;
          }
          .waCardFull {
            padding: 12px;
            border-radius: 14px;
          }
          .waMobileBottomNav {
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            position: fixed;
            left: 0;
            right: 0;
            bottom: 0;
            z-index: 40;
            height: 60px;
            background: rgba(255, 255, 255, 0.98);
            border-top: 1.5px solid #dcebe3;
            box-shadow: 0 -6px 20px rgba(15, 23, 42, 0.08);
          }
          .waMobileTabBtn {
            border: 0;
            background: transparent;
            color: #475569;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            font-family: inherit;
            font-size: 10px;
            font-weight: 700;
            padding: 4px 2px;
            cursor: pointer;
          }
          .waMobileTabBtn.isActive {
            color: var(--brand-d);
            background: var(--brand-wash);
            border-top: 2.5px solid var(--brand);
          }
        }
      `}</style>

      <header className="waTopbar">
        <div className="waBrandLeft">
          <BrandLogo />
          <div className="waBrandText">
            <strong>Orders24</strong>
            <small>WhatsApp Cloud Admin</small>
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
        <aside
          className={`waSidebar${sidebarOpen ? " isOpen" : ""}`}
          aria-label="WhatsApp Navigation"
        >
          <button
            type="button"
            className="waHamburgerBtn"
            aria-label={
              sidebarOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((prev) => !prev)}
          >
            <span aria-hidden="true" style={{ fontSize: "16px", lineHeight: 1 }}>
              ☰
            </span>
            {sidebarOpen && <span>Menu</span>}
          </button>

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
        </aside>

        <main
          className={`waContentArea${activeTab === "inbox" ? " isInboxMode" : ""}`}
        >
          <section className="waHeroFull">
            <div className="waHeroText">
              <h1>{currentTabMeta.label}</h1>
            </div>
            <div className="waStatsRow">
              <div className="waStatBox">
                <b>{conversations.length}</b>
                <small>Chats</small>
              </div>
              <div className="waStatBox">
                <b>{rules.length}</b>
                <small>Rules</small>
              </div>
              <div className="waStatBox">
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

          {loading && (
            <div
              className="waCardFull"
              style={{ fontSize: "12.5px", color: "#475569" }}
            >
              Loading…
            </div>
          )}

          {!loading && activeTab === "inbox" && (
            <div className="waInboxFull">
              <aside className="waConvSidebar">
                <form className="waSearchForm" onSubmit={handleSearchSubmit}>
                  <input
                    type="text"
                    className="waInput"
                    placeholder="Search..."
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
                        padding: "12px",
                        fontSize: "12px",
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
                          <div style={{ fontWeight: 700, fontSize: "13px" }}>
                            {conv.display_name || conv.phone_e164 || conv.wa_id}
                          </div>
                          <div
                            style={{
                              fontSize: "11.5px",
                              color: "#64748b",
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
                        <div style={{ fontWeight: 800, fontSize: "13.5px" }}>
                          {selectedConv.display_name || selectedConv.phone_e164}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                          {selectedConv.phone_e164 || selectedConv.wa_id} · Bot:{" "}
                          <strong>{selectedConv.bot_mode}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="waBtnSecondary"
                        onClick={handleToggleBotMode}
                      >
                        {selectedConv.bot_mode === "ACTIVE"
                          ? "Pause Bot"
                          : "Resume Bot"}
                      </button>
                    </div>

                    <div className="waMessagesBox">
                      {messages.map((m) => {
                        const isOut = m.direction === "OUTBOUND";
                        return (
                          <div
                            key={m.id}
                            className={`waBubble ${isOut ? "outbound" : "inbound"}`}
                          >
                            <div>{m.text_body}</div>
                            <div
                              style={{
                                fontSize: "10.5px",
                                color: "#64748b",
                                marginTop: "4px",
                              }}
                            >
                              {formatTime(m.created_at)}
                              {isOut && m.status ? ` · ${m.status}` : ""}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form className="waComposer" onSubmit={handleSendMessage}>
                      <input
                        type="text"
                        className="waInput"
                        placeholder="Type a WhatsApp reply..."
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
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#64748b",
                      fontSize: "13px",
                    }}
                  >
                    Select a conversation to start chatting.
                  </div>
                )}
              </section>
            </div>
          )}

          {!loading && activeTab === "contacts" && (
            <div className="waCardFull">
              <div className="waCardHead">
                <h2 className="waCardTitle">Contacts</h2>
                <button
                  type="button"
                  className="waBtnSecondary"
                  onClick={fetchContacts}
                >
                  Refresh
                </button>
              </div>
              <div className="waTableWrap">
                <table className="waTable">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Opt-in</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.map((c) => (
                      <tr key={c.id}>
                        <td>{c.display_name || "—"}</td>
                        <td>{c.phone_e164 || c.wa_id}</td>
                        <td>{c.opt_in_status || "—"}</td>
                        <td>{formatTime(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && activeTab === "templates" && (
            <div className="waCardFull">
              <div className="waCardHead">
                <h2 className="waCardTitle">Message Templates</h2>
                <button
                  type="button"
                  className="waBtnSecondary"
                  onClick={fetchTemplates}
                >
                  Refresh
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
                    {templates.map((t) => (
                      <tr key={t.id}>
                        <td>{t.name}</td>
                        <td>{t.language}</td>
                        <td>{t.category}</td>
                        <td>{t.status}</td>
                        <td>{formatTime(t.last_synced_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && activeTab === "rules" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="waCardFull">
                <div className="waCardHead">
                  <h2 className="waCardTitle">
                    {editingRuleId ? "Edit Automation Rule" : "Create Automation Rule"}
                  </h2>
                  {editingRuleId && (
                    <button
                      type="button"
                      className="waBtnSecondary"
                      onClick={cancelEditingRule}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
                <form className="waFormGrid" onSubmit={handleSaveRule}>
                  <input
                    type="text"
                    className="waInput"
                    placeholder="Rule name"
                    value={ruleForm.name}
                    onChange={(e) =>
                      setRuleForm((p) => ({ ...p, name: e.target.value }))
                    }
                  />
                  <select
                    className="waInput"
                    value={ruleForm.triggerType}
                    onChange={(e) =>
                      setRuleForm((p) => ({
                        ...p,
                        triggerType: e.target.value,
                        triggerValue:
                          e.target.value === "DEFAULT" ? "" : p.triggerValue,
                      }))
                    }
                  >
                    <option value="CONTAINS">CONTAINS</option>
                    <option value="EXACT">EXACT</option>
                    <option value="DEFAULT">DEFAULT</option>
                  </select>
                  <input
                    type="text"
                    className="waInput"
                    placeholder={
                      ruleForm.triggerType === "DEFAULT"
                        ? "No keyword needed (fallback)"
                        : "Trigger keyword (e.g. menu)"
                    }
                    disabled={ruleForm.triggerType === "DEFAULT"}
                    value={ruleForm.triggerValue}
                    onChange={(e) =>
                      setRuleForm((p) => ({ ...p, triggerValue: e.target.value }))
                    }
                  />
                  <input
                    type="text"
                    className="waInput"
                    placeholder="Auto-reply message"
                    value={ruleForm.replyText}
                    onChange={(e) =>
                      setRuleForm((p) => ({ ...p, replyText: e.target.value }))
                    }
                  />
                  <select
                    className="waInput"
                    value={ruleForm.handoffAction}
                    onChange={(e) =>
                      setRuleForm((p) => ({
                        ...p,
                        handoffAction: e.target.value,
                      }))
                    }
                  >
                    <option value="NONE">NONE</option>
                    <option value="PAUSE_BOT">PAUSE_BOT</option>
                  </select>
                  <select
                    className="waInput"
                    value={ruleForm.enabled ? "true" : "false"}
                    onChange={(e) =>
                      setRuleForm((p) => ({
                        ...p,
                        enabled: e.target.value === "true",
                      }))
                    }
                  >
                    <option value="true">Enabled</option>
                    <option value="false">Disabled</option>
                  </select>
                  <button type="submit" className="waBtnPrimary">
                    {editingRuleId ? "Update Rule" : "Save Rule"}
                  </button>
                </form>
              </div>

              <div className="waCardFull">
                <div className="waCardHead">
                  <h2 className="waCardTitle">Saved Rules in Database</h2>
                  <button
                    type="button"
                    className="waBtnSecondary"
                    onClick={fetchRules}
                  >
                    Refresh
                  </button>
                </div>
                <div className="waTableWrap">
                  <table className="waTable">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Keyword / Trigger</th>
                        <th>Reply Message</th>
                        <th>Handoff</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.name}</strong>
                          </td>
                          <td>
                            {r.trigger_type}: {r.trigger_value || "(any fallback)"}
                          </td>
                          <td>{extractReplyText(r) || "—"}</td>
                          <td>{r.handoff_action}</td>
                          <td>{r.enabled ? "Active" : "Disabled"}</td>
                          <td>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="waBtnSecondary"
                                onClick={() => startEditingRule(r)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="waBtnDanger"
                                onClick={() => handleDeleteRule(r.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {!loading && activeTab === "settings" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="waCardFull">
                <div className="waCardHead">
                  <h2 className="waCardTitle">Recent Webhook Events</h2>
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
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Received</th>
                        <th>Processed</th>
                        <th>Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settingsData.recentEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td>{ev.processing_status}</td>
                          <td>{ev.attempts}</td>
                          <td>{formatTime(ev.received_at)}</td>
                          <td>{formatTime(ev.processed_at)}</td>
                          <td>{ev.last_error || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <nav className="waMobileBottomNav" aria-label="Mobile WhatsApp Navigation">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`waMobileTabBtn${isActive ? " isActive" : ""}`}
              onClick={() => handleSelectTab(tab.id)}
            >
              <NavIcon type={tab.icon} />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
