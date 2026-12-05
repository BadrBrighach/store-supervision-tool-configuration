import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core"

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  username: text("username").unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
})

export const promoReviewEvents = pgTable("promo_review_events", {
  id: text("id").primaryKey(),
  userId: text("userId").notNull(),
  groupKey: text("groupKey").notNull(),
  customerIds: jsonb("customerIds").$type<string[]>().notNull(),
  couponCodes: jsonb("couponCodes").$type<string[]>().notNull().default([]),
  previousStatus: text("previousStatus").notNull(),
  newStatus: text("newStatus").notNull(),
  note: text("note").notNull().default(""),
  authorName: text("authorName").notNull(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
})

export const opsPreferences = pgTable("ops_preferences", {
  userId: text("userId").primaryKey().notNull(),
  promoCode: text("promoCode").notNull().default("OFFRE 1ÈRE COMMANDE"),
  refreshSeconds: integer("refreshSeconds").notNull().default(30),
  zoneMode: text("zoneMode").notNull().default("route"),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const storeSlotCapacity = pgTable("store_slot_capacity", {
  userId: text("userId").notNull(),
  storeId: text("storeId").notNull(),
  slotLabel: text("slotLabel").notNull(),
  capacity: integer("capacity").notNull().default(0),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
}, (table) => [primaryKey({ name: "store_slot_capacity_pkey", columns: [table.userId, table.storeId, table.slotLabel] })])
