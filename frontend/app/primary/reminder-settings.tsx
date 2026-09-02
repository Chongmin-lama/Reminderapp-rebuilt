import { Redirect } from "expo-router";

/**
 * Reminder timing, snooze limits and the missed-task threshold are properties
 * of a specific task rather than a global preference, so they are configured
 * where a task is chosen. This route forwards to the task list.
 *
 * Account-wide notification preferences live in Settings, not here.
 */
export default function RedirectToTasks() {
  return <Redirect href={"/primary/tasks" as never} />;
}
