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
