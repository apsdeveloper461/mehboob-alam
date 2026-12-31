import type { Offer, OfferPackage } from "@/lib/content/schema";

/**
 * What the /hire page sells. The packages, prices and the words around them are edited in
 * the CMS (Admin → Packages and prices); DEFAULT_OFFER is only the starting point, used
 * until the first save. The booking link stays in code because it must match Cal.com.
 */

/**
 * The Cal.com meeting clients book for a free call: "username/event". Its length, hours and
 * Google Meet link are set on cal.com, so CALL_MINUTES must match the meeting there.
 */
export const CAL_LINK = "mehboobalam/30min";

/** The same meeting as its own page, for anyone whose browser can't open the calendar here. */
export const BOOKING_URL = `https://cal.com/${CAL_LINK}`;

export const CALL_MINUTES = 30;

export const DEFAULT_OFFER: Offer = {
  title: "Websites, apps, MVPs and AI for businesses of every size",
  intro:
    "A fixed price before any work starts. Quick wins go live in one to three weeks, full products in four to eight, with a preview every week.",
  description: `Fixed-price websites, MVPs, mobile apps, custom platforms and AI integrations for small businesses, startups and companies in any field. Book a free ${CALL_MINUTES}-minute call.`,
  homeLine: "Looking for a fixed price?",
  packagesHeading: "Pick what you need",
  packagesIntro: "Every package has one price, agreed in writing before work starts. Not sure which fits? The free call sorts it out.",
  launchNote: "Launch prices, held until my first five client reviews.",
  productPlan: {
    name: "Product Plan",
    gets: "Three days to agree what to build: the screens, the risks and a fixed price for the whole job",
    price: "$150",
    regular: "$300",
    credit: "Taken off the build if you go ahead within 60 days.",
  },
  mainLabel: "Most small businesses start here",
  chooseLabel: "Choose",
  groups: [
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
          main: false,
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
          includes: [
            "Assistants that answer from your own documents",
            "Agents that draft, sort and follow up, with your approval",
            "Payments, CRM and accounting connected: Stripe, HubSpot, QuickBooks and more",
          ],
          time: "2 to 3 weeks",
          price: "from $800",
          regular: "from $1,200",
          payment: "half",
          main: false,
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
          main: false,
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
          main: false,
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
          main: false,
        },
      ],
    },
  ],
  ongoingHeading: "Keep it running",
  carePlan: { name: "Care Plan", gets: "Updates, fixes and checks that the site stays up", price: "$50 a month", regular: "$99 a month" },
  monthlyDeveloper: {
    name: "Monthly Developer",
    gets: "A full-stack developer on your team each month, for new features, design to code and fixes",
    price: "from $1,500 a month",
    regular: "from $2,500 a month",
  },
  clientsHeading: "Who I build for",
  clientsIntro: "From one-person shops to companies with their own teams, in any field.",
  industries: ["Clinics and health", "Education", "Real estate", "Shops and e-commerce", "Restaurants and salons", "Finance and payments", "Logistics", "Agencies"],
  clients: [
    { who: "Small businesses", problem: "Bookings and messages missed after hours, and an old website.", package: "website-ai" },
    { who: "Founders with an AI-built app", problem: "The app half works and can't launch.", package: "fix-and-finish" },
    { who: "Startups with an idea", problem: "A product to show investors and first customers, soon.", package: "mvp-saas" },
    { who: "Teams drowning in busywork", problem: "Hours a week spent copying, replying and chasing.", package: "ai-integrations" },
    { who: "Companies with their own way of working", problem: "Spreadsheets and paper where a proper tool should be.", package: "custom-platform" },
    { who: "Businesses with customers on phones", problem: "Customers want an app, not a website.", package: "mobile-app" },
  ],
  checkHeading: "Free website check",
  checkIntro: "See in about ten seconds how fast your site loads, whether it works on phones, and whether people can book or get in touch from it.",
  stepsHeading: "How a project runs",
  steps: [
    { title: `Free ${CALL_MINUTES}-minute call`, body: "You tell me what the business needs. I tell you what I would build and which package fits." },
    { title: "Fixed price in writing", body: "A short proposal within a day: what you get, the date, the price. Half is paid to start." },
    { title: "A preview every week", body: "You see the work as it grows and say what to change while it is still easy." },
    { title: "Launch and hand over", body: "It goes live, you pay the second half, and the code and accounts are yours." },
  ],
  bookHeading: "Pick a time for your free call",
  bookIntro: `${CALL_MINUTES} minutes on Google Meet. Times show in your own time zone, and the invite with the link lands in your email.`,
  proofHeading: "Recent work",
  questionsHeading: "Questions clients ask",
  questions: [
    { q: "How do I pay?", a: "Quick wins: half before work starts and half on delivery. Products: in three parts, as each stage is done." },
    { q: "Who owns the work?", a: "You do. Once it is paid for, the website or app, its code and its accounts are yours." },
    { q: "What happens after launch?", a: "You can take the Care Plan for $50 a month, keep me on as a monthly developer, or ask for changes when you need them." },
    { q: "Can you work with my team or agency?", a: "Yes. The Monthly Developer works inside your repository and tools, and I also take contract and full-time roles." },
    { q: "What if I don't know which package I need?", a: "Book the free call. If none of them fits, I will tell you, and price what you do need." },
  ],
};

/** Every package on /hire, in page order. */
export const packagesOf = (offer: Offer): OfferPackage[] => offer.groups.flatMap((g) => g.packages);

/** The first whole number in a price such as "from $1,500 a month". */
export const priceNumber = (price: string) => Number(price.replace(/[^\d]/g, "")) || 0;

/** Everything a deal or message can be about, with the launch price in dollars. */
export function dealPackages(offer: Offer): [name: string, usd: number][] {
  return [
    ...packagesOf(offer).map((p) => [p.name, priceNumber(p.price)] as [string, number]),
    [offer.productPlan.name, priceNumber(offer.productPlan.price)],
    [offer.carePlan.name, priceNumber(offer.carePlan.price)],
    [offer.monthlyDeveloper.name, priceNumber(offer.monthlyDeveloper.price)],
    ["Something else", 0],
  ];
}
