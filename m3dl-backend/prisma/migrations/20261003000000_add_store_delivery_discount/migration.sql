-- =====================================================================
-- M3DL Store — Delivery System + Discount Codes (Sprint 20)
--
-- Adds:
--   StoreDeliveryArea   — Super-Owner-controlled governorate delivery config
--   StoreDiscountCode   — Super-Owner-controlled percentage coupons
--   StoreCouponUsage    — transaction-safe coupon usage tracking
--   StoreOrder snapshot columns for delivery + coupon (historical correctness)
--
-- Delivery fees are ALWAYS read from this table (never hardcoded in the
-- frontend). Orders snapshot deliveryFee/deliveryAreaName/coupon* so later
-- configuration changes never alter historical orders.
-- =====================================================================

-- AlterTable
ALTER TABLE "StoreOrder" ADD COLUMN "deliveryAreaId" TEXT,
ADD COLUMN "deliveryAreaName" TEXT,
ADD COLUMN "deliveryFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "deliveryCity" TEXT,
ADD COLUMN "deliveryAddress" TEXT,
ADD COLUMN "deliveryPhone" TEXT,
ADD COLUMN "deliveryNotes" TEXT,
ADD COLUMN "couponDiscountCodeId" TEXT,
ADD COLUMN "couponCode" TEXT,
ADD COLUMN "couponDiscountPercent" DOUBLE PRECISION,
ADD COLUMN "couponDiscountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StoreDeliveryArea" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "deliveryFee" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreDeliveryArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreDiscountCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discountPercent" DOUBLE PRECISION NOT NULL,
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "maxUses" INTEGER,
    "maxUsesPerUser" INTEGER,
    "minOrderAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreDiscountCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreCouponUsage" (
    "id" TEXT NOT NULL,
    "discountCodeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreCouponUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreDeliveryArea_nameKey_key" ON "StoreDeliveryArea"("nameKey");
CREATE INDEX "StoreDeliveryArea_isActive_idx" ON "StoreDeliveryArea"("isActive");
CREATE INDEX "StoreDeliveryArea_name_idx" ON "StoreDeliveryArea"("name");

-- CreateIndex
CREATE UNIQUE INDEX "StoreDiscountCode_code_key" ON "StoreDiscountCode"("code");
CREATE INDEX "StoreDiscountCode_isActive_idx" ON "StoreDiscountCode"("isActive");
CREATE INDEX "StoreDiscountCode_expiresAt_idx" ON "StoreDiscountCode"("expiresAt");
-- AddForeignKey
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_deliveryAreaId_fkey" FOREIGN KEY ("deliveryAreaId") REFERENCES "StoreDeliveryArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_couponDiscountCodeId_fkey" FOREIGN KEY ("couponDiscountCodeId") REFERENCES "StoreDiscountCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDeliveryArea" ADD CONSTRAINT "StoreDeliveryArea_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDiscountCode" ADD CONSTRAINT "StoreDiscountCode_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCouponUsage" ADD CONSTRAINT "StoreCouponUsage_discountCodeId_fkey" FOREIGN KEY ("discountCodeId") REFERENCES "StoreDiscountCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCouponUsage" ADD CONSTRAINT "StoreCouponUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCouponUsage" ADD CONSTRAINT "StoreCouponUsage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- =====================================================================
-- INITIAL DELIVERY AREA CONFIGURATION (Egypt governorates) — idempotent.
-- This is DATABASE configuration, NOT hardcoded pricing: the Super Owner
-- fully controls these rows afterwards (edit fee / disable / delete).
-- Default 50 EGP is a placeholder the Super Owner must confirm.
-- =====================================================================
INSERT INTO "StoreDeliveryArea" ("id", "name", "nameKey", "deliveryFee", "currency", "isActive", "updatedAt")
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Cairo',          'cairo',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000002', 'Giza',           'giza',              50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000003', 'Alexandria',     'alexandria',        50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000004', 'Port Said',      'port_said',         50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000005', 'Ismailia',       'ismailia',          50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000006', 'Suez',           'suez',              50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000007', 'Luxor',          'luxor',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000008', 'Aswan',          'aswan',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000009', 'Red Sea',        'red_sea',           50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000010', 'New Valley',     'new_valley',        50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000011', 'Matruh',         'matruh',            50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000012', 'North Sinai',    'north_sinai',       50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000013', 'South Sinai',    'south_sinai',       50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000014', 'Beheira',        'beheira',           50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000015', 'Dakahlia',       'dakahlia',          50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000016', 'Damietta',       'damietta',          50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000017', 'Gharbia',        'gharbia',           50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000018', 'Kafr El Sheikh', 'kafr_el_sheikh',    50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000019', 'Menoufia',       'menoufia',          50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000020', 'Qalyubia',       'qalyubia',          50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000021', 'Sharqia',        'sharqia',           50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000022', 'Faiyum',         'faiyum',            50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000023', 'Beni Suef',      'beni_suef',         50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000024', 'Minya',          'minya',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000025', 'Asyut',          'asyut',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000026', 'Sohag',          'sohag',             50, 'EGP', true, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000027', 'Qena',           'qena',              50, 'EGP', true, CURRENT_TIMESTAMP)
ON CONFLICT ("nameKey") DO NOTHING;

-- CreateIndex
CREATE UNIQUE INDEX "StoreCouponUsage_orderId_key" ON "StoreCouponUsage"("orderId");
CREATE INDEX "StoreCouponUsage_discountCodeId_userId_idx" ON "StoreCouponUsage"("discountCodeId", "userId");
CREATE INDEX "StoreCouponUsage_discountCodeId_idx" ON "StoreCouponUsage"("discountCodeId");
CREATE INDEX "StoreCouponUsage_userId_idx" ON "StoreCouponUsage"("userId");
CREATE INDEX "StoreCouponUsage_orderId_idx" ON "StoreCouponUsage"("orderId");

-- CreateIndex
CREATE INDEX "StoreOrder_deliveryAreaId_idx" ON "StoreOrder"("deliveryAreaId");
CREATE INDEX "StoreOrder_couponDiscountCodeId_idx" ON "StoreOrder"("couponDiscountCodeId");