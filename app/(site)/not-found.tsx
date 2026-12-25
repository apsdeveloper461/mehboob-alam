import Link from "next/link";
import { Heading } from "@/components/site/heading";

export default function NotFound() {
  return (
    <div className="shell py-28 md:py-40">
      {/* A metadata export works on the server here, but the title is lost once the page wakes up. */}
      <title>Page not found</title>
      <Heading as="h1" className="display text-5xl md:text-8xl">
        This page isn’t here
      </Heading>
      <p className="mt-5 max-w-[48ch] text-xl">The address may have changed when I rebuilt the site. The project you want is probably in the full list.</p>
      <Link href="/work" data-magnet className="btn btn-solid mt-9">
        See all work
      </Link>
    </div>
  );
}
