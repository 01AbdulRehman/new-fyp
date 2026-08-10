const DEFAULT_COMMISSION_RATE = Number(process.env.PLATFORM_COMMISSION_RATE || 0.1);

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function commissionRate() {
  if (!Number.isFinite(DEFAULT_COMMISSION_RATE) || DEFAULT_COMMISSION_RATE < 0) return 0.1;
  return Math.min(0.5, DEFAULT_COMMISSION_RATE);
}

function calculatePaymentBreakdown(totalAmount, options = {}) {
  const total = money(totalAmount);
  const rate = commissionRate();
  const platformCommission = money(total * rate);

  return {
    currency: "PKR",
    method: options.method || "cash",
    status: options.status || "pending",
    totalAmount: total,
    commissionRate: rate,
    platformCommission,
    providerEarning: Math.max(0, total - platformCommission),
    collectedBy: options.collectedBy || "provider",
    commissionStatus: options.commissionStatus || "pending"
  };
}

function paymentForRequest(request) {
  const estimateTotal = money(request?.estimate?.total || 0);
  const storedTotal = money(request?.payment?.totalAmount || 0);

  if (request?.payment && (storedTotal > 0 || estimateTotal === 0)) {
    return {
      currency: request.payment.currency || "PKR",
      method: request.payment.method || "cash",
      status: request.payment.status || "pending",
      totalAmount: storedTotal,
      commissionRate: Number(request.payment.commissionRate || commissionRate()),
      platformCommission: money(request.payment.platformCommission || 0),
      providerEarning: money(request.payment.providerEarning || 0),
      collectedBy: request.payment.collectedBy || "provider",
      commissionStatus: request.payment.commissionStatus || "pending"
    };
  }

  return calculatePaymentBreakdown(estimateTotal, {
    status: request?.status === "completed" ? "commission_due" : "pending",
    commissionStatus: request?.status === "completed" ? "due" : "pending"
  });
}

module.exports = {
  calculatePaymentBreakdown,
  paymentForRequest
};
