/** Written out by hand, because servers and browsers can disagree on number formats. */
export const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ",");
