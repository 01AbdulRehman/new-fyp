import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../../src/auth/AuthProvider";
import { AppShell, Card, IconBox, PrimaryButton, StatusPill } from "../../../src/ui/components";
import { ui } from "../../../src/ui/system";
import type { VerificationAnalysis } from "../../../src/auth/auth.types";

function docsFor(category?: string | null) {
  const baseDocs = [
    { label: "Real-time selfie", icon: "person-circle" as const },
    { label: "ID card front", icon: "card" as const },
    { label: "ID card back", icon: "card" as const }
  ];

  if (category === "mechanic") {
    return [
      ...baseDocs,
      { label: "Workshop photo", icon: "business" as const },
      { label: "Certificate", icon: "document-text" as const }
    ];
  }

  return [...baseDocs, { label: "Driving licence", icon: "card" as const }];
}

function providerLabel(category?: string | null) {
  if (category === "fuel_delivery") return "Fuel delivery rider";
  if (category === "towing") return "Towing driver";
  return "Mechanic";
}

function verificationTitle(status?: string | null) {
  if (status === "verified") return "Verified provider";
  if (status === "rejected") return "Verification rejected";
  return "Manual review pending";
}

function verificationTone(status?: string | null): "success" | "danger" | "warning" {
  if (status === "verified") return "success";
  if (status === "rejected") return "danger";
  return "warning";
}

function riskTone(riskLevel?: string | null): "success" | "danger" | "warning" {
  if (riskLevel === "low") return "success";
  if (riskLevel === "high") return "danger";
  return "warning";
}

function reviewLabel(riskLevel?: string | null) {
  if (riskLevel === "low") return "Looks okay";
  if (riskLevel === "high") return "Needs attention";
  return "Admin review";
}

function checkLabel(status?: string | null) {
  if (status === "pass") return "Looks clear";
  if (status === "fail") return "Upload again";
  return "Admin will check";
}

function checkColor(status?: string | null) {
  if (status === "pass") return ui.colors.success;
  if (status === "fail") return ui.colors.danger;
  return ui.colors.warning;
}

function analysisSubtitle(analysis?: VerificationAnalysis | null) {
  if (!analysis) return "Your documents are saved. Admin will check them before approval.";
  if (analysis.riskLevel === "low") return "Your uploaded documents look clear. Admin still needs to approve your account.";
  if (analysis.riskLevel === "high") return "Some uploaded documents need attention. Admin may ask you to upload clearer photos.";
  return "Your documents are saved. Admin will manually check them before approval.";
}

export default function ProviderVerification() {
  const { user } = useAuth();
  const serviceCategory = user?.mechanicProfile?.serviceCategory;
  const analysis = user?.mechanicProfile?.verificationAnalysis;
  const docs = docsFor(serviceCategory);

  return (
    <AppShell title="Verification" subtitle="Provider identity and service documents.">
      <Card style={styles.summary}>
        <IconBox icon="shield-checkmark" tone={verificationTone(user?.verificationStatus)} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{verificationTitle(user?.verificationStatus)}</Text>
          <Text style={styles.text}>
            Your {providerLabel(serviceCategory).toLowerCase()} documents are saved and waiting for admin approval.
          </Text>
        </View>
        <StatusPill label={user?.verificationStatus || "pending"} tone={verificationTone(user?.verificationStatus)} />
      </Card>

      <Card style={styles.analysisCard}>
        <View style={styles.analysisHeader}>
          <View style={styles.scoreBox}>
            <Text style={styles.score}>{analysis?.score ?? "--"}</Text>
            <Text style={styles.scoreLabel}>Score</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.analysisTitle}>Document check</Text>
            <Text style={styles.text}>{analysisSubtitle(analysis)}</Text>
          </View>
          <StatusPill label={reviewLabel(analysis?.riskLevel)} tone={riskTone(analysis?.riskLevel)} />
        </View>
        <View style={styles.checks}>
          {(analysis?.checks || []).slice(0, 6).map((check) => (
            <View key={check.key} style={styles.checkRow}>
              <View style={[styles.checkDot, { backgroundColor: checkColor(check.status) }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.checkLabel}>{check.label}</Text>
                <Text style={styles.checkMessage}>{checkLabel(check.status)}</Text>
              </View>
            </View>
          ))}
          {!analysis?.checks?.length ? (
            <Text style={styles.text}>Admin will review your uploaded documents soon.</Text>
          ) : null}
        </View>
      </Card>

      {docs.map((item) => (
        <Card key={item.label} style={styles.row}>
          <IconBox icon={item.icon} tone={item.label === "Driving licence" ? "primary" : "success"} />
          <Text style={styles.doc}>{item.label}</Text>
          <StatusPill label="Saved" tone="success" />
        </Card>
      ))}
      <PrimaryButton title="Update Documents" variant="outline" />
    </AppShell>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  title: { color: ui.colors.text, fontSize: 15, fontWeight: "900" },
  text: { marginTop: 3, color: ui.colors.muted, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  analysisCard: { marginBottom: 12 },
  analysisHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  analysisTitle: { color: ui.colors.text, fontSize: 15, fontWeight: "900" },
  scoreBox: { width: 62, minHeight: 58, borderRadius: 14, backgroundColor: ui.colors.surfaceAlt, alignItems: "center", justifyContent: "center" },
  score: { color: ui.colors.text, fontSize: 22, fontWeight: "900" },
  scoreLabel: { marginTop: 2, color: ui.colors.muted, fontSize: 10, fontWeight: "900" },
  checks: { marginTop: 12, gap: 9 },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  checkDot: { marginTop: 4, width: 8, height: 8, borderRadius: 4 },
  checkLabel: { color: ui.colors.text, fontSize: 12, fontWeight: "900" },
  checkMessage: { marginTop: 2, color: ui.colors.muted, fontSize: 11, fontWeight: "700", lineHeight: 15 },
  row: { marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  doc: { flex: 1, color: ui.colors.text, fontSize: 14, fontWeight: "900" }
});
