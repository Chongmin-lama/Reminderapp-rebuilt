import { Redirect } from "expo-router";

/**
 * The audit list already shows every field an entry holds, and the log
 * deliberately stores no further detail: IPs are hashed and metadata is
 * scrubbed at write time. A separate detail screen would have nothing to add.
 */
export default function RedirectToActivityLog() {
  return <Redirect href={"/admin/activity" as never} />;
}
