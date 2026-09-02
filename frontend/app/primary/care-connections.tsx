import { Redirect } from "expo-router";

/**
 * Managing care connections happens on the People tab, which reads the real
 * connections and shows what each caregiver can actually see. This route was a
 * second, non-functional copy of the same idea and now forwards there.
 */
export default function RedirectToPeople() {
  return <Redirect href={"/primary/people" as never} />;
}
