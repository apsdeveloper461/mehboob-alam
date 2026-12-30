import { FormPageSkeleton } from "@/components/blocks/skeletons";

/** Shown while this editor gets its data. */
export default function Loading() {
  return <FormPageSkeleton fields={6} />;
}
