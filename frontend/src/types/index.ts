export type User = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
};

export type AuthResponse = {
  token: string;
  user: User;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
  };
};

export type GroupRole = 'OWNER' | 'MEMBER';

export type GroupSummary = {
  id: string;
  name: string;
  createdAt: string;
  memberCount: number;
  myRole: GroupRole;
};

export type GroupMember = {
  userId: string;
  role: GroupRole;
  joinedAt: string;
  user: { id: string; name: string; email: string };
};

export type GroupDetail = {
  id: string;
  name: string;
  createdAt: string;
  createdById: string;
  members: GroupMember[];
};

export type InviteLink = {
  token: string;
  url: string;
};

export type SplitType = 'EQUAL' | 'UNEQUAL' | 'PERCENTAGE' | 'SHARE';

export type ExpenseSplit = {
  userId: string;
  amountOwed: number; // cents
  rawValue: number | null;
  user: { id: string; name: string; email: string };
};

export type ExpenseDetail = {
  id: string;
  groupId: string;
  description: string;
  amount: number; // cents
  splitType: SplitType;
  paidById: string;
  paidBy: { id: string; name: string; email: string };
  createdAt: string;
  splits: ExpenseSplit[];
};

export type ExpenseInput = {
  description: string;
  amount: number;
  paidById: string;
  splitType: SplitType;
  participants: { userId: string; rawValue?: number }[];
};

export type NetBalance = { userId: string; balance: number };
export type PairwiseDebt = { from: string; to: string; amount: number };

export type Balances = {
  net: NetBalance[];
  pairwise: PairwiseDebt[];
};

export type Settlement = {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  createdAt: string;
  fromUser: { id: string; name: string; email: string };
  toUser: { id: string; name: string; email: string };
};

export type SettlementInput = {
  fromUserId: string;
  toUserId: string;
  amount: number;
};

export type Message = {
  id: string;
  expenseId: string;
  userId: string;
  userName: string;
  content: string;
  createdAt: string;
};
