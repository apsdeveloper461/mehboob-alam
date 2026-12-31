"use client";

/** Fired when a visitor picks a package, so the contact form can select it. */
export const CHOOSE_PACKAGE = "choose-package";

/**
 * A package's name as a link that covers its whole card or row: clicking anywhere on the
 * package takes the visitor to the contact form with it already picked. The parent needs
 * `relative` (and the `group` class for hover styles). Without JavaScript it still goes
 * to the form, and they pick the package there.
 */
export function PackageLink({ name, label }: { name: string; label: string }) {
  return (
    <a
      href="#contact"
      className="after:absolute after:inset-0 after:z-10 after:cursor-pointer after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-current"
      onClick={() => window.dispatchEvent(new CustomEvent(CHOOSE_PACKAGE, { detail: name }))}
    >
      <span className="sr-only">{label} </span>
      {name}
    </a>
  );
}
