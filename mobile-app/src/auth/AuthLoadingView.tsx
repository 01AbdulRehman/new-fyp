import React from "react";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text } from "react-native";
import { colors } from "../theme/colors";

export function AuthLoadingView({ text = "Checking your session..." }: { text?: string }) {
  return (
    <SafeAreaView style={styles.safe}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>{text}</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  text: { marginTop: 12, color: colors.mutedText, fontSize: 13, fontWeight: "800" }
});
