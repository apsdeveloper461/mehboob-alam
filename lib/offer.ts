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
  /** The anchor on /hire, so "Who I build for" can point at one package. */
  id: string;
  name: string;
  /** Who the package is for, so a visitor can find theirs at a glance. */
  audience: string;
  /** One line on what the client ends up with. */
  gets: string;
  includes: string[];
  time: string;
  /** The launch price, held until the first five reviews. */
  price: string;
  /** The price after launch, shown struck through beside the launch price. */
  regular: string;
  /** Half up front and half on delivery, or three parts for the bigger builds. */
  payment: "half" | "thirds";
  /** The package most clients should start with. */
  main?: boolean;
};

export type PackageGroup = { title: string; intro: string; packages: Package[] };

/** Launch prices hold until this many reviews; then the regular prices apply. */
export const LAUNCH_NOTE = "Launch prices, held until my first five client reviews.";

/** The first paid step for bigger projects: cheap, fixed, and taken off the build. */
export const PRODUCT_PLAN = {
  name: "Product Plan",
  gets: "Three days to agree what to build: the screens, the risks and a fixed price for the whole job",
  price: "$150",
  regular: "$300",
  credit: "Taken off the build if you go ahead within 60 days.",
};

/** Sold in two groups: quick wins any business can say yes to, and products that take a month or more. */
export const PACKAGE_GROUPS: PackageGroup[] = [
  {
    title: "Quick wins",
    intro: "Fixed price, live in one to three weeks.",
    packages: [
      {
        id: "fix-and-finish",
        name: "Fix & Finish",
        audience: "For founders with an app built with AI tools",
        gets: "Your half-built app, working and ready to launch.",
        includes: ["Bugs found and fixed", "Missing screens finished", "Put online on your own domain"],
        time: "1 week",
        price: "$250",
        regular: "$400",
        payment: "half",
      },
      {
        id: "website-ai",
        name: "Website + AI",
        audience: "For small businesses in any field",
        gets: "A business website that takes bookings and answers questions for you.",
        includes: ["Fast site that works on phones", "Online booking and contact forms", "An AI chat helper trained on your business"],
        time: "2 weeks",
        price: "$600",
        regular: "$900",
        payment: "half",
        main: true,
      },
      {
        id: "ai-integrations",
        name: "AI & Integrations",
        audience: "For businesses of any size",
        gets: "AI and the tools you already pay for, joined up and doing work your team does by hand.",
        includes: ["Assistants that answer from your own documents", "Agents that draft, sort and follow up, with your approval", "Payments, CRM and accounting connected: Stripe, HubSpot, QuickBooks and more"],
        time: "2 to 3 weeks",
        price: "from $800",
        regular: "from $1,200",
        payment: "half",
      },
    ],
  },
  {
    title: "Products",
    intro: "Start with a Product Plan, then built in stages with a preview every week.",
    packages: [
      {
        id: "mvp-saas",
        name: "MVP & SaaS",
        audience: "For startups and founders",
        gets: "A first version of your product that people can sign up to and pay for.",
        includes: ["Sign-in, roles, dashboards and an admin", "Subscriptions and payments", "Hosted on AWS or Vercel, ready to grow"],
        time: "4 to 6 weeks",
        price: "from $1,500",
        regular: "from $3,000",
        payment: "thirds",
      },
      {
        id: "mobile-app",
        name: "Mobile App",
        audience: "For businesses and startups",
        gets: "One app for Android and iPhone, published in both stores.",
        includes: ["Built with React Native and Expo", "Sign-in, notifications and payments", "Works with your website or a new backend"],
        time: "4 to 6 weeks",
        price: "from $1,800",
        regular: "from $3,500",
        payment: "thirds",
      },
      {
        id: "custom-platform",
        name: "Custom Platform",
        audience: "For companies and teams in any industry",
        gets: "A portal, dashboard or internal tool built around how your business works.",
        includes: ["Customer, patient or staff portals", "Booking, forms, reports and approvals", "Built with privacy and secure access in mind"],
        time: "4 to 8 weeks",
        price: "from $2,000",
        regular: "from $4,000",
        payment: "thirds",
      },
    ],
  },
];

export const PACKAGES: Package[] = PACKAGE_GROUPS.flatMap((g) => g.packages);

/** Monthly work after launch, or instead of a project. */
export const CARE_PLAN = { name: "Care Plan", gets: "Updates, fixes and checks that the site stays up", price: "$50 a month", regular: "$99 a month" };
export const MONTHLY_DEVELOPER = {
  name: "Monthly Developer",
  gets: "A full-stack developer on your team each month, for new features, design to code and fixes",
  price: "from $1,500 a month",
  regular: "from $2,500 a month",
};

/** Fields already built for, shown so a business in any of them sees itself. */
export const INDUSTRIES = ["Clinics and health", "Education", "Real estate", "Shops and e-commerce", "Restaurants and salons", "Finance and payments", "Logistics", "Agencies"];

export const CLIENTS = [
  { who: "Small businesses", problem: "Bookings and messages missed after hours, and an old website.", answer: "Website + AI", href: "#website-ai" },
  { who: "Founders with an AI-built app", problem: "The app half works and can't launch.", answer: "Fix & Finish", href: "#fix-and-finish" },
  { who: "Startups with an idea", problem: "A product to show investors and first customers, soon.", answer: "MVP & SaaS", href: "#mvp-saas" },
  { who: "Teams drowning in busywork", problem: "Hours a week spent copying, replying and chasing.", answer: "AI & Integrations", href: "#ai-integrations" },
  { who: "Companies with their own way of working", problem: "Spreadsheets and paper where a proper tool should be.", answer: "Custom Platform", href: "#custom-platform" },
  { who: "Businesses with customers on phones", problem: "Customers want an app, not a website.", answer: "Mobile App", href: "#mobile-app" },
];

export const STEPS = [
  { title: `Free ${CALL_MINUTES}-minute call`, body: "You tell me what the business needs. I tell you what I would build and which package fits." },
  { title: "Fixed price in writing", body: "A short proposal within a day: what you get, the date, the price. Half is paid to start." },
  { title: "A preview every week", body: "You see the work as it grows and say what to change while it is still easy." },
  { title: "Launch and hand over", body: "It goes live, you pay the second half, and the code and accounts are yours." },
];

export const QUESTIONS = [
  { q: "How do I pay?", a: "Quick wins: half before work starts and half on delivery. Products: in three parts, as each stage is done." },
  { q: "Who owns the work?", a: "You do. Once it is paid for, the website or app, its code and its accounts are yours." },
  { q: "What happens after launch?", a: `You can take the ${CARE_PLAN.name} for ${CARE_PLAN.price}, keep me on as a ${MONTHLY_DEVELOPER.name.toLowerCase()}, or ask for changes when you need them.` },
  { q: "Can you work with my team or agency?", a: `Yes. The ${MONTHLY_DEVELOPER.name} works inside your repository and tools, and I also take contract and full-time roles.` },
  { q: "What if I don't know which package I need?", a: "Book the free call. If none of them fits, I will tell you, and price what you do need." },
];
