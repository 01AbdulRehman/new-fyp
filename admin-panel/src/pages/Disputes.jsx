import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { adminApi } from "../config/api";

const filters = ["open", "resolved", "all"];

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

function serviceTitle(category) {
  if (category === "car_towing") return "Car Towing";
  if (category === "fuel_delivery") return "Fuel Delivery";
  return "Mechanic Service";
}

function decisionLabel(decision) {
  if (decision === "payment_due") return "Payment Due";
  if (decision === "partial_payment") return "Partial Payment";
  if (decision === "cancel_payment") return "Cancel Payment";
  return "Not decided";
}

export function Disputes() {
  const [filter, setFilter] = useState("open");
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionId, setActionId] = useState("");
  const [partialAmounts, setPartialAmounts] = useState({});
  const [error, setError] = useState("");

  async function loadDisputes(nextFilter = filter) {
    try {
      setLoading(true);
      setError("");
      const res = await adminApi.get("/api/admin/disputes", { params: { status: nextFilter } });
      setDisputes(res.data.disputes || []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to load disputes");
    } finally {
      setLoading(false);
    }
  }

  async function resolveDispute(id, decision) {
    try {
      setActionId(`${id}:${decision}`);
      setError("");
      const body = {
        decision,
        note: decision === "cancel_payment" ? "Admin cancelled payment after dispute review" : "Admin resolved payment dispute"
      };
      if (decision === "partial_payment") {
        body.partialAmount = Number(partialAmounts[id] || 0);
      }
      await adminApi.patch(`/api/admin/disputes/${id}/resolve`, body);
      await loadDisputes(filter);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to resolve dispute");
    } finally {
      setActionId("");
    }
  }

  useEffect(() => {
    loadDisputes(filter);
  }, [filter]);

  return (
    <div style={styles.page}>
      <div style={styles.topbar}>
        <div>
          <div style={styles.title}>Payment Disputes</div>
          <div style={styles.subtitle}>Review service/payment issues before wallet commission is created.</div>
        </div>
        <div style={styles.nav}>
          <button type="button" onClick={() => loadDisputes(filter)} style={styles.refreshButton}>
            {loading ? "Loading..." : "Refresh"}
          </button>
          <Link to="/dashboard" style={styles.link}>Dashboard</Link>
          <Link to="/wallets" style={styles.link}>Wallets</Link>
        </div>
      </div>

      <div style={styles.filterRow}>
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            style={{ ...styles.filterButton, ...(filter === item ? styles.filterButtonActive : null) }}
          >
            {item}
          </button>
        ))}
      </div>

      {error ? <div style={styles.error}>{error}</div> : null}

      <div style={styles.stack}>
        {disputes.map((request) => {
          const isOpen = request.dispute?.status === "open";
          return (
            <div key={request.id} style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <div style={styles.cardTitle}>{serviceTitle(request.category)}</div>
                  <div style={styles.meta}>Customer: {request.user?.name || "Unknown"} - Provider: {request.provider?.name || "Not assigned"}</div>
                  <div style={styles.meta}>Reason: {request.dispute?.reason || "Payment or service issue"}</div>
                </div>
                <div style={styles.amount}>{formatCurrency(request.estimate?.total)}</div>
              </div>

              <div style={styles.detailGrid}>
                <Info label="Status" value={request.dispute?.status || "open"} />
                <Info label="Decision" value={decisionLabel(request.dispute?.adminDecision)} />
                <Info label="Extra work approved" value={request.mechanicDetails?.extraWork?.approvedByUser ? "Yes" : request.mechanicDetails?.extraWork ? "No" : "N/A"} />
                <Info label="Commission" value={formatCurrency(request.payment?.platformCommission)} />
              </div>

              {request.dispute?.description ? <div style={styles.description}>{request.dispute.description}</div> : null}

              {isOpen ? (
                <div style={styles.actions}>
                  <button
                    type="button"
                    disabled={Boolean(actionId)}
                    onClick={() => resolveDispute(request.id, "payment_due")}
                    style={{ ...styles.actionButton, ...styles.approveButton }}
                  >
                    {actionId === `${request.id}:payment_due` ? "Saving..." : "Mark Payment Due"}
                  </button>
                  <div style={styles.partialGroup}>
                    <input
                      value={partialAmounts[request.id] || ""}
                      onChange={(event) => setPartialAmounts((current) => ({ ...current, [request.id]: event.target.value }))}
                      placeholder="Partial amount"
                      style={styles.input}
                    />
                    <button
                      type="button"
                      disabled={Boolean(actionId)}
                      onClick={() => resolveDispute(request.id, "partial_payment")}
                      style={{ ...styles.actionButton, ...styles.pendingButton }}
                    >
                      {actionId === `${request.id}:partial_payment` ? "Saving..." : "Partial"}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(actionId)}
                    onClick={() => resolveDispute(request.id, "cancel_payment")}
                    style={{ ...styles.actionButton, ...styles.rejectButton }}
                  >
                    {actionId === `${request.id}:cancel_payment` ? "Saving..." : "Cancel Payment"}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
        {!disputes.length ? <div style={styles.empty}>No disputes found.</div> : null}
      </div>
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div style={styles.info}>
      <div style={styles.infoLabel}>{label}</div>
      <div style={styles.infoValue}>{value || "N/A"}</div>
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
  filterRow: { marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" },
  filterButton: {
    height: 38,
    border: "1px solid var(--border)",
    borderRadius: 12,
    background: "white",
    color: "var(--muted)",
    padding: "0 14px",
    fontWeight: 900,
    textTransform: "capitalize",
    cursor: "pointer"
  },
  filterButtonActive: { background: "var(--primary)", borderColor: "var(--primary)", color: "white" },
  error: {
    marginTop: 14,
    border: "1px solid #fecaca",
    borderRadius: 14,
    background: "#fee2e2",
    color: "#b91c1c",
    padding: 12,
    fontWeight: 800
  },
  stack: { marginTop: 16, display: "grid", gap: 12 },
  card: { border: "1px solid var(--border)", borderRadius: 18, background: "white", padding: 16, boxShadow: "var(--shadow)" },
  cardHeader: { display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" },
  cardTitle: { color: "var(--text)", fontSize: 17, fontWeight: 900 },
  meta: { marginTop: 4, color: "var(--muted)", fontSize: 12, fontWeight: 700 },
  amount: { color: "var(--primary)", fontSize: 18, fontWeight: 900 },
  detailGrid: { marginTop: 12, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10 },
  info: { border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 10 },
  infoLabel: { color: "var(--muted)", fontSize: 11, fontWeight: 900 },
  infoValue: { marginTop: 5, color: "var(--text)", fontSize: 13, fontWeight: 900, textTransform: "capitalize" },
  description: { marginTop: 12, border: "1px solid #fde68a", borderRadius: 12, background: "#fffbeb", color: "#92400e", padding: 12, fontSize: 13, fontWeight: 800 },
  actions: { marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1.3fr 1fr", gap: 10 },
  partialGroup: { display: "grid", gridTemplateColumns: "1fr 110px", gap: 8 },
  input: { height: 44, border: "1px solid var(--border)", borderRadius: 12, padding: "0 12px", fontWeight: 800 },
  actionButton: { height: 44, border: 0, borderRadius: 12, color: "white", fontWeight: 900, cursor: "pointer" },
  approveButton: { background: "var(--primary)" },
  pendingButton: { background: "#f59e0b" },
  rejectButton: { background: "var(--danger)" },
  empty: { border: "1px solid var(--border)", borderRadius: 14, background: "white", padding: 14, color: "var(--muted)", fontWeight: 800 }
};
