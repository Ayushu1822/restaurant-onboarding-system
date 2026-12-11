import React, { useState, useEffect, useCallback } from "react";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const WA_API = `${API_BASE_URL}/api/wa`;

const TABS = [
  { id: "inbox", label: "Inbox & Chat" },
  { id: "contacts", label: "Contacts" },
  { id: "templates", label: "Templates" },
  { id: "rules", label: "Automation Rules" },
  { id: "settings", label: "Webhook & Settings" },
];

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f4f6f9",
    color: "#111827",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    display: "flex",
    flexDirection: "column",
  },
  header: {
    background: "#0b1f17",
    color: "#ffffff",
    padding: "14px 24px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    flexWrap: "wrap",
    borderBottom: "3px solid #25d366",
  },
  brandWrap: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  brandBadge: {
    background: "#25d366",
    color: "#0b1f17",
    fontWeight: 700,
    fontSize: "12px",
    padding: "4px 8px",
    borderRadius: "6px",
    letterSpacing: "0.04em",
  },
  title: {
    margin: 0,
    fontSize: "18px",
    fontWeight: 700,
  },
  subtitle: {
    margin: "2px 0 0",
    fontSize: "12px",
    color: "#bbf7d0",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
  },
  userChip: {
    fontSize: "12px",
    background: "rgba(255,255,255,0.1)",
    padding: "6px 10px",
    borderRadius: "6px",
  },
  logoutBtn: {
    background: "#ef4444",
    color: "#ffffff",
    border: "none",
    padding: "8px 14px",
    borderRadius: "6px",
    fontWeight: 600,
    fontSize: "13px",
    cursor: "pointer",
  },
  navBar: {
    background: "#ffffff",
    borderBottom: "1px solid #e5e7eb",
    padding: "0 24px",
    display: "flex",
    gap: "8px",
    overflowX: "auto",
  },
  tabBtn: (active) => ({
    padding: "12px 16px",
    border: "none",
    borderBottom: active ? "3px solid #16a34a" : "3px solid transparent",
    background: "transparent",
    color: active ? "#15803d" : "#4b5563",
    fontWeight: active ? 700 : 500,
    fontSize: "14px",
    cursor: "pointer",
    whiteSpace: "nowrap",
  }),
  main: {
    flex: 1,
    padding: "20px 24px",
    maxWidth: "1360px",
    width: "100%",
    margin: "0 auto",
    boxSizing: "border-box",
  },
  bannerError: {
    background: "#fef2f2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    padding: "10px 14px",
    borderRadius: "8px",
    marginBottom: "16px",
    fontSize: "13px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bannerNotice: {
    background: "#f0fdf4",
    color: "#166534",
    border: "1px solid #bbf7d0",
    padding: "10px 14px",
    borderRadius: "8px",
    marginBottom: "16px",
    fontSize: "13px",
  },
  inboxGrid: {
    display: "grid",
    gridTemplateColumns: "340px 1fr",
    gap: "16px",
    minHeight: "560px",
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    overflow: "hidden",
  },
  sidebar: {
    borderRight: "1px solid #e5e7eb",
    display: "flex",
    flexDirection: "column",
    background: "#fafafa",
  },
  searchBox: {
    padding: "12px",
    borderBottom: "1px solid #e5e7eb",
    display: "flex",
    gap: "8px",
  },
  input: {
    flex: 1,
    padding: "8px 10px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "13px",
    background: "#ffffff",
  },
  convList: {
    overflowY: "auto",
    flex: 1,
  },
  convItem: (selected) => ({
    padding: "12px 14px",
    borderBottom: "1px solid #f3f4f6",
    background: selected ? "#dcfce7" : "#ffffff",
    cursor: "pointer",
  }),
  chatPane: {
    display: "flex",
    flexDirection: "column",
    background: "#efeae2",
  },
  chatHeader: {
    background: "#ffffff",
    padding: "12px 16px",
    borderBottom: "1px solid #e5e7eb",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
  },
  messagesBox: {
    flex: 1,
    padding: "16px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    maxHeight: "420px",
  },
  bubble: (inbound) => ({
    maxWidth: "72%",
    alignSelf: inbound ? "flex-start" : "flex-end",
    background: inbound ? "#ffffff" : "#dcfce7",
    color: "#111827",
    padding: "10px 12px",
    borderRadius: "10px",
    boxShadow: "0 1px 1px rgba(0,0,0,0.06)",
    fontSize: "14px",
  }),
  composer: {
    background: "#ffffff",
    padding: "12px 16px",
    borderTop: "1px solid #e5e7eb",
    display: "flex",
    gap: "8px",
  },
  primaryBtn: {
    background: "#16a34a",
    color: "#ffffff",
    border: "none",
    padding: "8px 14px",
    borderRadius: "6px",
    fontWeight: 600,
    fontSize: "13px",
    cursor: "pointer",
  },
  secondaryBtn: {
    background: "#ffffff",
    color: "#111827",
    border: "1px solid #d1d5db",
    padding: "7px 12px",
    borderRadius: "6px",
    fontWeight: 600,
    fontSize: "12px",
    cursor: "pointer",
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    padding: "18px",
    marginBottom: "16px",
  },
  tableWrap: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
  },
  th: {
    textAlign: "left",
    padding: "10px 12px",
    borderBottom: "2px solid #e5e7eb",
    color: "#374151",
    background: "#f9fafb",
  },
  td: {
    padding: "10px 12px",
    borderBottom: "1px solid #f3f4f6",
    verticalAlign: "top",
  },
  formRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
    gap: "10px",
    marginTop: "12px",
  },
};

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

export default function WhatsAppDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState("");
  const [contacts, setContacts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [rules, setRules] = useState([]);
  const [settingsData, setSettingsData] = useState({ settings: [], recentEvents: [] });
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
      if (!res.ok) throw new Error(`Conversations request failed (${res.status})`);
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
      const res = await fetch(`${WA_API}/conversations/${conversationId}/messages`);
      if (!res.ok) throw new Error(`Messages request failed (${res.status})`);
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
      if (!res.ok) throw new Error(`Contacts request failed (${res.status})`);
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
      if (!res.ok) throw new Error(`Templates request failed (${res.status})`);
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
      if (!res.ok) throw new Error(`Rules request failed (${res.status})`);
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
      if (!res.ok) throw new Error(`Settings request failed (${res.status})`);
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
      const res = await fetch(`${WA_API}/conversations/${selectedConv.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "text", text: draftText.trim() }),
      });
      if (!res.ok) throw new Error(`Send message failed (${res.status})`);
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
      const res = await fetch(`${WA_API}/conversations/${selectedConv.id}/bot-mode`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botMode: nextMode }),
      });
      if (!res.ok) throw new Error(`Bot mode update failed (${res.status})`);
      setSelectedConv((prev) => (prev ? { ...prev, bot_mode: nextMode } : prev));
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
      if (!res.ok) throw new Error(`Create rule failed (${res.status})`);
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

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.brandWrap}>
          <span style={styles.brandBadge}>WHATSAPP CLOUD API</span>
          <div>
            <h1 style={styles.title}>Orders24 WhatsApp Admin Console</h1>
            <p style={styles.subtitle}>API Target: {WA_API}</p>
          </div>
        </div>
        <div style={styles.headerRight}>
          <span style={styles.userChip}>
            {adminEmail} · {user?.role || "WHATSAPP_ADMIN"}
          </span>
          {typeof onLogout === "function" && (
            <button type="button" style={styles.logoutBtn} onClick={onLogout}>
              Sign Out
            </button>
          )}
        </div>
      </header>

      <nav style={styles.navBar} aria-label="WhatsApp Dashboard Sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            style={styles.tabBtn(activeTab === tab.id)}
            onClick={() => {
              setNotice("");
              setError("");
              setActiveTab(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main style={styles.main}>
        {error && (
          <div style={styles.bannerError} role="alert">
            <span>{error}</span>
            <button type="button" style={styles.secondaryBtn} onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div style={styles.bannerNotice} role="status">
            {notice}
          </div>
        )}

        {loading && <p style={{ fontSize: "13px", color: "#4b5563" }}>Syncing with backend…</p>}

        {activeTab === "inbox" && (
          <div style={styles.inboxGrid}>
            <aside style={styles.sidebar}>
              <form style={styles.searchBox} onSubmit={handleSearchSubmit}>
                <input
                  type="text"
                  style={styles.input}
                  placeholder="Search name or phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button type="submit" style={styles.secondaryBtn}>
                  Find
                </button>
              </form>
              <div style={styles.convList}>
                {conversations.length === 0 ? (
                  <p style={{ padding: "16px", fontSize: "13px", color: "#6b7280" }}>
                    No conversations found.
                  </p>
                ) : (
                  conversations.map((conv) => {
                    const isSelected = selectedConv?.id === conv.id;
                    return (
                      <div
                        key={conv.id}
                        style={styles.convItem(isSelected)}
                        onClick={() => setSelectedConv(conv)}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                          <strong style={{ fontSize: "14px" }}>
                            {conv.display_name || conv.phone_e164 || conv.wa_id}
                          </strong>
                          <span style={{ fontSize: "11px", color: "#15803d", fontWeight: 600 }}>
                            {conv.bot_mode || "ACTIVE"}
                          </span>
                        </div>
                        <div style={{ fontSize: "12px", color: "#4b5563", marginTop: "2px" }}>
                          {conv.phone_e164 || conv.wa_id}
                        </div>
                        <div
                          style={{
                            fontSize: "12px",
                            color: "#6b7280",
                            marginTop: "6px",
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

            <section style={styles.chatPane}>
              {selectedConv ? (
                <>
                  <div style={styles.chatHeader}>
                    <div>
                      <strong>{selectedConv.display_name || selectedConv.wa_id}</strong>
                      <div style={{ fontSize: "12px", color: "#6b7280" }}>
                        {selectedConv.phone_e164} · State: {selectedConv.state || "OPEN"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button type="button" style={styles.secondaryBtn} onClick={handleToggleBotMode}>
                        Bot: {selectedConv.bot_mode || "ACTIVE"} (Toggle)
                      </button>
                      <button
                        type="button"
                        style={styles.secondaryBtn}
                        onClick={() => fetchMessages(selectedConv.id)}
                      >
                        Refresh
                      </button>
                    </div>
                  </div>

                  <div style={styles.messagesBox}>
                    {messages.length === 0 ? (
                      <p style={{ fontSize: "13px", color: "#4b5563" }}>
                        No messages in this conversation yet.
                      </p>
                    ) : (
                      messages.map((msg) => {
                        const isInbound = msg.direction === "INBOUND";
                        return (
                          <div key={msg.id} style={styles.bubble(isInbound)}>
                            <div>{msg.text_body || `[${msg.message_type || "message"}]`}</div>
                            <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "4px" }}>
                              {msg.direction} · {msg.status || "RECEIVED"} ·{" "}
                              {formatTime(msg.created_at)}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form style={styles.composer} onSubmit={handleSendMessage}>
                    <input
                      type="text"
                      style={styles.input}
                      placeholder="Type a reply message..."
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                    />
                    <button type="submit" style={styles.primaryBtn}>
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div style={{ padding: "24px", fontSize: "14px", color: "#4b5563" }}>
                  Select a conversation on the left to view and send messages.
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "contacts" && (
          <div style={styles.card}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
              <h2 style={{ margin: 0, fontSize: "16px" }}>WhatsApp Contacts ({contacts.length})</h2>
              <button type="button" style={styles.secondaryBtn} onClick={fetchContacts}>
                Reload
              </button>
            </div>
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>Phone (E.164)</th>
                    <th style={styles.th}>WA ID</th>
                    <th style={styles.th}>Opt-In Status</th>
                    <th style={styles.th}>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {contacts.map((c) => (
                    <tr key={c.id}>
                      <td style={styles.td}>{c.display_name || "—"}</td>
                      <td style={styles.td}>{c.phone_e164 || "—"}</td>
                      <td style={styles.td}>{c.wa_id}</td>
                      <td style={styles.td}>{c.opt_in_status || "OPTED_IN"}</td>
                      <td style={styles.td}>{formatTime(c.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "templates" && (
          <div style={styles.card}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
              <h2 style={{ margin: 0, fontSize: "16px" }}>Message Templates ({templates.length})</h2>
              <button type="button" style={styles.secondaryBtn} onClick={fetchTemplates}>
                Reload
              </button>
            </div>
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>Language</th>
                    <th style={styles.th}>Category</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Last Synced</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.map((t) => (
                    <tr key={t.id}>
                      <td style={styles.td}><strong>{t.name}</strong></td>
                      <td style={styles.td}>{t.language}</td>
                      <td style={styles.td}>{t.category}</td>
                      <td style={styles.td}>{t.status}</td>
                      <td style={styles.td}>{formatTime(t.last_synced_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "rules" && (
          <>
            <div style={styles.card}>
              <h2 style={{ margin: 0, fontSize: "16px" }}>Create Auto-Reply Rule</h2>
              <form onSubmit={handleCreateRule}>
                <div style={styles.formRow}>
                  <input
                    type="text"
                    style={styles.input}
                    placeholder="Rule name (e.g. Menu Inquiry)"
                    value={newRule.name}
                    onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                    required
                  />
                  <input
                    type="number"
                    style={styles.input}
                    placeholder="Priority"
                    value={newRule.priority}
                    onChange={(e) => setNewRule({ ...newRule, priority: e.target.value })}
                  />
                  <select
                    style={styles.input}
                    value={newRule.triggerType}
                    onChange={(e) => setNewRule({ ...newRule, triggerType: e.target.value })}
                  >
                    <option value="CONTAINS">CONTAINS</option>
                    <option value="EXACT">EXACT</option>
                    <option value="DEFAULT">DEFAULT</option>
                  </select>
                  <input
                    type="text"
                    style={styles.input}
                    placeholder="Trigger keyword"
                    value={newRule.triggerValue}
                    onChange={(e) => setNewRule({ ...newRule, triggerValue: e.target.value })}
                  />
                  <select
                    style={styles.input}
                    value={newRule.handoffAction}
                    onChange={(e) => setNewRule({ ...newRule, handoffAction: e.target.value })}
                  >
                    <option value="NONE">NONE</option>
                    <option value="PAUSE_BOT">PAUSE_BOT</option>
                  </select>
                </div>
                <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                  <input
                    type="text"
                    style={styles.input}
                    placeholder="Auto-reply message text..."
                    value={newRule.replyText}
                    onChange={(e) => setNewRule({ ...newRule, replyText: e.target.value })}
                    required
                  />
                  <button type="submit" style={styles.primaryBtn}>
                    Save Rule
                  </button>
                </div>
              </form>
            </div>

            <div style={styles.card}>
              <h2 style={{ margin: "0 0 12px", fontSize: "16px" }}>Active Rules ({rules.length})</h2>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Priority</th>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Trigger</th>
                      <th style={styles.th}>Reply Payload</th>
                      <th style={styles.th}>Handoff</th>
                      <th style={styles.th}>Enabled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((r) => (
                      <tr key={r.id}>
                        <td style={styles.td}>{r.priority}</td>
                        <td style={styles.td}><strong>{r.name}</strong></td>
                        <td style={styles.td}>
                          {r.trigger_type}: {r.trigger_value || "*"}
                        </td>
                        <td style={styles.td}>{r.reply_payload}</td>
                        <td style={styles.td}>{r.handoff_action || "NONE"}</td>
                        <td style={styles.td}>{String(r.enabled)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {activeTab === "settings" && (
          <>
            <div style={styles.card}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
                <h2 style={{ margin: 0, fontSize: "16px" }}>Non-Secret App Settings</h2>
                <button type="button" style={styles.secondaryBtn} onClick={fetchSettingsStatus}>
                  Refresh
                </button>
              </div>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Setting Key</th>
                      <th style={styles.th}>Value</th>
                      <th style={styles.th}>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settingsData.settings.map((s, idx) => (
                      <tr key={s.setting_key || idx}>
                        <td style={styles.td}><strong>{s.setting_key}</strong></td>
                        <td style={styles.td}>{s.nonsecret_value}</td>
                        <td style={styles.td}>{formatTime(s.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={styles.card}>
              <h2 style={{ margin: "0 0 12px", fontSize: "16px" }}>Recent Webhook Events</h2>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Attempts</th>
                      <th style={styles.th}>Received</th>
                      <th style={styles.th}>Processed</th>
                      <th style={styles.th}>Last Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settingsData.recentEvents.map((ev, idx) => (
                      <tr key={ev.id || idx}>
                        <td style={styles.td}><strong>{ev.processing_status}</strong></td>
                        <td style={styles.td}>{ev.attempts}</td>
                        <td style={styles.td}>{formatTime(ev.received_at)}</td>
                        <td style={styles.td}>{formatTime(ev.processed_at)}</td>
                        <td style={styles.td}>{ev.last_error || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
