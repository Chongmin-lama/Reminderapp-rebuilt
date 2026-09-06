/**
 * This screen is a redirect. The real export lives in the Reports tab
 * (primary/(tabs)/reports.tsx), which has the full PDF/CSV download flow
 * with proper bearer-token attachment.
 *
 * Navigating here from anywhere in the app sends the user straight to that
 * screen so there is one authoritative export path.
 */
import { useEffect } from "react";
import { router } from "expo-router";

export default function PrimaryExportReportScreen() {
  useEffect(() => {
    router.replace("/primary/(tabs)/reports" as never);
  }, []);
  return null;
}
