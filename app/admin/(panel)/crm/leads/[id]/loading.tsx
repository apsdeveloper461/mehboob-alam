import { FormPageSkeleton } from "@/components/blocks/skeletons";

/** Shown while a lead's page gets its data. */
export default function Loading() {
  return <FormPageSkeleton fields={8} />;
}
