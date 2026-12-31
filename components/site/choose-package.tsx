"use client";

import { Roll } from "./roll";

/** Fired when a visitor picks a package, so the contact form can select it. */
export const CHOOSE_PACKAGE = "choose-package";

/**
 * Takes the visitor to the contact form with this package already picked. Without
 * JavaScript it still goes to the form, and they pick the package there.
 */
export function ChoosePackage({ name, label, className = "btn btn-solid" }: { name: string; label: string; className?: string }) {
  return (
    <a href="#contact" data-magnet className={className} onClick={() => window.dispatchEvent(new CustomEvent(CHOOSE_PACKAGE, { detail: name }))}>
      <Roll>{`${label} ${name}`}</Roll>
    </a>
  );
}
