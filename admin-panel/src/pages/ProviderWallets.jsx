import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { adminApi } from "../config/api";

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

function serviceTitle(serviceCategory) {
  if (serviceCategory === "fuel_delivery") return "Fuel Delivery";
  if (serviceCategory === "towing") return "Car Towing";
  return "Mechanic Service";
}

export function ProviderWallets() {
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionId, setActionId] = useState("");
  const [error, setError] = useState("");

  async function loadWallets() {
    try {
      setLoading(true);
      setError("");
      const res = await adminApi.get("/api/admin/wallets");
      setWallets(res.data.wallets || []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to load provider wallets");
    } finally {
      setLoading(false);
    }
  }

  async function markPaid(providerId) {
    try {
      setActionId(providerId);
      setError("");
      await adminApi.post(`/api/admin/wallets/${providerId}/commission-payment`, {
        note: "Commission collected by admin"
      });
      await loadWallets();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to mark commission paid");
    } finally {
      setActionId("");
    }
  }

  useEffect(() => {
    loadWallets();
  }, []);

  const totals = wallets.reduce(
    (acc, row) => {
      acc.earnings += row.wallet?.availableBalance || 0;
      acc.due += row.wallet?.commissionDue || 0;
      acc.paid += row.wallet?.commissionPaid || 0;
      return acc;
    },
    { earnings: 0, due: 0, paid: 0 }
  );

  return (
    <div style={styles.page}>
      <div style={styles.topbar}>
        <div>
          <div style={styles.title}>Provider Wallets</div>
          <div style={styles.subtitle}>Track provider earnings and RapidAssist commission collection.</div>
        </div>
        <div style={styles.nav}>
          <button type="button" onClick={loadWallets} style={styles.refreshButton}>
            {loading ? "Loading..." : "Refresh"}
          </button>
          <Link to="/dashboard" style={styles.link}>Dashboard</Link>
          <Link to="/providers" style={styles.link}>Verification</Link>
        </div>
      </div>

      {error ? <div style={styles.error}>{error}</div> : null}

      <div style={styles.stats}>
        <Stat title="Provider earnings" value={formatCurrency(totals.earnings)} />
        <Stat title="Commission due" value={formatCurrency(totals.due)} tone="warning" />
        <Stat title="Commission paid" value={formatCurrency(totals.paid)} tone="success" />
      </div>

      <div style={styles.panel}>
        <div style={styles.panelTitle}>Wallet balances</div>
        <div style={styles.table}>
          <div style={{ ...styles.row, ...styles.head }}>
            <div>Provider</div>
            <div>Service</div>
            <div style={styles.right}>Earnings</div>
            <div style={styles.right}>Due</div>
            <div style={styles.right}>Paid</div>
            <div style={styles.right}>Action</div>
          </div>
          {wallets.map((row) => {
            const due = row.wallet?.commissionDue || 0;
            return (
              <div key={row.provider.id} style={styles.row}>
                <div>
                  <div style={styles.providerName}>{row.provider.name}</div>
                  <div style={styles.providerMeta}>{row.provider.phone}</div>
                </div>
                <div style={styles.providerMeta}>{serviceTitle(row.provider.serviceCategory)}</div>
                <div style={styles.right}>{formatCurrency(row.wallet?.availableBalance)}</div>
                <div style={{ ...styles.right, color: due > 0 ? "#92400e" : "var(--muted)" }}>{formatCurrency(due)}</div>
                <div style={styles.right}>{formatCurrency(row.wallet?.commissionPaid)}</div>
                <div style={styles.right}>
                  <button
                    type="button"
                    disabled={due <= 0 || actionId === row.provider.id}
                    onClick={() => markPaid(row.provider.id)}
                    style={{ ...styles.actionButton, ...(due <= 0 ? styles.actionButtonDisabled : null) }}
                  >
                    {actionId === row.provider.id ? "Saving..." : due > 0 ? "Mark Paid" : "Settled"}
                  </button>
                </div>
              </div>
            );
          })}
          {!wallets.length ? <div style={styles.empty}>No provider wallets found.</div> : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ title, value, tone }) {
  const style = tone === "warning" ? styles.statWarning : tone === "success" ? styles.statSuccess : styles.statPrimary;
  return (
    <div style={{ ...styles.stat, ...style }}>
      <div style={styles.statTitle}>{title}</div>
      <div style={styles.statValue}>{value}</div>
    </div>
  );
}

const styles = {
  page: { minHeight: "100vh", padding: 18, background: "var(--bg)" },
  topbar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    border: "1px solid var(--border)",
    borderRadius: 18,
    padding: 16,
    background: "white",
    boxShadow: "var(--shadow)"
  },
  title: { fontSize: 22, fontWeight: 900, color: "var(--text)" },
  subtitle: { marginTop: 4, color: "var(--muted)", fontSize: 13 },
  nav: { display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" },
  link: { color: "var(--primary)", fontWeight: 900 },
  refreshButton: {
    height: 38,
    border: "1px solid var(--border)",
    borderRadius: 12,
    background: "var(--surface)",
    color: "var(--text)",
    padding: "0 14px",
    fontWeight: 900,
    cursor: "pointer"
  },
  error: {
    marginTop: 14,
    border: "1px solid #fecaca",
    borderRadius: 14,
    background: "#fee2e2",
    color: "#b91c1c",
    padding: 12,
    fontWeight: 800
  },
  stats: { marginTop: 16, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 },
  stat: { border: "1px solid var(--border)", borderRadius: 16, padding: 16 },
  statPrimary: { background: "#eff6ff", borderColor: "#bfdbfe" },
  statWarning: { background: "#fffbeb", borderColor: "#fde68a" },
  statSuccess: { background: "#f0fdf4", borderColor: "#bbf7d0" },
  statTitle: { color: "var(--muted)", fontSize: 12, fontWeight: 900 },
  statValue: { marginTop: 8, color: "var(--text)", fontSize: 26, fontWeight: 900 },
  panel: { marginTop: 16, border: "1px solid var(--border)", borderRadius: 18, background: "white", padding: 16, boxShadow: "var(--shadow)" },
  panelTitle: { color: "var(--text)", fontSize: 17, fontWeight: 900 },
  table: { marginTop: 12, display: "grid", gap: 8 },
  row: {
    display: "grid",
    gridTemplateColumns: "1.2fr 1fr 130px 120px 120px 120px",
    alignItems: "center",
    gap: 12,
    border: "1px solid var(--border)",
    borderRadius: 12,
    background: "var(--surface)",
    padding: 12,
    color: "var(--text)",
    fontSize: 13,
    fontWeight: 800
  },
  head: { background: "#f8fafc", color: "var(--muted)", fontSize: 11, fontWeight: 900, textTransform: "uppercase" },
  providerName: { color: "var(--text)", fontSize: 14, fontWeight: 900 },
  providerMeta: { marginTop: 3, color: "var(--muted)", fontSize: 12, fontWeight: 700 },
  right: { textAlign: "right" },
  actionButton: {
    height: 34,
    border: 0,
    borderRadius: 10,
    background: "var(--primary)",
    color: "white",
    padding: "0 12px",
    fontWeight: 900,
    cursor: "pointer"
  },
  actionButtonDisabled: { background: "#cbd5e1", cursor: "not-allowed" },
  empty: { border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 12, color: "var(--muted)", fontWeight: 800 }
};
