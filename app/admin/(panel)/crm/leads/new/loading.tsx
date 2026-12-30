import { FormPageSkeleton } from "@/components/blocks/skeletons";

/** Shown while the new lead form gets its data. */
export default function Loading() {
  return <FormPageSkeleton fields={8} />;
}
