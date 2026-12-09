export const SAMPLE_CURRENT_USER = {
  id: 'u1',
  name: 'Aarav Mehta',
  email: 'aarav@trackbuddy.app',
  initials: 'AM',
  defaultCurrency: 'USD',
};

export const SAMPLE_USERS = [
  SAMPLE_CURRENT_USER,
  { id: 'u2', name: 'Priya Nair', email: 'priya@trackbuddy.app', initials: 'PN' },
  { id: 'u3', name: 'Rohan Kapoor', email: 'rohan@trackbuddy.app', initials: 'RK' },
  { id: 'u4', name: 'Maya Lin', email: 'maya@trackbuddy.app', initials: 'ML' },
  { id: 'u5', name: 'Samir Patel', email: 'samir@trackbuddy.app', initials: 'SP' },
];

export const SAMPLE_GROUPS = [
  {
    id: 'g1',
    name: 'Goa Winter Escape',
    category: 'Trips',
    memberIds: ['u1', 'u2', 'u3', 'u4'],
    totalSpendCents: 148500,
    yourNetCents: 24250, // others owe Aarav $242.50
    expenseCount: 14,
    updatedAt: '2 hours ago',
  },
  {
    id: 'g2',
    name: 'Maple Street Apt 4B',
    category: 'Home',
    memberIds: ['u1', 'u3', 'u5'],
    totalSpendCents: 96400,
    yourNetCents: -8500, // Aarav owes $85.00
    expenseCount: 9,
    updatedAt: 'Yesterday',
  },
  {
    id: 'g3',
    name: 'Weekend Ramen & Trivia',
    category: 'Friends',
    memberIds: ['u1', 'u2', 'u4'],
    totalSpendCents: 31200,
    yourNetCents: 5400,
    expenseCount: 6,
    updatedAt: '3 days ago',
  },
  {
    id: 'g4',
    name: "Priya's Rooftop Birthday",
    category: 'Events',
    memberIds: ['u1', 'u2', 'u3', 'u4', 'u5'],
    totalSpendCents: 64000,
    yourNetCents: 0,
    expenseCount: 5,
    updatedAt: 'Dec 2',
  },
];

export const SAMPLE_RECENT_EXPENSES = [
  {
    id: 'e1',
    groupId: 'g1',
    groupName: 'Goa Winter Escape',
    title: 'Beachfront Villa Deposit',
    category: 'Stay',
    paidById: 'u1',
    paidByName: 'Aarav Mehta',
    amountCents: 84000,
    yourDeltaCents: 63000,
    splitType: 'EQUAL',
    date: '2026-12-08',
  },
  {
    id: 'e2',
    groupId: 'g2',
    groupName: 'Maple Street Apt 4B',
    title: 'Fiber Internet & Electricity',
    category: 'Utilities',
    paidById: 'u3',
    paidByName: 'Rohan Kapoor',
    amountCents: 15900,
    yourDeltaCents: -5300,
    splitType: 'EQUAL',
    date: '2026-12-07',
  },
  {
    id: 'e3',
    groupId: 'g3',
    groupName: 'Weekend Ramen & Trivia',
    title: 'Midnight Izakaya Dinner',
    category: 'Dining',
    paidById: 'u1',
    paidByName: 'Aarav Mehta',
    amountCents: 16200,
    yourDeltaCents: 10800,
    splitType: 'PERCENT',
    date: '2026-12-05',
  },
  {
    id: 'e4',
    groupId: 'g1',
    groupName: 'Goa Winter Escape',
    title: 'Scooter Rentals (3 days)',
    category: 'Transport',
    paidById: 'u4',
    paidByName: 'Maya Lin',
    amountCents: 12000,
    yourDeltaCents: -4000,
    splitType: 'EQUAL',
    date: '2026-12-04',
  },
];

export const SAMPLE_MONTHLY_SPENDING = [
  { month: 'Jul', total: 420, yourShare: 145 },
  { month: 'Aug', total: 680, yourShare: 220 },
  { month: 'Sep', total: 510, yourShare: 180 },
  { month: 'Oct', total: 890, yourShare: 295 },
  { month: 'Nov', total: 740, yourShare: 240 },
  { month: 'Dec', total: 1120, yourShare: 365 },
];

export const SAMPLE_SIMPLIFIED_BALANCES = [
  {
    id: 'b1',
    fromId: 'u2',
    fromName: 'Priya Nair',
    toId: 'u1',
    toName: 'Aarav Mehta',
    amountCents: 19650,
    groupName: 'Goa Winter Escape',
    reason: 'Villa deposit & dinner split (simplified from 4 expenses)',
  },
  {
    id: 'b2',
    fromId: 'u4',
    fromName: 'Maya Lin',
    toId: 'u1',
    toName: 'Aarav Mehta',
    amountCents: 10000,
    groupName: 'Goa Winter Escape',
    reason: 'Net across villa stay minus scooter rentals',
  },
  {
    id: 'b3',
    fromId: 'u1',
    fromName: 'Aarav Mehta',
    toId: 'u3',
    toName: 'Rohan Kapoor',
    amountCents: 8500,
    groupName: 'Maple Street Apt 4B',
    reason: 'December utilities & shared groceries',
  },
];

export const SAMPLE_NOTIFICATIONS = [
  {
    id: 'n1',
    text: 'Rohan added "Fiber Internet & Electricity" ($159.00)',
    time: '1h ago',
    unread: true,
  },
  {
    id: 'n2',
    text: 'Samir marked $42.00 settled in Maple Street Apt 4B',
    time: 'Yesterday',
    unread: false,
  },
];
