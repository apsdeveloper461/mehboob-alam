import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="shell py-28 md:py-40">
      <h1 className="display text-5xl md:text-8xl">This page isn&rsquo;t here</h1>
      <p className="mt-5 max-w-[48ch] text-xl">The address may have changed when I rebuilt the site. The project you want is probably in the full list.</p>
      <Link href="/work" className="btn btn-solid mt-9">
        See all work
      </Link>
    </div>
  );
}
