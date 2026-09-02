import { Redirect } from "expo-router";

/**
 * Per-person care reports are not an administrator capability: they contain
 * mood, sleep and stress information belonging to a specific person. This route
 * forwards to the system-health view instead.
 */
export default function RedirectToSystemHealth() {
  return <Redirect href={"/admin/reports" as never} />;
}
