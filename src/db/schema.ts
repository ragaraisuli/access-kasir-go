import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const storeRoleEnum = pgEnum("store_role", ["owner", "staff"]);
export const paymentMethodEnum = pgEnum("payment_method", [
  "cash",
  "qris",
  "transfer",
  "debt",
]);
export const debtPaymentMethodEnum = pgEnum("debt_payment_method", [
  "cash",
  "qris",
  "transfer",
]);
export const transactionStatusEnum = pgEnum("transaction_status", [
  "paid",
  "unpaid",
]);
export const promoDiscountTypeEnum = pgEnum("promo_discount_type", [
  "percentage",
  "fixed",
]);
export const promoPaymentMethodEnum = pgEnum("promo_payment_method", [
  "all",
  "cash",
  "qris",
  "transfer",
  "debt",
]);
export const debtStatusEnum = pgEnum("debt_status", ["unpaid", "paid"]);
export const feedbackStatusEnum = pgEnum("feedback_status", [
  "new",
  "in_progress",
  "resolved",
]);

// Better Auth tables; keep model and field names aligned with its Drizzle adapter.
export const authUsers = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const authSessions = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const authAccounts = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const authVerifications = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const tenants = pgTable("tenants", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  logoUrl: text("logo_url"),
  paperSize: text("paper_size").default("58mm").notNull(),
  savedPrinterName: text("saved_printer_name"),
  publicFeedbackToken: text("public_feedback_token"),
  pointsPerAmount: integer("points_per_amount").default(10000).notNull(),
  pointsEarned: integer("points_earned").default(1).notNull(),
  pointValueRupiah: integer("point_value_rupiah").default(100).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("tenants_public_feedback_token_idx").on(
    table.publicFeedbackToken
  ),
  check(
    "tenants_point_settings_positive",
    sql`${table.pointsPerAmount} > 0 AND ${table.pointsEarned} > 0 AND ${table.pointValueRupiah} > 0`
  ),
]);

export const storeMemberships = pgTable(
  "store_memberships",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    role: storeRoleEnum("role").default("staff").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("store_memberships_tenant_user_unique").on(
      table.tenantId,
      table.userId
    ),
    index("store_memberships_user_id_idx").on(table.userId),
  ]
);

export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    unique("categories_tenant_id_id_unique").on(table.tenantId, table.id),
    uniqueIndex("categories_tenant_name_idx").on(table.tenantId, table.name),
  ]
);

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    categoryId: integer("category_id"),
    name: text("name").notNull(),
    barcode: text("barcode"),
    sku: text("sku"),
    costPrice: integer("cost_price").default(0).notNull(),
    sellPrice: integer("sell_price").default(0).notNull(),
    stock: integer("stock").default(0).notNull(),
    imageUrl: text("image_url"),
    expiredAt: date("expired_at", { mode: "string" }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("products_tenant_id_id_unique").on(table.tenantId, table.id),
    uniqueIndex("products_tenant_sku_idx").on(table.tenantId, table.sku),
    uniqueIndex("products_tenant_barcode_idx").on(
      table.tenantId,
      table.barcode
    ),
    index("products_tenant_name_idx").on(table.tenantId, table.name),
    check("products_stock_non_negative", sql`${table.stock} >= 0`),
    check(
      "products_prices_non_negative",
      sql`${table.costPrice} >= 0 AND ${table.sellPrice} >= 0`
    ),
    foreignKey({
      columns: [table.tenantId, table.categoryId],
      foreignColumns: [categories.tenantId, categories.id],
      name: "products_tenant_category_fk",
    }).onDelete("restrict"),
  ]
);

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    totalPoints: integer("total_points").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [
    unique("members_tenant_id_id_unique").on(table.tenantId, table.id),
    index("members_tenant_phone_idx").on(table.tenantId, table.phone),
    index("members_tenant_name_idx").on(table.tenantId, table.name),
  ]
);

export const promos = pgTable(
  "promos",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    discountType: promoDiscountTypeEnum("discount_type").notNull(),
    discountValue: integer("discount_value").notNull(),
    targetProductId: integer("target_product_id"),
    paymentMethod: promoPaymentMethodEnum("payment_method")
      .default("all")
      .notNull(),
    code: text("code"),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    unique("promos_tenant_id_id_unique").on(table.tenantId, table.id),
    uniqueIndex("promos_tenant_code_idx").on(table.tenantId, table.code),
    index("promos_tenant_active_idx").on(table.tenantId, table.isActive),
    foreignKey({
      columns: [table.tenantId, table.targetProductId],
      foreignColumns: [products.tenantId, products.id],
      name: "promos_tenant_product_fk",
    }).onDelete("restrict"),
    check(
      "promos_discount_value_valid",
      sql`${table.discountValue} > 0 AND (${table.discountType} <> 'percentage' OR ${table.discountValue} <= 100)`
    ),
  ]
);

export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    shortCode: text("short_code").notNull(),
    cashierUserId: text("cashier_user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    cashierName: text("cashier_name").notNull(),
    memberId: integer("member_id"),
    promoId: integer("promo_id"),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    subtotal: integer("subtotal").notNull(),
    promoDiscount: integer("promo_discount").default(0).notNull(),
    pointsRedeemed: integer("points_redeemed").default(0).notNull(),
    pointsDiscount: integer("points_discount").default(0).notNull(),
    totalAmount: integer("total_amount").notNull(),
    cashReceived: integer("cash_received").default(0).notNull(),
    cashChange: integer("cash_change").default(0).notNull(),
    status: transactionStatusEnum("status").default("paid").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("transactions_tenant_id_id_unique").on(table.tenantId, table.id),
    uniqueIndex("transactions_tenant_short_code_idx").on(
      table.tenantId,
      table.shortCode
    ),
    uniqueIndex("transactions_tenant_idempotency_idx").on(
      table.tenantId,
      table.idempotencyKey
    ),
    index("transactions_tenant_created_at_idx").on(
      table.tenantId,
      table.createdAt
    ),
    foreignKey({
      columns: [table.tenantId, table.memberId],
      foreignColumns: [members.tenantId, members.id],
      name: "transactions_tenant_member_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.tenantId, table.promoId],
      foreignColumns: [promos.tenantId, promos.id],
      name: "transactions_tenant_promo_fk",
    }).onDelete("restrict"),
    check(
      "transactions_amounts_non_negative",
      sql`${table.subtotal} >= 0 AND ${table.promoDiscount} >= 0 AND ${table.pointsDiscount} >= 0 AND ${table.totalAmount} >= 0 AND ${table.pointsRedeemed} >= 0 AND ${table.cashReceived} >= 0 AND ${table.cashChange} >= 0 AND ${table.cashChange} <= ${table.cashReceived}`
    ),
    check(
      "transactions_payment_status_consistent",
      sql`(${table.paymentMethod} = 'debt' AND ${table.status} = 'unpaid') OR (${table.paymentMethod} <> 'debt' AND ${table.status} = 'paid')`
    ),
  ]
);

export const transactionItems = pgTable(
  "transaction_items",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id").notNull(),
    productId: integer("product_id").notNull(),
    productName: text("product_name").notNull(),
    unitPrice: integer("unit_price").notNull(),
    costPrice: integer("cost_price").notNull(),
    qty: integer("qty").notNull(),
  },
  (table) => [
    index("transaction_items_tenant_transaction_idx").on(
      table.tenantId,
      table.transactionId
    ),
    foreignKey({
      columns: [table.tenantId, table.transactionId],
      foreignColumns: [transactions.tenantId, transactions.id],
      name: "transaction_items_tenant_transaction_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.tenantId, table.productId],
      foreignColumns: [products.tenantId, products.id],
      name: "transaction_items_tenant_product_fk",
    }).onDelete("restrict"),
    check(
      "transaction_items_values_valid",
      sql`${table.qty} > 0 AND ${table.unitPrice} >= 0 AND ${table.costPrice} >= 0`
    ),
  ]
);

export const debts = pgTable(
  "debts",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id").notNull(),
    customerName: text("customer_name").notNull(),
    customerNote: text("customer_note"),
    totalDebt: integer("total_debt").notNull(),
    paidAmount: integer("paid_amount").default(0).notNull(),
    remainingAmount: integer("remaining_amount").notNull(),
    status: debtStatusEnum("status").default("unpaid").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("debts_tenant_id_id_unique").on(table.tenantId, table.id),
    uniqueIndex("debts_tenant_transaction_idx").on(
      table.tenantId,
      table.transactionId
    ),
    index("debts_tenant_status_idx").on(table.tenantId, table.status),
    foreignKey({
      columns: [table.tenantId, table.transactionId],
      foreignColumns: [transactions.tenantId, transactions.id],
      name: "debts_tenant_transaction_fk",
    }).onDelete("restrict"),
    check(
      "debts_amounts_consistent",
      sql`${table.totalDebt} >= 0 AND ${table.paidAmount} >= 0 AND ${table.remainingAmount} >= 0 AND ${table.paidAmount} + ${table.remainingAmount} = ${table.totalDebt} AND ((${table.status} = 'paid' AND ${table.remainingAmount} = 0) OR (${table.status} = 'unpaid' AND ${table.remainingAmount} > 0))`
    ),
  ]
);

export const debtPayments = pgTable(
  "debt_payments",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    debtId: integer("debt_id").notNull(),
    amount: integer("amount").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
    paymentMethod: debtPaymentMethodEnum("payment_method"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("debt_payments_tenant_debt_idx").on(table.tenantId, table.debtId),
    uniqueIndex("debt_payments_tenant_idempotency_idx").on(
      table.tenantId,
      table.idempotencyKey
    ),
    foreignKey({
      columns: [table.tenantId, table.debtId],
      foreignColumns: [debts.tenantId, debts.id],
      name: "debt_payments_tenant_debt_fk",
    }).onDelete("restrict"),
    check("debt_payments_amount_positive", sql`${table.amount} > 0`),
    check(
      "debt_payments_method_valid",
      sql`${table.paymentMethod} IS NULL OR ${table.paymentMethod} IN ('cash', 'qris', 'transfer')`
    ),
  ]
);

export const pointLedgers = pgTable(
  "point_ledgers",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    memberId: integer("member_id").notNull(),
    transactionId: integer("transaction_id"),
    pointsDelta: integer("points_delta").notNull(),
    description: text("description").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("point_ledgers_tenant_member_idx").on(table.tenantId, table.memberId),
    index("point_ledgers_tenant_transaction_idx").on(
      table.tenantId,
      table.transactionId
    ),
    foreignKey({
      columns: [table.tenantId, table.memberId],
      foreignColumns: [members.tenantId, members.id],
      name: "point_ledgers_tenant_member_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.tenantId, table.transactionId],
      foreignColumns: [transactions.tenantId, transactions.id],
      name: "point_ledgers_tenant_transaction_fk",
    }).onDelete("restrict"),
  ]
);

export const feedbacks = pgTable(
  "feedbacks",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    rating: integer("rating").notNull(),
    category: text("category").notNull(),
    message: text("message").notNull(),
    status: feedbackStatusEnum("status").default("new").notNull(),
    followUpNote: text("follow_up_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("feedbacks_tenant_created_at_idx").on(table.tenantId, table.createdAt),
    index("feedbacks_tenant_status_created_idx").on(
      table.tenantId,
      table.status,
      table.createdAt
    ),
    check(
      "feedbacks_rating_valid",
      sql`${table.rating} BETWEEN 1 AND 5`
    ),
  ]
);
