import React, { useEffect, useState } from 'react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

export default function RazorpaySettingsTab({ restaurantId, styles, showMsg }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState('TEST');
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');

  const [hasKeySecret, setHasKeySecret] = useState(false);
  const [hasWebhookSecret, setHasWebhookSecret] = useState(false);
  const [connected, setConnected] = useState(false);

  const webhookUrl = restaurantId
    ? `${API_BASE_URL}/api/v1/webhooks/razorpay/${restaurantId}`
    : '';

  useEffect(() => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch(`${API_BASE_URL}/api/v1/restaurants/${encodeURIComponent(restaurantId)}/payment-config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setEnabled(Boolean(data.enabled));
        setMode(data.mode === 'LIVE' ? 'LIVE' : 'TEST');
        setKeyId(data.keyId || '');
        setHasKeySecret(Boolean(data.hasKeySecret));
        setHasWebhookSecret(Boolean(data.hasWebhookSecret));
        setConnected(Boolean(data.connected));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [restaurantId]);

  const handleSaveAndVerify = async () => {
    if (!restaurantId) {
      showMsg('Restaurant profile is still loading.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/restaurants/${encodeURIComponent(restaurantId)}/payment-config`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enabled,
            mode,
            keyId: keyId.trim(),
            keySecret: keySecret.trim(),
            webhookSecret: webhookSecret.trim()
          })
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not verify Razorpay credentials.');
      }

      setEnabled(Boolean(data.enabled));
      setMode(data.mode === 'LIVE' ? 'LIVE' : 'TEST');
      setKeyId(data.keyId || '');
      setHasKeySecret(Boolean(data.hasKeySecret));
      setHasWebhookSecret(Boolean(data.hasWebhookSecret));
      setConnected(Boolean(data.connected));

      // Clear sensitive inputs after saving encrypted values on the server
      setKeySecret('');
      setWebhookSecret('');

      showMsg(
        data.enabled
          ? `✅ Razorpay (${data.mode}) verified and enabled for online QR orders!`
          : '✅ Razorpay payment settings saved.',
        'success'
      );
    } catch (err) {
      showMsg(`❌ ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyWebhook = async () => {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard.writeText(webhookUrl);
      showMsg('Webhook URL copied!', 'success');
    } catch {
      showMsg('Could not copy Webhook URL.', 'error');
    }
  };

  if (loading) {
    return <div style={{ padding: '24px', fontWeight: '700', color: '#475569' }}>Loading payment settings...</div>;
  }

  return (
    <div style={styles.sectionGroup}>
      {/* Status Banner */}
      <div className="sm-banner" style={styles.serviceHoursBanner}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '22px' }}>💰</span>
          <div>
            <div style={{ fontWeight: '800', color: '#065f46', fontSize: '15px' }}>
              Razorpay Online Payments (Per-Restaurant)
            </div>
            <div style={{ fontSize: '12px', color: '#047857', marginTop: '3px', fontWeight: '700' }}>
              Connect your own Razorpay account so online QR orders settle directly into your bank account.
            </div>
          </div>
        </div>
        <span
          style={{
            backgroundColor: connected && enabled ? '#ecfdf5' : '#fffbeb',
            color: connected && enabled ? '#065f46' : '#92400e',
            border: `1.5px solid ${connected && enabled ? '#10b981' : '#fcd34d'}`,
            padding: '6px 12px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: '800',
            whiteSpace: 'nowrap'
          }}
        >
          {connected && enabled
            ? `🟢 Connected (${mode})`
            : connected
            ? `🟡 Saved (Paused)`
            : '⚪ Not Connected'}
        </span>
      </div>

      {/* Enable Toggle */}
      <div className="sm-card" style={styles.infoBox}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <div style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a' }}>
              Enable Online QR Payments
            </div>
            <div style={{ fontSize: '12px', color: '#475569', fontWeight: '600', marginTop: '2px' }}>
              Customers scanning your online QR must log in and pay via Razorpay before the order enters Orders24.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Enable Online QR Payments"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            style={{ width: '22px', height: '22px', cursor: 'pointer', accentColor: '#059669' }}
          />
        </div>
      </div>

      {/* Credentials Form */}
      <div className="sm-card" style={styles.infoBox}>
        <h4 style={{ margin: '0 0 14px 0', fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
          🔑 Razorpay API Credentials
        </h4>

        <div style={styles.grid2}>
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              style={styles.input}
            >
              <option value="TEST">Test Mode (rzp_test_...)</option>
              <option value="LIVE">Live Mode (rzp_live_...)</option>
            </select>
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Razorpay Key ID *</label>
            <input
              type="text"
              placeholder={mode === 'LIVE' ? 'rzp_live_xxxxxxxxxxxx' : 'rzp_test_xxxxxxxxxxxx'}
              value={keyId}
              onChange={(e) => setKeyId(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>
              Razorpay Key Secret {hasKeySecret ? '(Saved — leave blank to keep)' : '*'}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              placeholder={hasKeySecret ? '•••••••••••••••••••• (encrypted)' : 'Paste your Razorpay Key Secret'}
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>
              Webhook Secret {hasWebhookSecret ? '(Saved — optional)' : '(Optional)'}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              placeholder={hasWebhookSecret ? '•••••••••••••••••••• (encrypted)' : 'Same secret set in Razorpay Webhooks'}
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              style={styles.input}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button
            type="button"
            onClick={handleSaveAndVerify}
            disabled={saving}
            className="sm-btn-primary"
            style={styles.saveBtn}
          >
            {saving ? 'Verifying with Razorpay...' : '✅ Save & Verify Razorpay Keys'}
          </button>
        </div>
      </div>

      {/* Webhook Safety Net Instructions */}
      {webhookUrl && (
        <div className="sm-card" style={styles.infoBox}>
          <div style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a', marginBottom: '6px' }}>
            🔔 Webhook URL (Recommended Safety Net)
          </div>
          <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569', fontWeight: '600', lineHeight: 1.5 }}>
            In your Razorpay Dashboard → <strong>Account & Settings → Webhooks → Add New Webhook</strong>, paste this URL, select the <code>order.paid</code> event, and paste the same secret in the Webhook Secret field above. This guarantees orders confirm even if a customer closes WhatsApp right after paying.
          </p>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div
              style={{
                flex: '1 1 260px',
                fontSize: '12px',
                color: '#047857',
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '8px',
                padding: '8px 10px',
                fontWeight: '800',
                wordBreak: 'break-all'
              }}
            >
              {webhookUrl}
            </div>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="sm-btn-ghost"
              style={styles.cancelFormBtn}
            >
              📋 Copy URL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
