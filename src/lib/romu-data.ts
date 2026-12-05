// ================= Users =================
export interface UserItem {
  id: string;
  name: string;
  email: string;
  initials: string;
  plan: "Yearly" | "Free trial" | "Monthly";
  status: "subscribed" | "on_trial" | "cancels" | "expired" | "blocked";
  statusLabel: string;
  renewsEnds: string;
  sessions: number;
  lastActive: string;
  store: "Apple App Store" | "Google Play";
  joinedDate: string;
  device?: string;
  country?: string;
  totalTimeMinutes?: number;
  streakDays?: number;
  favouritesCount?: number;
  firstCharge?: string;
  priceNote?: string;
}

export const INITIAL_USERS: UserItem[] = [
  {
    id: "u1",
    name: "Ieva Kazlauskienė",
    email: "ieva.k@gmail.com",
    initials: "IK",
    plan: "Yearly",
    status: "subscribed",
    statusLabel: "Subscribed",
    renewsEnds: "12 Mar 2027",
    sessions: 128,
    lastActive: "2 hours ago",
    store: "Apple App Store",
    joinedDate: "12 Mar 2025",
    device: "iPhone · iOS 19.1",
    country: "Lithuania",
    totalTimeMinutes: 1420,
    streakDays: 14,
    favouritesCount: 8,
    firstCharge: "€59.99 on 12 Mar",
  },
  {
    id: "u2",
    name: "Tomas Baltiūnas",
    email: "tomas.b@outlook.com",
    initials: "TB",
    plan: "Free trial",
    status: "on_trial",
    statusLabel: "Day 5 of 7",
    renewsEnds: "2 Oct 2026",
    sessions: 4,
    lastActive: "Today",
    store: "Apple App Store",
    joinedDate: "27 Sep 2026",
    device: "iPhone · iOS 19.2",
    country: "Lithuania",
    totalTimeMinutes: 46,
    streakDays: 3,
    favouritesCount: 2,
    firstCharge: "€59.99 on 2 Oct",
  },
  {
    id: "u3",
    name: "Greta Simonaitytė",
    email: "greta.s@gmail.com",
    initials: "GS",
    plan: "Monthly",
    status: "subscribed",
    statusLabel: "Subscribed",
    renewsEnds: "14 Oct 2026",
    sessions: 61,
    lastActive: "Yesterday",
    store: "Google Play",
    joinedDate: "14 Jun 2026",
    device: "Pixel 9 · Android 16",
    country: "Lithuania",
    totalTimeMinutes: 520,
    streakDays: 7,
    favouritesCount: 5,
    firstCharge: "€11.99 on 14 Jun",
  },
  {
    id: "u4",
    name: "Mantas Jankauskas",
    email: "mantas.j@icloud.com",
    initials: "MJ",
    plan: "Free trial",
    status: "on_trial",
    statusLabel: "Day 2 of 7",
    renewsEnds: "5 Oct 2026",
    sessions: 2,
    lastActive: "5 hours ago",
    store: "Apple App Store",
    joinedDate: "30 Sep 2026",
    device: "iPhone · iOS 19.0",
    country: "Lithuania",
    totalTimeMinutes: 18,
    streakDays: 2,
    favouritesCount: 1,
    firstCharge: "€59.99 on 5 Oct",
  },
  {
    id: "u5",
    name: "Rasa Petrauskienė",
    email: "rasa.p@gmail.com",
    initials: "RP",
    plan: "Yearly",
    status: "cancels",
    statusLabel: "Cancels 4 Jan",
    renewsEnds: "4 Jan 2027",
    sessions: 212,
    lastActive: "3 days ago",
    store: "Apple App Store",
    joinedDate: "4 Jan 2025",
    device: "iPad · iPadOS 19.0",
    country: "Lithuania",
    totalTimeMinutes: 2840,
    streakDays: 0,
    favouritesCount: 12,
    firstCharge: "€59.99 on 4 Jan",
  },
  {
    id: "u6",
    name: "Lukas Vaitkus",
    email: "lukas.v@gmail.com",
    initials: "LV",
    plan: "Monthly",
    status: "expired",
    statusLabel: "Expired",
    renewsEnds: "2 Sep 2026",
    sessions: 38,
    lastActive: "3 weeks ago",
    store: "Google Play",
    joinedDate: "2 May 2026",
    device: "Samsung S25",
    country: "Lithuania",
    totalTimeMinutes: 340,
    streakDays: 0,
    favouritesCount: 3,
  },
  {
    id: "u7",
    name: "Aistė Norūnienė",
    email: "aiste.n@yahoo.com",
    initials: "AN",
    plan: "Free trial",
    status: "expired",
    statusLabel: "Expired",
    renewsEnds: "18 Sep 2026",
    sessions: 3,
    lastActive: "1 week ago",
    store: "Apple App Store",
    joinedDate: "11 Sep 2026",
    device: "iPhone · iOS 18.5",
    country: "Lithuania",
    totalTimeMinutes: 24,
    streakDays: 0,
    favouritesCount: 0,
  },
  {
    id: "u8",
    name: "Darius Petraitis",
    email: "darius.p@gmail.com",
    initials: "DP",
    plan: "Monthly",
    status: "blocked",
    statusLabel: "Blocked",
    renewsEnds: "—",
    sessions: 9,
    lastActive: "12 Sep 2026",
    store: "Apple App Store",
    joinedDate: "1 Aug 2026",
    device: "iPhone · iOS 19.0",
    country: "Lithuania",
    totalTimeMinutes: 85,
    streakDays: 0,
    favouritesCount: 1,
  },
];

// ================= Earnings & Payments =================
export interface PaymentItem {
  id: string;
  customer: string;
  customerEmail: string;
  initials: string;
  date: string;
  plan: "Yearly" | "Monthly";
  store: "Apple" | "Google";
  type: "Renewal" | "New" | "Refund";
  amount: string;
  isRefund?: boolean;
}

export const INITIAL_PAYMENTS: PaymentItem[] = [
  {
    id: "p1",
    customer: "Ieva Kazlauskienė",
    customerEmail: "ieva.k@gmail.com",
    initials: "IK",
    date: "26 Sep",
    plan: "Yearly",
    store: "Apple",
    type: "Renewal",
    amount: "€59.99",
  },
  {
    id: "p2",
    customer: "Greta Simonaitytė",
    customerEmail: "greta.s@gmail.com",
    initials: "GS",
    date: "24 Sep",
    plan: "Monthly",
    store: "Google",
    type: "New",
    amount: "€11.99",
  },
  {
    id: "p3",
    customer: "Jonas Kairys",
    customerEmail: "jonas.k@gmail.com",
    initials: "JK",
    date: "22 Sep",
    plan: "Yearly",
    store: "Apple",
    type: "New",
    amount: "€59.99",
  },
  {
    id: "p4",
    customer: "Eglė Vasiliauskaitė",
    customerEmail: "egle.v@icloud.com",
    initials: "EV",
    date: "21 Sep",
    plan: "Monthly",
    store: "Apple",
    type: "Renewal",
    amount: "€11.99",
  },
  {
    id: "p5",
    customer: "Paulius Stonys",
    customerEmail: "paulius.s@gmail.com",
    initials: "PS",
    date: "19 Sep",
    plan: "Monthly",
    store: "Google",
    type: "Renewal",
    amount: "€11.99",
  },
  {
    id: "p6",
    customer: "Rasa Petrauskienė",
    customerEmail: "rasa.p@gmail.com",
    initials: "RP",
    date: "18 Sep",
    plan: "Yearly",
    store: "Apple",
    type: "Refund",
    amount: "-€59.99",
    isRefund: true,
  },
];
