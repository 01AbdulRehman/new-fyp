import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { adminApi, API_BASE_URL } from "../config/api";
import "../styles/dashboard.css";

const refreshMs = 15000;

function serviceTitle(category) {
  if (category === "car_towing" || category === "towing") return "Car Towing";
  if (category === "fuel_delivery") return "Fuel Delivery";
  if (category === "mechanic") return "Mechanic Service";
  return "Unknown";
}

function statusLabel(status) {
  if (status === "searching_provider") return "Searching Provider";
  if (status === "in_progress") return "In Progress";
  return String(status || "unknown").replaceAll("_", " ");
}

function statusTone(status) {
  if (status === "completed" || status === "verified" || status === "paid") return "success";
  if (status === "cancelled" || status === "rejected") return "danger";
  if (status === "pending" || status === "searching_provider" || status === "due") return "warning";
  return "blue";
}

function formatCurrency(value) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

function formatDateTime(value) {
  if (!value) return "Unknown time";
  return new Date(value).toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  async function loadDashboard() {
    try {
      setLoading(true);
      setError("");
      const res = await adminApi.get("/api/admin/dashboard");
      setData(res.data);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    async function loadWhenMounted() {
      if (mounted) await loadDashboard();
    }

    loadWhenMounted();
    const timer = setInterval(loadWhenMounted, refreshMs);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  const stats = data?.stats || {};
  const categoryBreakdown = data?.breakdowns?.byCategory || {};
  const statusBreakdown = data?.breakdowns?.byStatus || {};
  const totalRequests = useMemo(
    () => (stats.activeRequests || 0) + (stats.completedRequests || 0) + (stats.cancelledRequests || 0),
    [stats.activeRequests, stats.cancelledRequests, stats.completedRequests]
  );
  const completionRate = totalRequests ? Math.round(((stats.completedRequests || 0) / totalRequests) * 100) : 0;
  const averageJobValue = stats.completedRequests ? Math.round((stats.revenue || 0) / stats.completedRequests) : 0;
  const averageCommission = stats.completedRequests ? Math.round((stats.platformCommission || 0) / stats.completedRequests) : 0;
  const providerReadiness = stats.providers ? Math.round(((stats.onlineProviders || 0) / stats.providers) * 100) : 0;
  const lastUpdatedText = lastUpdated ? lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Waiting for first sync";

  return (
    <div className="admin-dashboard">
      <div className="dashboard-shell">
        <header className="dashboard-topbar">
          <div>
            <div className="dashboard-title">Admin Dashboard</div>
            <div className="dashboard-subtitle">RapidAssist operations overview</div>
            <div className="dashboard-api">API: {API_BASE_URL} | Updated: {lastUpdatedText}</div>
          </div>
          <nav className="dashboard-nav" aria-label="Admin navigation">
            <button type="button" onClick={loadDashboard} className="nav-pill-button nav-primary">
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <Link to="/providers" className="nav-pill">Provider Verification</Link>
            <Link to="/disputes" className="nav-pill">Disputes</Link>
            <Link to="/wallets" className="nav-pill">Wallets</Link>
            <Link to="/login" className="nav-pill nav-danger">Logout</Link>
          </nav>
        </header>

        {error ? <div className="dashboard-error">{error}</div> : null}
        {!error && (stats.pendingProviders > 0 || stats.activeRequests > 0) ? (
          <section className="action-banner">
            <div className="alert-copy">
              <span className="alert-icon" aria-hidden="true">!</span>
              <div>
                <div className="alert-title">Action needed</div>
                <div className="alert-text">
                  Action needed: {stats.pendingProviders || 0} provider reviews pending and {stats.activeRequests || 0} active requests.
                </div>
              </div>
            </div>
            <Link to="/providers" className="alert-action">Open provider queue</Link>
          </section>
        ) : null}

        <SectionHeading title="Overview" meta="High-priority metrics for today" />
        <section className="kpi-grid">
          <div className="kpi-card kpi-hero">
            <div className="kpi-top">
              <div>
                <div className="metric-label">Request volume</div>
                <div className="metric-value">{totalRequests.toLocaleString()}</div>
              </div>
              <span className="metric-icon" aria-hidden="true">RV</span>
            </div>
            <div className="metric-helper">{stats.todayRequests || 0} new today</div>
            <div className="hero-progress" aria-label={`${completionRate}% completion rate`}>
              <span style={{ width: `${completionRate}%` }} />
            </div>
            <div className="trend-badge">{stats.completedRequests || 0} completed | {completionRate}% completion</div>
          </div>

          <KpiCard
            icon="PV"
            label="Pending providers"
            value={(stats.pendingProviders || 0).toLocaleString()}
            helper="Identity and service documents awaiting review."
            badge="Open queue"
            tone="yellow"
            href="/providers"
          />
          <KpiCard
            icon="OP"
            label="Online providers"
            value={(stats.onlineProviders || 0).toLocaleString()}
            helper={`${providerReadiness}% of providers are currently available.`}
            badge="Live supply"
            tone="green"
          />
          <KpiCard
            icon="TB"
            label="Total bill"
            value={formatCurrency(stats.revenue)}
            helper={`${formatCurrency(averageJobValue)} average completed job value.`}
            badge="Revenue"
            tone="blue"
          />
          <KpiCard
            icon="RA"
            label="RapidAssist earning"
            value={formatCurrency(stats.platformCommission)}
            helper={`${formatCurrency(averageCommission)} average platform commission.`}
            badge="Commission"
            tone="green"
            href="/wallets"
          />
          <KpiCard
            icon="AR"
            label="Average rating"
            value={stats.averageRating ? `${Number(stats.averageRating).toFixed(1)} / 5` : "No reviews"}
            helper={`${stats.reviewedRequests || 0} completed jobs reviewed by users.`}
            badge="Rating"
            tone="yellow"
          />
        </section>

        <SectionHeading title="Operations" meta="Platform inventory and outcomes" />
        <section className="stat-grid">
          <StatCard icon="US" title="Users" value={stats.users ?? 0} note="Registered customers" />
          <StatCard icon="PR" title="Providers" value={stats.providers ?? 0} note="Total service providers" />
          <StatCard icon="VH" title="Vehicles" value={stats.vehicles ?? 0} note="Customer vehicle records" />
          <StatCard icon="AC" title="Active Requests" value={stats.activeRequests ?? 0} note="Needs operational attention" />
          <StatCard icon="CO" title="Completed" value={stats.completedRequests ?? 0} note="Finished service jobs" />
          <StatCard icon="CA" title="Cancelled" value={stats.cancelledRequests ?? 0} note="Lost or stopped jobs" />
          <StatCard icon="TD" title="Today Requests" value={stats.todayRequests ?? 0} note="Created in the current day" />
          <StatCard icon="PP" title="Provider Payout" value={stats.providerPayout ?? 0} note="Provider earnings" currency />
          <StatCard icon="CD" title="Commission Due" value={stats.pendingCommission ?? 0} note="Needs collection" currency />
          <StatCard icon="CM" title="Complaints" value={stats.complaints ?? 0} note="Customer or provider issues" />
          <StatCard icon="RV" title="Reviews" value={stats.reviewedRequests ?? 0} note="Rated completed jobs" />
        </section>

        <SectionHeading title="Requests" meta="Service mix and request health" />
        <section className="panel-grid">
          <Panel title="Requests by service">
            <div className="breakdown-stack">
              <BreakdownRow label="Car Towing" value={categoryBreakdown.car_towing || 0} total={totalRequests} />
              <BreakdownRow label="Fuel Delivery" value={categoryBreakdown.fuel_delivery || 0} total={totalRequests} />
              <BreakdownRow label="Mechanic Service" value={categoryBreakdown.mechanic || 0} total={totalRequests} />
            </div>
          </Panel>

          <Panel title="Request status">
            <div className="breakdown-stack">
              {Object.entries(statusBreakdown)
                .filter(([, value]) => value > 0)
                .map(([status, value]) => (
                  <BreakdownRow key={status} label={statusLabel(status)} value={value} total={totalRequests} />
                ))}
              {Object.values(statusBreakdown).every((value) => value === 0) ? (
                <EmptyState icon="RS" title="No request data yet" text="Request status counts will appear after service activity starts." />
              ) : null}
            </div>
          </Panel>
        </section>

        <SectionHeading title="Payments" meta="Completed jobs and commission collection" />
        <Panel title="Recent payments">
          {(data?.recentPayments || []).length === 0 ? (
            <EmptyState icon="PK" title="No completed payments yet" text="Completed job payments will appear here." />
          ) : (
            <div className="payment-list">
              <div className="payment-head">
                <div>Service</div>
                <div>Provider</div>
                <div>Customer</div>
                <div>Completed</div>
                <div className="right">Total bill</div>
                <div className="right">Commission</div>
                <div className="right">Provider payout</div>
                <div>Status</div>
              </div>
              {(data?.recentPayments || []).map((paymentRow) => {
                const commissionStatus = paymentRow.payment?.commissionStatus === "due" ? "due" : paymentRow.payment?.commissionStatus || "paid";
                return (
                  <div key={paymentRow.id} className="list-row payment-row">
                    <div>
                      <div className="payment-mobile-label">Service</div>
                      <div className="row-title">{serviceTitle(paymentRow.category)}</div>
                    </div>
                    <div className="hide-tablet">
                      <div className="payment-mobile-label">Provider</div>
                      <div className="row-meta">{paymentRow.provider?.name || "Not assigned"}</div>
                    </div>
                    <div className="hide-tablet">
                      <div className="payment-mobile-label">Customer</div>
                      <div className="row-meta">{paymentRow.user?.name || "Unknown"}</div>
                    </div>
                    <div className="hide-tablet">
                      <div className="payment-mobile-label">Completed</div>
                      <div className="row-meta">{formatDateTime(paymentRow.completedAt)}</div>
                    </div>
                    <div className="right">
                      <div className="payment-mobile-label">Total bill</div>
                      <div className="amount">{formatCurrency(paymentRow.payment?.totalAmount)}</div>
                    </div>
                    <div className="right">
                      <div className="payment-mobile-label">RapidAssist commission</div>
                      <div className="amount">{formatCurrency(paymentRow.payment?.platformCommission)}</div>
                    </div>
                    <div className="right">
                      <div className="payment-mobile-label">Provider payout</div>
                      <div className="amount">{formatCurrency(paymentRow.payment?.providerEarning)}</div>
                    </div>
                    <div>
                      <div className="payment-mobile-label">Payment status</div>
                      <StatusBadge tone={statusTone(commissionStatus)} label={commissionStatus === "due" ? "Commission Due" : commissionStatus} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <SectionHeading title="Provider Queue" meta="Verification workload and live request feed" />
        <section className="operations-grid">
          <Panel title="Pending provider queue" action={<Link to="/providers" className="panel-action">Review all</Link>}>
            {(data?.pendingProvidersList || []).length === 0 ? (
              <EmptyState icon="OK" title="No pending providers" text="New provider verification requests will appear here." />
            ) : (
              <div className="provider-list">
                {(data?.pendingProvidersList || []).map((provider) => (
                  <Link key={provider.id} to="/providers" className="provider-card">
                    <div>
                      <div className="row-title">{provider.name}</div>
                      <div className="row-meta">{serviceTitle(provider.mechanicProfile?.serviceCategory)} | {provider.phone}</div>
                      <div className="row-meta">Joined: {formatDateTime(provider.createdAt)}</div>
                    </div>
                    <StatusBadge tone={statusTone(provider.verificationStatus)} label={provider.verificationStatus} />
                  </Link>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Recent requests">
            {(data?.recentRequests || []).length === 0 ? (
              <EmptyState icon="RQ" title="No requests yet" text="Recent customer service requests will appear here." />
            ) : (
              <div className="request-list">
                {(data?.recentRequests || []).map((request) => (
                  <div key={request.id} className="list-row request-row">
                    <div>
                      <div className="row-title">{serviceTitle(request.category)}</div>
                      <div className="row-meta">
                        {request.user?.name || "Unknown user"} | {request.pickupLocation?.addressText || "No location"}
                      </div>
                      <div className="row-meta">Provider: {request.provider?.name || "Not assigned"}</div>
                      {request.review?.rating ? (
                        <div className="row-meta">
                          Rating: {request.review.rating}/5{request.review.comment ? ` | ${request.review.comment}` : ""}
                        </div>
                      ) : null}
                      <div className="row-meta">Created: {formatDateTime(request.createdAt)}</div>
                    </div>
                    <div className="request-status">
                      <StatusBadge tone={statusTone(request.status)} label={statusLabel(request.status)} />
                    </div>
                    <div className="amount">{formatCurrency(request.estimate?.total)}</div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>
      </div>
    </div>
  );
}

function SectionHeading({ title, meta }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      <span>{meta}</span>
    </div>
  );
}

function KpiCard({ icon, label, value, helper, badge, tone, href }) {
  const content = (
    <>
      <div className="kpi-top">
        <div className="metric-label">{label}</div>
        <span className="metric-icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-helper">{helper}</div>
      <div className="trend-badge">{badge}</div>
    </>
  );
  const className = `kpi-card kpi-soft-${tone}`;

  return href ? (
    <Link to={href} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

function StatCard({ icon, title, value, note, currency }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <div className="stat-label">{title}</div>
        <span className="metric-icon" aria-hidden="true">{icon}</span>
      </div>
      <div>
        <div className="stat-value">{currency ? formatCurrency(value) : Number(value || 0).toLocaleString()}</div>
        <div className="stat-note">{note}</div>
      </div>
    </div>
  );
}

function Panel({ title, action, children }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div className="panel-title">{title}</div>
        {action}
      </div>
      {children}
    </div>
  );
}

function BreakdownRow({ label, value, total }) {
  const pct = total ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="breakdown-row">
      <div className="breakdown-top">
        <span>{label}</span>
        <span className="breakdown-value">{value.toLocaleString()} | {Math.round(pct)}%</span>
      </div>
      <div className="breakdown-track">
        <div className="breakdown-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StatusBadge({ tone, label }) {
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

function EmptyState({ icon, title, text }) {
  return (
    <div className="empty-state">
      <div>
        <div className="empty-icon" aria-hidden="true">{icon}</div>
        <div className="empty-title">{title}</div>
        <div className="empty-text">{text}</div>
      </div>
    </div>
  );
}
