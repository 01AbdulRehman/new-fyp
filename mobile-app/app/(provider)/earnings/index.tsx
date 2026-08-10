import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppShell, BottomNav, Card, IconBox, Metric, StatusPill } from "../../../src/ui/components";
import { useAuth } from "../../../src/auth/AuthProvider";
import { getProviderEarnings, getProviderWallet } from "../../../src/requests/requests.api";
import type { ProviderEarnings, ProviderWallet, WalletTransaction } from "../../../src/requests/requests.types";
import { ui } from "../../../src/ui/system";

function providerAmount(request: ProviderEarnings["recent"][number]) {
  return request.payment?.providerEarning ?? Math.round((request.estimate?.total || 0) * 0.9);
}

function commissionAmount(request: ProviderEarnings["recent"][number]) {
  return request.payment?.platformCommission ?? Math.round((request.estimate?.total || 0) * 0.1);
}

function transactionTitle(transaction: WalletTransaction) {
  if (transaction.type === "job_earning") return "Job earning";
  if (transaction.type === "commission_due") return "Commission to pay";
  return "Paid to RapidAssist";
}

function transactionTone(transaction: WalletTransaction): "success" | "warning" | "primary" {
  if (transaction.type === "job_earning") return "success";
  if (transaction.type === "commission_due") return "warning";
  return "primary";
}

function transactionSign(transaction: WalletTransaction) {
  if (transaction.type === "job_earning") return "+";
  if (transaction.type === "commission_paid") return "-";
  return "";
}

export default function ProviderEarnings() {
  const { token } = useAuth();
  const [earnings, setEarnings] = useState<ProviderEarnings | null>(null);
  const [walletData, setWalletData] = useState<ProviderWallet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!token) return;
      try {
        const [nextEarnings, nextWallet] = await Promise.all([
          getProviderEarnings(token),
          getProviderWallet(token)
        ]);
        setEarnings(nextEarnings);
        setWalletData(nextWallet);
      } catch (e: any) {
        setError(e?.response?.data?.message || e?.message || "Failed to load wallet");
      }
    }
    load();
  }, [token]);

  return (
    <View style={{ flex: 1 }}>
      <AppShell title="Wallet" subtitle="Your earnings and RapidAssist commission.">
        <View style={styles.metrics}>
          <Metric label="Your Earnings" value={`PKR ${walletData?.wallet.availableBalance?.toLocaleString() || 0}`} icon="cash" />
          <Metric label="To Pay" value={`PKR ${walletData?.wallet.commissionDue?.toLocaleString() || 0}`} icon="alert-circle" />
        </View>
        <View style={styles.metrics}>
          <Metric label="Paid" value={`PKR ${walletData?.wallet.commissionPaid?.toLocaleString() || 0}`} icon="checkmark-circle" />
          <Metric label="This week" value={`PKR ${earnings?.week?.toLocaleString() || 0}`} icon="trending-up" />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.section}>Recent Activity</Text>
        {(walletData?.transactions || []).map((transaction) => (
          <Card key={transaction.id} style={styles.row}>
            <IconBox icon={transaction.type === "job_earning" ? "wallet" : transaction.type === "commission_due" ? "alert-circle" : "checkmark-circle"} tone={transactionTone(transaction)} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{transactionTitle(transaction)}</Text>
              <Text style={styles.meta}>{transaction.note || "Wallet activity"}</Text>
            </View>
            <StatusPill label={`${transactionSign(transaction)}PKR ${transaction.amount.toLocaleString()}`} tone={transactionTone(transaction)} />
          </Card>
        ))}
        {!walletData?.transactions?.length ? (
          <Card style={styles.row}>
            <IconBox icon="wallet" />
            <Text style={styles.title}>No wallet activity yet</Text>
          </Card>
        ) : null}

        <Text style={styles.section}>Completed Jobs</Text>
        {(earnings?.recent || []).map((request) => (
          <Card key={request.id} style={styles.row}>
            <IconBox icon="receipt" />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{request.category.replace("_", " ").toUpperCase()}</Text>
              <Text style={styles.meta}>{request.pickupLocation?.addressText || "Completed job"}</Text>
              <Text style={styles.meta}>RapidAssist commission: PKR {commissionAmount(request).toLocaleString()}</Text>
            </View>
            <StatusPill label={`PKR ${providerAmount(request).toLocaleString()}`} tone="success" />
          </Card>
        ))}
        {!earnings?.recent?.length ? (
          <Card style={styles.row}>
            <IconBox icon="receipt" />
            <Text style={styles.title}>No completed jobs yet</Text>
          </Card>
        ) : null}
      </AppShell>
      <BottomNav role="provider" active="Earn" />
    </View>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: "row", gap: 12, marginBottom: 14 },
  section: { marginTop: 4, marginBottom: 10, color: ui.colors.text, fontSize: 16, fontWeight: "900" },
  row: { marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: ui.colors.text, fontSize: 14, fontWeight: "900" },
  meta: { marginTop: 3, color: ui.colors.muted, fontSize: 12, fontWeight: "700" },
  error: { color: ui.colors.danger, fontSize: 12, fontWeight: "800", marginBottom: 10 }
});
