// Confirm rows of every kind, short and long: the server's HTML must wrap where the live card does, at every width.
const usd = { style: "currency", currency: "USD", digits: 2 }, ils = { ...usd, currency: "ILS" };

export const long = {
  title: "Change the plan",
  tone: "destructive",
  warning: "This can't be undone. The history of these settings is deleted too.",
  confirmWord: "change",
  changes: [
    { field: "Seats", from: 20, to: 25 },
    { field: "Budget", from: 1284000000, to: 2568000000.5, format: usd },
    { field: "Credit limit", from: "Not set by anyone yet", to: "Approved by finance" },
    { field: "Owner", from: "alexandra.longname@example.com" },
    { field: "Subscription renewal notification recipients", from: 20, to: 25 },
    { field: "Annual infrastructure spending commitment", from: 1284000000, to: 2568000000.5, format: usd },
    { field: "Add-on", from: "Reports" },
    { field: "Region", to: "EU" },
  ],
  impact: "42 contacts are partway through the welcome sequence and won't get the remaining emails.",
  impactIcon: "users",
};

export const hebrew = {
  title: "שינוי התוכנית",
  changes: [
    { field: "תקציב שנתי לתשתיות ותפעול", from: 1284000000, to: 2568000000.5, format: ils },
    { field: "מושבים", from: 20, to: 25 },
    { field: "מסגרת אשראי", from: -12840000.5, to: 12840000.5, format: ils },
  ],
};
