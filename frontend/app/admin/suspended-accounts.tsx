import { Redirect } from "expo-router";

/**
 * Suspended accounts.
 *
 * This was a separate hardcoded fixture of the same data the user directory now
 * serves from the API. Rather than maintain a second copy of the same list, it
 * redirects to the real directory with the filter pre-applied.
 */
export default function RedirectToFilteredUsers() {
  return <Redirect href={"/admin/users?status=suspended" as never} />;
}
