import { Redirect, useLocalSearchParams } from "expo-router";

/**
 * Completing a task happens on the task detail screen, which holds the real
 * completion form. This route existed as a separate mock-backed copy; it now
 * forwards so any saved link or notification deep-link still works.
 */
export default function RedirectToTaskDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();

  return <Redirect href={(id ? `/secondary/task/${id}` : "/secondary/tasks") as never} />;
}
