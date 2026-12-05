export type MemberFilters = {
  search: string;
  status: "all" | "active" | "inactive";
  page: number;
};

export type MemberListItem = {
  id: number;
  name: string;
  phone: string;
  totalPoints: number;
  isActive: boolean;
  joinedAt: string;
};

export type MemberPointSettings = {
  pointsPerAmount: number;
  pointsEarned: number;
  pointValueRupiah: number;
};

export type MemberListData = {
  members: MemberListItem[];
  hasMore: boolean;
  page: number;
  pointSettings: MemberPointSettings | null;
};
