/**
 * The admin and the portals have their own light or dark choice, apart from the
 * public site's. It lives in a cookie, so the server draws each page in the
 * right theme and nothing flashes. Documents stay light whatever is chosen.
 */
export const PANEL_THEME_COOKIE = "panel-theme";

export type PanelTheme = "light" | "dark";

export const toPanelTheme = (value: string | undefined): PanelTheme => (value === "dark" ? "dark" : "light");
