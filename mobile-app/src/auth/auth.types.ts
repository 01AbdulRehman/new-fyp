export type UserRole = "user" | "mechanic";
export type MechanicServiceCategory = "mechanic" | "fuel_delivery" | "towing";

export type VerificationAnalysis = {
  status: "pending" | "passed" | "manual_review" | "high_risk";
  score: number | null;
  riskLevel: "low" | "medium" | "high";
  provider: string | null;
  summary: string | null;
  checks: Array<{
    key: string;
    label: string;
    status: "pass" | "warning" | "fail";
    message: string | null;
    weight: number;
  }>;
  analyzedAt: string | null;
};

export type MechanicProfile = {
  serviceCategory: MechanicServiceCategory;
  selfieUrl: string;
  idCardFrontUrl: string;
  idCardBackUrl: string;
  workshopPhotoUrl: string | null;
  certificateUrl: string | null;
  drivingLicenseUrl: string | null;
  liveLocation?: {
    lat: number;
    lng: number;
    addressText: string | null;
    capturedAt?: string;
  } | null;
  identityMatch: {
    status: "pending" | "matched" | "mismatch" | "manual_review";
    score: number | null;
    provider: string | null;
    checkedAt: string | null;
  };
  verificationAnalysis?: VerificationAnalysis | null;
};

export type SafeUser = {
  id: string;
  role: UserRole;
  name: string;
  phone: string;
  isCertified: boolean;
  certificateUrl: string | null;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  mechanicProfile?: MechanicProfile | null;
  ratingAvg?: number;
  ratingCount?: number;
  completedJobs?: number;
  complaintsCount?: number;
  wallet?: {
    currency: "PKR";
    availableBalance: number;
    lifetimeEarnings: number;
    commissionDue: number;
    commissionPaid: number;
    updatedAt?: string | null;
  } | null;
  providerState?: {
    isOnline: boolean;
    currentLocation?: {
      lat: number | null;
      lng: number | null;
      addressText: string | null;
      updatedAt?: string | null;
    } | null;
    activeRequestId?: string | null;
    lastSeenAt?: string | null;
  } | null;
};

export type AuthResponse = {
  ok: boolean;
  token: string;
  user: SafeUser;
};

