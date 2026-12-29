/**
 * What the /hire page sells. Kept in code, like the films, because it changes with the growth plan
 * rather than with the projects in the CMS.
 */

/**
 * The Cal.com meeting clients book for a free call: "username/event". Its length, hours and
 * Google Meet link are set on cal.com, so CALL_MINUTES must match the meeting there.
 */
export const CAL_LINK = "mehboobalam/30min";

/** The same meeting as its own page, for anyone whose browser can't open the calendar here. */
export const BOOKING_URL = `https://cal.com/${CAL_LINK}`;

export const CALL_MINUTES = 30;

export type Package = {
  name: string;
  /** One line on what the client ends up with. */
  gets: string;
  includes: string[];
  time: string;
  price: string;
  /** The package most clients should start with. */
  main?: boolean;
};

export const PACKAGES: Package[] = [
  {
    name: "Fix & Finish",
    gets: "Your app built with AI tools, working and ready to launch.",
    includes: ["Bugs found and fixed", "Missing screens finished", "Put online on your own domain"],
    time: "1 week",
    price: "$250",
  },
  {
    name: "Website + AI",
    gets: "A business website that takes bookings and answers questions for you.",
    includes: ["Fast site that works on phones", "Online booking and contact forms", "An AI chat helper trained on your business"],
    time: "2 weeks",
    price: "$600",
    main: true,
  },
  {
    name: "Custom App",
    gets: "A web app, patient portal, or an app for Android and iPhone.",
    includes: ["Sign-in, dashboards and payments", "Built around how your team works", "Paid in three parts as it grows"],
    time: "3 to 4 weeks",
    price: "from $1,500",
  },
];

export const CARE_PLAN = { name: "Care Plan", gets: "Updates and fixes after launch", price: "$50 a month" };

export const CLIENTS = [
  { who: "Clinics and practices", problem: "An old website and every booking made by phone.", answer: "Website + AI" },
  { who: "Founders with an AI-built app", problem: "The app half works and can't launch.", answer: "Fix & Finish" },
  { who: "Salons, shops and restaurants", problem: "Messages and bookings missed after hours.", answer: "Website + AI" },
];

export const STEPS = [
  { title: `Free ${CALL_MINUTES}-minute call`, body: "You tell me what the business needs. I tell you what I would build and which package fits." },
  { title: "Fixed price in writing", body: "A short proposal within a day: what you get, the date, the price. Half is paid to start." },
  { title: "A preview every week", body: "You see the work as it grows and say what to change while it is still easy." },
  { title: "Launch and hand over", body: "It goes live, you pay the second half, and the code and accounts are yours." },
];

export const QUESTIONS = [
  { q: "How do I pay?", a: "Half before work starts and half on delivery. A Custom App is paid in three parts." },
  { q: "Who owns the work?", a: "You do. Once it is paid for, the website or app, its code and its accounts are yours." },
  { q: "What happens after launch?", a: `You can take the ${CARE_PLAN.name} for ${CARE_PLAN.price}, or ask for changes when you need them.` },
  { q: "What if I don't know which package I need?", a: "Book the free call. If none of them fits, I will tell you, and price what you do need." },
];
