export interface MeditationItem {
  id: string;
  title: string;
  author: string;
  actionNote: string;
  category: "For sleep" | "For mornings" | "Calm down" | "Overthinking";
  duration: string;
  status: "published" | "draft";
  placement: "Featured" | "Recommended" | "—";
  updated: string;
  gradient: { from: string; to: string };
  description?: string;
  audioFile?: string;
  audioSize?: string;
  coverImage?: string;
}

export interface BreathingItem {
  id: string;
  title: string;
  subtitle: string;
  pattern: string; // e.g. "4 — 2 — 6"
  durations: string; // e.g. "1 · 3 · 5 min"
  status: "published" | "draft";
  placement: "Featured" | "Recommended" | "—";
  updated: string;
  iconBg: string;
  iconColor: string;
  inhale?: number;
  hold1?: number;
  exhale?: number;
  hold2?: number;
  sessionLengths?: string[];
}

export const INITIAL_MEDITATIONS: MeditationItem[] = [
  {
    id: "1",
    title: "Letting go of the day",
    author: "Elena Rostova",
    actionNote: "Cover replaced",
    category: "For sleep",
    duration: "14:20",
    status: "published",
    placement: "Featured",
    updated: "2 hours ago",
    gradient: { from: "#E59F71", to: "#F3D5B5" },
    description:
      "Let the day loosen its hold. This gentle wind-down guides you out of your thoughts and into your body, softening each part of you, one breath at a time.",
    audioFile: "letting-go-of-the-day.m4a",
    audioSize: "12.4 MB · AAC 128 kbps",
  },
  {
    id: "2",
    title: "A softer morning",
    author: "Marta Vaitkutė",
    actionNote: "Audio uploaded",
    category: "For mornings",
    duration: "8:05",
    status: "draft",
    placement: "—",
    updated: "Yesterday",
    gradient: { from: "#B8B57F", to: "#DBD8A8" },
    description: "Ease gently into your waking state with mindful presence and calm grounding.",
  },
  {
    id: "3",
    title: "When you can't settle",
    author: "Elena Rostova",
    actionNote: "Published",
    category: "Calm down",
    duration: "7:12",
    status: "published",
    placement: "Recommended",
    updated: "2 days ago",
    gradient: { from: "#7A9AA8", to: "#A7C2CF" },
    description: "When nervous energy is running high, this grounded session anchors you back to the present.",
  },
  {
    id: "4",
    title: "Quiet the loop",
    author: "Jonas Petrauskas",
    actionNote: "Description edited",
    category: "Overthinking",
    duration: "6:40",
    status: "published",
    placement: "Recommended",
    updated: "3 days ago",
    gradient: { from: "#D48B77", to: "#EDBEB2" },
    description: "Step off the runaway thought train and return to the steady rhythm of your breathing.",
  },
  {
    id: "5",
    title: "Coming back to yourself",
    author: "Marta Vaitkutė",
    actionNote: "Created",
    category: "Calm down",
    duration: "10:00",
    status: "draft",
    placement: "—",
    updated: "5 days ago",
    gradient: { from: "#BDB09B", to: "#DCD4C7" },
    description: "A gentle reconnecting meditation to center yourself after demanding tasks.",
  },
  {
    id: "6",
    title: "Evening body scan",
    author: "Elena Rostova",
    actionNote: "Moved to For sleep",
    category: "For sleep",
    duration: "18:30",
    status: "published",
    placement: "Recommended",
    updated: "1 week ago",
    gradient: { from: "#8D9DA8", to: "#B3C3CF" },
    description: "Progressively release tension from the crown of your head to the soles of your feet.",
  },
  {
    id: "7",
    title: "Ten minutes to steady",
    author: "Jonas Petrauskas",
    actionNote: "Updated audio",
    category: "Calm down",
    duration: "10:15",
    status: "published",
    placement: "—",
    updated: "1 week ago",
    gradient: { from: "#E29D74", to: "#F5CEB2" },
    description: "A quick reset to steady your breath and quiet erratic racing thoughts.",
  },
  {
    id: "8",
    title: "Untangle the day",
    author: "Marta Vaitkutė",
    actionNote: "Pacing adjusted",
    category: "Overthinking",
    duration: "9:48",
    status: "published",
    placement: "—",
    updated: "2 weeks ago",
    gradient: { from: "#ABA478", to: "#D3CC9E" },
    description: "Decompress and unpack the accumulated stress and stimulation of your daily routine.",
  },
];

export const INITIAL_BREATHING: BreathingItem[] = [
  {
    id: "b1",
    title: "Calm down — long exhale",
    subtitle: "Settle the nervous system",
    pattern: "4 — 2 — 6",
    durations: "1 · 3 · 5 min",
    status: "published",
    placement: "Featured",
    updated: "3 days ago",
    iconBg: "#E3EFE9",
    iconColor: "#2A7253",
    inhale: 4,
    hold1: 2,
    exhale: 6,
    hold2: 0,
    sessionLengths: ["1 min", "3 min", "5 min"],
  },
  {
    id: "b2",
    title: "Sleep — 4-7-8",
    subtitle: "Wind down before bed",
    pattern: "4 — 7 — 8",
    durations: "3 · 5 min",
    status: "draft",
    placement: "—",
    updated: "Yesterday",
    iconBg: "#EAE6DE",
    iconColor: "#78716C",
    inhale: 4,
    hold1: 7,
    exhale: 8,
    hold2: 0,
    sessionLengths: ["3 min", "5 min"],
  },
  {
    id: "b3",
    title: "Focus — box breathing",
    subtitle: "Steady attention before work",
    pattern: "4 — 4 — 4 — 4",
    durations: "1 · 3 · 5 min",
    status: "published",
    placement: "Recommended",
    updated: "2 days ago",
    iconBg: "#FDECE7",
    iconColor: "#D4704B",
    inhale: 4,
    hold1: 4,
    exhale: 4,
    hold2: 4,
    sessionLengths: ["1 min", "3 min", "5 min", "10 min"],
  },
];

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
