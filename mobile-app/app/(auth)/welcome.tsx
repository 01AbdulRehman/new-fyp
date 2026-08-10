import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { PrimaryButton, StatusPill } from "../../src/ui/components";

export default function Welcome() {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="car-sport" size={26} color="white" />
            </View>
            <View>
              <Text style={styles.brand}>RapidAssist</Text>
              <Text style={styles.tagline}>Roadside help in seconds</Text>
            </View>
          </View>

          <View style={styles.hero}>
            <StatusPill label="User + Provider App" />
            <Text style={styles.title}>Fast roadside help</Text>
            <Text style={styles.subtitle}>Request help or accept verified jobs from one app.</Text>
            <View style={styles.heroArt}>
              <View style={styles.mapGrid}>
                <View style={styles.mapLineOne} />
                <View style={styles.mapLineTwo} />
              </View>
              <View style={styles.route} />
              <View style={styles.destination}>
                <Ionicons name="location" size={17} color="white" />
              </View>
              <View style={styles.car}>
                <Ionicons name="car" size={25} color="white" />
              </View>
              <View style={styles.helpMarker}>
                <Ionicons name="construct" size={16} color={colors.primary} />
              </View>
            </View>
          </View>

        </View>

        <View style={styles.actions}>
          <PrimaryButton title="Login" icon="log-in" style={styles.actionButton} onPress={() => router.push("/(auth)/login")} />
          <PrimaryButton title="Create Account" icon="person-add" variant="dark" style={styles.actionButton} onPress={() => router.push("/(auth)/signup")} />
          <Pressable onPress={() => router.push("/(auth)/signup")} style={styles.providerLink}>
            <Text style={styles.providerText}>Register as provider</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const colors = {
  bg: "#F7F8FC",
  surface: "#FFFFFF",
  border: "#E5E7EB",
  lightBlue: "#DBEAFE",
  primary: "#2563EB",
  primaryDark: "#111827",
  text: "#111827",
  muted: "#6B7280"
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 22,
    justifyContent: "space-between",
    gap: 20
  },
  content: { flexShrink: 1 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: {
    width: 50,
    height: 50,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4
  },
  brand: { color: colors.text, fontSize: 23, fontWeight: "900", letterSpacing: 0 },
  tagline: { marginTop: 3, color: colors.muted, fontSize: 12, fontWeight: "800" },
  hero: { marginTop: 22 },
  title: { marginTop: 16, color: colors.text, fontSize: 34, lineHeight: 39, fontWeight: "900", letterSpacing: 0 },
  subtitle: { marginTop: 8, color: colors.muted, fontSize: 15, lineHeight: 22, fontWeight: "700" },
  heroArt: {
    marginTop: 18,
    height: 138,
    borderRadius: 24,
    backgroundColor: colors.lightBlue,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "#1E3A8A",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 2
  },
  mapGrid: { ...StyleSheet.absoluteFillObject, opacity: 0.85 },
  mapLineOne: {
    position: "absolute",
    left: -34,
    top: 32,
    width: 260,
    height: 54,
    borderRadius: 40,
    borderWidth: 14,
    borderColor: "rgba(37, 99, 235, 0.12)",
    transform: [{ rotate: "-16deg" }]
  },
  mapLineTwo: {
    position: "absolute",
    right: -38,
    bottom: 16,
    width: 220,
    height: 46,
    borderRadius: 34,
    borderWidth: 12,
    borderColor: "rgba(17, 24, 39, 0.08)",
    transform: [{ rotate: "-18deg" }]
  },
  route: {
    position: "absolute",
    left: 42,
    right: 54,
    top: 74,
    height: 8,
    borderRadius: 999,
    backgroundColor: "rgba(37, 99, 235, 0.22)",
    transform: [{ rotate: "-10deg" }]
  },
  destination: {
    position: "absolute",
    right: 52,
    top: 34,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryDark,
    alignItems: "center",
    justifyContent: "center"
  },
  car: {
    position: "absolute",
    left: 56,
    top: 72,
    width: 50,
    height: 50,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  helpMarker: {
    position: "absolute",
    right: 116,
    bottom: 28,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  actions: { gap: 10 },
  actionButton: { height: 56, borderRadius: 18 },
  providerLink: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  providerText: { color: colors.primary, fontSize: 14, fontWeight: "900" }
});
