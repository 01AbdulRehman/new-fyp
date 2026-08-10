const crypto = require("crypto");

const ANALYZER_PROVIDER = "rapidassist-local-verification-analyzer-v1";

function result(key, label, status, message, weight) {
  return { key, label, status, message, weight };
}

function parseDataImage(value) {
  if (typeof value !== "string" || !value.startsWith("data:image/")) {
    return { ok: false, reason: "Missing or invalid image data" };
  }

  const match = value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return { ok: false, reason: "Image is not valid base64 data" };

  try {
    const buffer = Buffer.from(match[2], "base64");
    if (!buffer.length) return { ok: false, reason: "Image is empty" };

    return {
      ok: true,
      mimeType: match[1],
      byteLength: buffer.length,
      hash: crypto.createHash("sha256").update(buffer).digest("hex"),
      dimensions: readImageDimensions(buffer, match[1])
    };
  } catch {
    return { ok: false, reason: "Image could not be decoded" };
  }
}

function readImageDimensions(buffer, mimeType) {
  if (mimeType === "image/png" && buffer.length >= 24) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20)
    };
  }

  if ((mimeType === "image/jpeg" || mimeType === "image/jpg") && buffer.length >= 4) {
    return readJpegDimensions(buffer);
  }

  return null;
}

function readJpegDimensions(buffer) {
  let offset = 2;

  while (offset < buffer.length) {
    if (offset + 3 >= buffer.length) return null;
    if (buffer[offset] !== 0xff) return null;

    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);

    if (marker >= 0xc0 && marker <= 0xc3 && offset + 8 < buffer.length) {
      return {
        width: buffer.readUInt16BE(offset + 7),
        height: buffer.readUInt16BE(offset + 5)
      };
    }

    offset += 2 + length;
  }

  return null;
}

function imageCheck(key, label, value, options = {}) {
  const parsed = parseDataImage(value);
  if (!parsed.ok) return result(key, label, "fail", parsed.reason, options.required === false ? 0 : -18);

  if (parsed.byteLength < 20_000) {
    return result(key, label, "warning", "Image file is very small; admin should check quality manually.", -6);
  }

  const dimensions = parsed.dimensions;
  if (dimensions && (dimensions.width < 350 || dimensions.height < 350)) {
    return result(key, label, "warning", `Low image resolution (${dimensions.width}x${dimensions.height}).`, -6);
  }

  return result(key, label, "pass", "Image is present and readable.", 8);
}

function collectImageHashes(profile) {
  return [
    ["selfieUrl", "Selfie"],
    ["idCardFrontUrl", "ID front"],
    ["idCardBackUrl", "ID back"],
    ["workshopPhotoUrl", "Workshop photo"],
    ["certificateUrl", "Certificate"],
    ["drivingLicenseUrl", "Driving licence"]
  ]
    .map(([field, label]) => ({ field, label, parsed: parseDataImage(profile?.[field]) }))
    .filter((item) => item.parsed.ok);
}

function duplicateImageChecks(profile) {
  const seen = new Map();
  const checks = [];

  for (const image of collectImageHashes(profile)) {
    const previous = seen.get(image.parsed.hash);
    if (previous) {
      checks.push(
        result(
          `duplicate_${previous.field}_${image.field}`,
          "Duplicate image check",
          "fail",
          `${previous.label} and ${image.label} are the same uploaded image.`,
          -20
        )
      );
    } else {
      seen.set(image.parsed.hash, image);
    }
  }

  if (checks.length === 0) {
    checks.push(result("duplicate_images", "Duplicate image check", "pass", "No duplicate document images detected.", 8));
  }

  return checks;
}

function liveLocationCheck(profile) {
  const location = profile?.liveLocation || {};
  if (typeof location.lat === "number" && typeof location.lng === "number") {
    return result("live_location", "Live location", "pass", "Live location was captured during signup.", 8);
  }

  return result("live_location", "Live location", "warning", "Live location was not captured; admin should confirm service area.", -5);
}

function serviceDocumentChecks(profile) {
  if (profile?.serviceCategory === "mechanic") {
    const checks = [imageCheck("workshop_photo", "Workshop photo", profile.workshopPhotoUrl)];
    if (profile.certificateUrl) {
      checks.push(imageCheck("certificate", "Certificate", profile.certificateUrl, { required: false }));
    } else {
      checks.push(result("certificate", "Certificate", "warning", "Certificate is not provided; verify workshop and experience manually.", -3));
    }
    return checks;
  }

  return [imageCheck("driving_licence", "Driving licence", profile?.drivingLicenseUrl)];
}

function scoreChecks(checks) {
  const baseScore = 62;
  const raw = checks.reduce((sum, check) => sum + Number(check.weight || 0), baseScore);
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function analysisStatus(score, checks) {
  if (checks.some((check) => check.status === "fail") || score < 55) return "high_risk";
  if (checks.some((check) => check.status === "warning") || score < 75) return "manual_review";
  return "passed";
}

function riskLevel(score, status) {
  if (status === "high_risk" || score < 55) return "high";
  if (status === "manual_review" || score < 75) return "medium";
  return "low";
}

function summaryFor(status, score) {
  if (status === "passed") return `Evidence looks consistent. Admin approval is still required. Score ${score}/100.`;
  if (status === "manual_review") return `Evidence needs manual review before approval. Score ${score}/100.`;
  return `High-risk evidence detected. Reject or request resubmission unless manually confirmed. Score ${score}/100.`;
}

function analyzeProviderVerification(profile) {
  const checks = [
    imageCheck("selfie", "Selfie", profile?.selfieUrl),
    imageCheck("id_front", "ID card front", profile?.idCardFrontUrl),
    imageCheck("id_back", "ID card back", profile?.idCardBackUrl),
    ...serviceDocumentChecks(profile),
    ...duplicateImageChecks(profile),
    liveLocationCheck(profile)
  ];

  const score = scoreChecks(checks);
  const status = analysisStatus(score, checks);

  return {
    status,
    score,
    riskLevel: riskLevel(score, status),
    provider: ANALYZER_PROVIDER,
    summary: summaryFor(status, score),
    checks,
    analyzedAt: new Date()
  };
}

module.exports = { analyzeProviderVerification };
