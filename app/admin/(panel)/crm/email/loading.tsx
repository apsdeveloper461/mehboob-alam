import { FormPageSkeleton } from "@/components/blocks/skeletons";

/** Shown while the email settings gets its data. */
export default function Loading() {
  return <FormPageSkeleton fields={8} />;
}
