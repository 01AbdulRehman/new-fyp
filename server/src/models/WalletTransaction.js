const mongoose = require("mongoose");

const WALLET_TRANSACTION_TYPES = ["job_earning", "commission_due", "commission_paid"];
const WALLET_TRANSACTION_DIRECTIONS = ["credit", "due", "debit"];

const walletTransactionSchema = new mongoose.Schema(
  {
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: "ServiceRequest", default: null, index: true },
    type: { type: String, enum: WALLET_TRANSACTION_TYPES, required: true, index: true },
    direction: { type: String, enum: WALLET_TRANSACTION_DIRECTIONS, required: true },
    currency: { type: String, default: "PKR" },
    amount: { type: Number, required: true, min: 0 },
    note: { type: String, default: null, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
  },
  { timestamps: true }
);

walletTransactionSchema.index(
  { providerId: 1, requestId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: {
      requestId: { $type: "objectId" },
      type: { $in: ["job_earning", "commission_due"] }
    }
  }
);

walletTransactionSchema.methods.toJSONSafe = function toJSONSafe() {
  return {
    id: this._id.toString(),
    providerId: this.providerId?.toString(),
    requestId: this.requestId ? this.requestId.toString() : null,
    type: this.type,
    direction: this.direction,
    currency: this.currency,
    amount: this.amount,
    note: this.note,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

const WalletTransaction = mongoose.model("WalletTransaction", walletTransactionSchema);

module.exports = {
  WalletTransaction,
  WALLET_TRANSACTION_TYPES,
  WALLET_TRANSACTION_DIRECTIONS
};
