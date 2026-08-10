const express = require("express");
const { ServiceRequest } = require("../models/ServiceRequest");
const { User } = require("../models/User");
const { Vehicle } = require("../models/Vehicle");
const { analyzeProviderVerification } = require("../services/providerVerificationAnalysis");
const { listProviderWallets, markProviderCommissionPaid, recordCompletedJobWallet } = require("../services/walletService");
const { calculatePaymentBreakdown, paymentForRequest } = require("../utils/payments");

const router = express.Router();
const PROVIDER_VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"];

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function providerToAdminJSON(provider) {
  return {
    id: provider._id.toString(),
    name: provider.name,
    phone: provider.phone,
    role: provider.role,
    verificationStatus: provider.verificationStatus,
    isCertified: provider.isCertified,
    ratingAvg: provider.ratingAvg,
    ratingCount: provider.ratingCount,
    completedJobs: provider.completedJobs,
    complaintsCount: provider.complaintsCount,
    mechanicProfile: provider.mechanicProfile,
    providerState: provider.providerState
      ? {
          isOnline: Boolean(provider.providerState.isOnline),
          currentLocation: provider.providerState.currentLocation,
          activeRequestId: provider.providerState.activeRequestId ? provider.providerState.activeRequestId.toString() : null,
          lastSeenAt: provider.providerState.lastSeenAt
        }
      : null,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt
  };
}

function emptyRequestCategoryBreakdown() {
  return {
    car_towing: 0,
    fuel_delivery: 0,
    mechanic: 0
  };
}

function emptyRequestStatusBreakdown() {
  return {
    searching_provider: 0,
    provider_assigned: 0,
    provider_on_way: 0,
    provider_arrived: 0,
    inspection_started: 0,
    work_started: 0,
    service_finished: 0,
    completed: 0,
    cancelled: 0
  };
}

function formatCountBreakdown(rows, defaults = {}) {
  return rows.reduce(
    (acc, row) => ({
      ...acc,
      [row._id || "unknown"]: row.count
    }),
    { ...defaults }
  );
}

function sumPayments(requests) {
  return requests.reduce(
    (acc, request) => {
      const payment = paymentForRequest(request);
      acc.totalBill += payment.totalAmount || 0;
      acc.platformCommission += payment.platformCommission || 0;
      acc.providerPayout += payment.providerEarning || 0;
      if (payment.commissionStatus === "due") acc.pendingCommission += payment.platformCommission || 0;
      return acc;
    },
    { totalBill: 0, platformCommission: 0, providerPayout: 0, pendingCommission: 0 }
  );
}

function normalizeDisputeRequest(request) {
  return {
    ...request.toJSONSafe(),
    user: request.userId
      ? {
          id: request.userId._id.toString(),
          name: request.userId.name,
          phone: request.userId.phone
        }
      : null,
    provider: request.providerId
      ? {
          id: request.providerId._id.toString(),
          name: request.providerId.name,
          phone: request.providerId.phone
        }
      : null
  };
}

router.get("/dashboard", async (req, res, next) => {
  try {
    const today = startOfToday();

    const [
      users,
      providers,
      vehicles,
      activeRequests,
      completedRequests,
      cancelledRequests,
      pendingProviders,
      todayRequests,
      requests,
      pendingProviderList,
      categoryBreakdownRows,
      statusBreakdownRows,
      onlineProviders,
      completedPaymentRequests
    ] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.countDocuments({ role: "mechanic" }),
      Vehicle.countDocuments({}),
      ServiceRequest.countDocuments({ status: { $nin: ["completed", "cancelled"] } }),
      ServiceRequest.countDocuments({ status: "completed" }),
      ServiceRequest.countDocuments({ status: "cancelled" }),
      User.countDocuments({ role: "mechanic", verificationStatus: "pending" }),
      ServiceRequest.countDocuments({ createdAt: { $gte: today } }),
      ServiceRequest.find({})
        .sort({ createdAt: -1 })
        .limit(8)
        .populate({ path: "userId", select: "name phone role" })
        .populate({ path: "providerId", select: "name phone role" }),
      User.find({ role: "mechanic", verificationStatus: "pending" })
        .sort({ createdAt: -1 })
        .limit(5),
      ServiceRequest.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
      ServiceRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      User.countDocuments({ role: "mechanic", "providerState.isOnline": true }),
      ServiceRequest.find({ status: "completed" })
        .sort({ completedAt: -1, updatedAt: -1 })
        .populate({ path: "userId", select: "name phone role" })
        .populate({ path: "providerId", select: "name phone role" })
    ]);
    const ratingSummaryResult = await ServiceRequest.aggregate([
      { $match: { "review.rating": { $gte: 1, $lte: 5 } } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$review.rating" },
          reviewedRequests: { $sum: 1 }
        }
      }
    ]);
    const ratingSummary = ratingSummaryResult[0] || {};
    const paymentTotals = sumPayments(completedPaymentRequests);

    res.json({
      ok: true,
      stats: {
        users,
        providers,
        vehicles,
        activeRequests,
        completedRequests,
        cancelledRequests,
        pendingProviders,
        todayRequests,
        complaints: 0,
        onlineProviders,
        revenue: paymentTotals.totalBill,
        platformCommission: paymentTotals.platformCommission,
        providerPayout: paymentTotals.providerPayout,
        pendingCommission: paymentTotals.pendingCommission,
        reviewedRequests: ratingSummary.reviewedRequests || 0,
        averageRating: ratingSummary.averageRating ? Math.round(ratingSummary.averageRating * 10) / 10 : 0
      },
      breakdowns: {
        byCategory: formatCountBreakdown(categoryBreakdownRows, emptyRequestCategoryBreakdown()),
        byStatus: formatCountBreakdown(statusBreakdownRows, emptyRequestStatusBreakdown())
      },
      pendingProvidersList: pendingProviderList.map(providerToAdminJSON),
      recentPayments: completedPaymentRequests.slice(0, 8).map((request) => ({
        id: request._id.toString(),
        category: request.category,
        status: request.status,
        completedAt: request.completedAt || request.updatedAt,
        user: request.userId
          ? {
              id: request.userId._id.toString(),
              name: request.userId.name,
              phone: request.userId.phone
            }
          : null,
        provider: request.providerId
          ? {
              id: request.providerId._id.toString(),
              name: request.providerId.name,
              phone: request.providerId.phone
            }
          : null,
        payment: paymentForRequest(request)
      })),
      recentRequests: requests.map((request) => ({
        ...request.toJSONSafe(),
        user: request.userId
          ? {
              id: request.userId._id.toString(),
              name: request.userId.name,
              phone: request.userId.phone
            }
          : null,
        provider: request.providerId
          ? {
              id: request.providerId._id.toString(),
              name: request.providerId.name,
              phone: request.providerId.phone
            }
          : null
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.get("/providers", async (req, res, next) => {
  try {
    const status = String(req.query.status || "pending").trim();
    const query = { role: "mechanic" };

    if (status !== "all") {
      if (!PROVIDER_VERIFICATION_STATUSES.includes(status)) throw badRequest("Invalid provider status");
      query.verificationStatus = status;
    }

    const providers = await User.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ ok: true, providers: providers.map(providerToAdminJSON) });
  } catch (err) {
    next(err);
  }
});

router.get("/wallets", async (req, res, next) => {
  try {
    const wallets = await listProviderWallets();
    res.json({ ok: true, wallets });
  } catch (err) {
    next(err);
  }
});

router.post("/wallets/:providerId/commission-payment", async (req, res, next) => {
  try {
    const amount = req.body?.amount == null ? null : Number(req.body.amount);
    if (amount != null && (!Number.isFinite(amount) || amount <= 0)) throw badRequest("amount must be a positive number");

    const wallet = await markProviderCommissionPaid(req.params.providerId, amount, req.body?.note);
    res.json({ ok: true, ...wallet });
  } catch (err) {
    next(err);
  }
});

router.get("/disputes", async (req, res, next) => {
  try {
    const status = String(req.query.status || "open").trim();
    const query = { dispute: { $ne: null } };
    if (status !== "all") query["dispute.status"] = status;

    const requests = await ServiceRequest.find(query)
      .sort({ "dispute.openedAt": -1, updatedAt: -1 })
      .limit(100)
      .populate({ path: "userId", select: "name phone role" })
      .populate({ path: "providerId", select: "name phone role" });

    res.json({ ok: true, disputes: requests.map(normalizeDisputeRequest) });
  } catch (err) {
    next(err);
  }
});

router.patch("/disputes/:id/resolve", async (req, res, next) => {
  try {
    const decision = String(req.body?.decision || "").trim();
    if (!["payment_due", "cancel_payment", "partial_payment"].includes(decision)) {
      throw badRequest("decision must be payment_due, cancel_payment, or partial_payment");
    }

    const request = await ServiceRequest.findById(req.params.id);
    if (!request) {
      const err = new Error("Dispute not found");
      err.statusCode = 404;
      throw err;
    }
    if (!request.dispute || request.dispute.status !== "open") throw badRequest("Only open disputes can be resolved");

    const note = String(req.body?.note || "").trim() || null;
    const partialAmount = decision === "partial_payment" ? Number(req.body?.partialAmount) : null;
    if (decision === "partial_payment" && (!Number.isFinite(partialAmount) || partialAmount < 0)) {
      throw badRequest("partialAmount must be a valid number");
    }

    request.dispute.status = "resolved";
    request.dispute.adminDecision = decision;
    request.dispute.adminNote = note;
    request.dispute.partialAmount = partialAmount;
    request.dispute.resolvedAt = new Date();

    if (decision === "cancel_payment") {
      request.payment = calculatePaymentBreakdown(0, { status: "settled", commissionStatus: "paid" });
      request.addStatus("resolved_cancelled", null, note || "Admin resolved dispute without payment");
      request.addStatus("cancelled", null, "Admin cancelled disputed request");
    } else {
      if (decision === "partial_payment") {
        request.estimate.lines = [{ label: "Admin resolved amount", amount: Math.round(partialAmount) }];
        request.estimate.total = Math.round(partialAmount);
      }
      request.payment = calculatePaymentBreakdown(request.estimate?.total || 0, {
        status: "commission_due",
        commissionStatus: "due"
      });
      request.addStatus("resolved_completed", null, note || "Admin resolved dispute as payment due");
      request.addStatus("completed", null, "Admin completed disputed request");
    }

    await request.save();
    if (request.providerId) {
      await User.updateOne(
        { _id: request.providerId },
        {
          $set: {
            "providerState.activeRequestId": null,
            "providerState.lastSeenAt": new Date()
          },
          ...(decision !== "cancel_payment" ? { $inc: { completedJobs: 1 } } : {})
        }
      );
    }
    if (decision !== "cancel_payment") {
      await recordCompletedJobWallet(request);
    }

    const populated = await ServiceRequest.findById(request._id)
      .populate({ path: "userId", select: "name phone role" })
      .populate({ path: "providerId", select: "name phone role" });

    res.json({ ok: true, dispute: normalizeDisputeRequest(populated) });
  } catch (err) {
    next(err);
  }
});

router.patch("/providers/:id/verification", async (req, res, next) => {
  try {
    const status = String(req.body?.status || "").trim();
    if (!["pending", "verified", "rejected"].includes(status)) {
      throw badRequest("status must be pending, verified, or rejected");
    }

    const provider = await User.findOneAndUpdate(
      { _id: req.params.id, role: "mechanic" },
      {
        $set: {
          verificationStatus: status,
          isCertified: status === "verified"
        }
      },
      { new: true }
    );

    if (!provider) {
      const err = new Error("Provider not found");
      err.statusCode = 404;
      throw err;
    }

    res.json({ ok: true, provider: providerToAdminJSON(provider) });
  } catch (err) {
    next(err);
  }
});

router.post("/providers/:id/analyze", async (req, res, next) => {
  try {
    const provider = await User.findOne({ _id: req.params.id, role: "mechanic" });

    if (!provider) {
      const err = new Error("Provider not found");
      err.statusCode = 404;
      throw err;
    }

    provider.mechanicProfile.verificationAnalysis = analyzeProviderVerification(provider.mechanicProfile);
    await provider.save();

    res.json({ ok: true, provider: providerToAdminJSON(provider) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
