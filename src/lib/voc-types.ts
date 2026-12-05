export const feedbackCategories = [
  "Pelayanan",
  "Harga",
  "Kualitas produk",
  "Kebersihan",
  "Lainnya",
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number];
export type FeedbackStatus = "new" | "in_progress" | "resolved";

export type VocFilters = {
  status: "all" | FeedbackStatus;
  category: "all" | FeedbackCategory;
  search: string;
  page: number;
};

export type FeedbackEntry = {
  id: number;
  customerName: string;
  customerPhone: string | null;
  rating: number;
  category: string;
  message: string;
  status: FeedbackStatus;
  followUpNote: string | null;
  createdAt: string;
};

export type VocManagementData = {
  publicFeedbackToken: string | null;
  totalReviews: number;
  averageRating: number;
  satisfactionPercentage: number;
  feedbacks: FeedbackEntry[];
  hasMore: boolean;
  page: number;
};

export type PublicFeedbackTenant = {
  name: string;
};
