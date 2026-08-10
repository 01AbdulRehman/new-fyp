const { ServiceRequest } = require("../models/ServiceRequest");
const { User } = require("../models/User");
const { WalletTransaction } = require("../models/WalletTransaction");
const { paymentForRequest } = require("../utils/payments");

function asMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function inserted(result) {
  return Boolean(result?.upsertedCount || result?.upsertedId);
}

function walletJSON(provider) {
  const wallet = provider?.wallet || {};
  return {
    currency: wallet.currency || "PKR",
    availableBalance: wallet.availableBalance || 0,
    lifetimeEarnings: wallet.lifetimeEarnings || 0,
    commissionDue: wallet.commissionDue || 0,
    commissionPaid: wallet.commissionPaid || 0,
    updatedAt: wallet.updatedAt || null
  };
}

async function recordCompletedJobWallet(request) {
  if (!request?.providerId || request.status !== "completed") return;

  const payment = paymentForRequest(request);
  const providerEarning = asMoney(payment.providerEarning);
  const platformCommission = asMoney(payment.platformCommission);

  const currentCommissionStatus = request.payment?.commissionStatus;
  const nextCommissionStatus = currentCommissionStatus === "paid" ? "paid" : "due";
  const nextPaymentStatus = nextCommissionStatus === "paid" ? "settled" : "commission_due";

  if (request.payment?.totalAmount !== payment.totalAmount || !currentCommissionStatus || currentCommissionStatus === "pending") {
    request.payment = {
      ...payment,
      status: nextPaymentStatus,
      commissionStatus: nextCommissionStatus
    };
    await request.save();
  }

  const earningResult = await WalletTransaction.updateOne(
    { providerId: request.providerId, requestId: request._id, type: "job_earning" },
    {
      $setOnInsert: {
        providerId: request.providerId,
        requestId: request._id,
        type: "job_earning",
        direction: "credit",
        currency: "PKR",
        amount: providerEarning,
        note: "Job completed earning"
      }
    },
    { upsert: true }
  );

  if (inserted(earningResult) && providerEarning > 0) {
    await User.updateOne(
      { _id: request.providerId },
      {
        $inc: {
          "wallet.availableBalance": providerEarning,
          "wallet.lifetimeEarnings": providerEarning
        },
        $set: {
          "wallet.currency": "PKR",
          "wallet.updatedAt": new Date()
        }
      }
    );
  }

  const commissionResult = await WalletTransaction.updateOne(
    { providerId: request.providerId, requestId: request._id, type: "commission_due" },
    {
      $setOnInsert: {
        providerId: request.providerId,
        requestId: request._id,
        type: "commission_due",
        direction: "due",
        currency: "PKR",
        amount: platformCommission,
        note: "RapidAssist commission due"
      }
    },
    { upsert: true }
  );

  if (inserted(commissionResult) && platformCommission > 0) {
    await User.updateOne(
      { _id: request.providerId },
      {
        $inc: {
          "wallet.commissionDue": platformCommission
        },
        $set: {
          "wallet.currency": "PKR",
          "wallet.updatedAt": new Date()
        }
      }
    );
  }
}

async function ensureProviderWallet(providerId) {
  const requests = await ServiceRequest.find({ providerId, status: "completed" }).sort({ completedAt: 1, updatedAt: 1 });
  for (const request of requests) {
    await recordCompletedJobWallet(request);
  }
}

async function getProviderWallet(providerId, options = {}) {
  if (options.backfill !== false) {
    await ensureProviderWallet(providerId);
  }

  const provider = await User.findById(providerId);
  const transactions = await WalletTransaction.find({ providerId })
    .sort({ createdAt: -1 })
    .limit(options.limit || 30);

  return {
    wallet: walletJSON(provider),
    transactions: transactions.map((transaction) => transaction.toJSONSafe())
  };
}

async function listProviderWallets() {
  const initialProviders = await User.find({ role: "mechanic" }).select("_id").limit(100);
  for (const provider of initialProviders) {
    await ensureProviderWallet(provider._id);
  }

  const providers = await User.find({ role: "mechanic" }).sort({ "wallet.commissionDue": -1, createdAt: -1 }).limit(100);
  return providers.map((provider) => ({
    provider: {
      id: provider._id.toString(),
      name: provider.name,
      phone: provider.phone,
      serviceCategory: provider.mechanicProfile?.serviceCategory || null,
      verificationStatus: provider.verificationStatus
    },
    wallet: walletJSON(provider)
  }));
}

async function markProviderCommissionPaid(providerId, amount, note) {
  await ensureProviderWallet(providerId);

  const provider = await User.findById(providerId);
  if (!provider) {
    const err = new Error("Provider not found");
    err.statusCode = 404;
    throw err;
  }

  const commissionDue = asMoney(provider.wallet?.commissionDue || 0);
  const paymentAmount = amount == null ? commissionDue : Math.min(commissionDue, asMoney(amount));
  if (paymentAmount <= 0) {
    const err = new Error("No commission due for this provider");
    err.statusCode = 400;
    throw err;
  }

  await WalletTransaction.create({
    providerId,
    requestId: null,
    type: "commission_paid",
    direction: "debit",
    currency: "PKR",
    amount: paymentAmount,
    note: note || "Commission paid to RapidAssist"
  });

  await User.updateOne(
    { _id: providerId },
    {
      $inc: {
        "wallet.commissionDue": -paymentAmount,
        "wallet.commissionPaid": paymentAmount
      },
      $set: {
        "wallet.currency": "PKR",
        "wallet.updatedAt": new Date()
      }
    }
  );

  let remaining = paymentAmount;
  const dueRequests = await ServiceRequest.find({
    providerId,
    status: "completed",
    "payment.commissionStatus": "due"
  }).sort({ completedAt: 1, updatedAt: 1 });

  for (const request of dueRequests) {
    const commission = asMoney(paymentForRequest(request).platformCommission);
    if (commission <= 0 || remaining < commission) break;
    request.payment.commissionStatus = "paid";
    request.payment.status = "settled";
    await request.save();
    remaining -= commission;
  }

  return getProviderWallet(providerId, { backfill: false });
}

module.exports = {
  ensureProviderWallet,
  getProviderWallet,
  listProviderWallets,
  markProviderCommissionPaid,
  recordCompletedJobWallet,
  walletJSON
};
