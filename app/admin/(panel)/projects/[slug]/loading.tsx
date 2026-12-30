import { FormPageSkeleton } from "@/components/blocks/skeletons";

/** Shown while the project editor gets its data. */
export default function Loading() {
  return <FormPageSkeleton fields={10} />;
}
