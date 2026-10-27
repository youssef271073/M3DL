-- CreateTable
CREATE TABLE "StoreCategory" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreProduct" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" TEXT NOT NULL,
    "imageUrl" TEXT,
    "priceBeforeDiscount" DOUBLE PRECISION NOT NULL,
    "hasDiscount" BOOLEAN NOT NULL DEFAULT false,
    "discountedPrice" DOUBLE PRECISION,
    "stockQuantity" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "salesCount" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreCart" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreCart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreCartItem" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreCartItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "paymentStatus" TEXT NOT NULL DEFAULT 'pending',
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "paymentMethod" TEXT,
    "paymentReference" TEXT,
    "paymentProofUrl" TEXT,
    "idempotencyKey" TEXT,
    "note" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreOrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "productImage" TEXT,
    "categoryName" TEXT,
    "originalPriceSnapshot" DOUBLE PRECISION NOT NULL,
    "finalPriceSnapshot" DOUBLE PRECISION NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotal" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "StoreOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreLedgerEntry" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "traineeUserId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "source" TEXT NOT NULL DEFAULT 'STORE_PURCHASE',
    "status" TEXT NOT NULL DEFAULT 'settled',
    "paymentReference" TEXT,
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreInventoryAdjustment" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "changeAmount" INTEGER NOT NULL,
    "previousStock" INTEGER NOT NULL,
    "newStock" INTEGER NOT NULL,
    "reason" TEXT,
    "type" TEXT NOT NULL DEFAULT 'manual',
    "orderId" TEXT,
    "adjustedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreInventoryAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreCategory_key_key" ON "StoreCategory"("key");

-- CreateIndex
CREATE INDEX "StoreCategory_isActive_sortOrder_idx" ON "StoreCategory"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "StoreProduct_categoryId_isActive_idx" ON "StoreProduct"("categoryId", "isActive");

-- CreateIndex
CREATE INDEX "StoreProduct_isActive_deletedAt_idx" ON "StoreProduct"("isActive", "deletedAt");

-- CreateIndex
CREATE INDEX "StoreProduct_name_idx" ON "StoreProduct"("name");

-- CreateIndex
CREATE UNIQUE INDEX "StoreCart_traineeId_key" ON "StoreCart"("traineeId");

-- CreateIndex
CREATE INDEX "StoreCart_traineeId_idx" ON "StoreCart"("traineeId");

-- CreateIndex
CREATE INDEX "StoreCartItem_productId_idx" ON "StoreCartItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreCartItem_cartId_productId_key" ON "StoreCartItem"("cartId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreOrder_orderNumber_key" ON "StoreOrder"("orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "StoreOrder_idempotencyKey_key" ON "StoreOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "StoreOrder_traineeId_status_idx" ON "StoreOrder"("traineeId", "status");

-- CreateIndex
CREATE INDEX "StoreOrder_traineeId_createdAt_idx" ON "StoreOrder"("traineeId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreOrder_status_createdAt_idx" ON "StoreOrder"("status", "createdAt");

-- CreateIndex
CREATE INDEX "StoreOrder_paymentStatus_idx" ON "StoreOrder"("paymentStatus");

-- CreateIndex
CREATE INDEX "StoreOrder_orderNumber_idx" ON "StoreOrder"("orderNumber");

-- CreateIndex
CREATE INDEX "StoreOrderItem_orderId_idx" ON "StoreOrderItem"("orderId");

-- CreateIndex
CREATE INDEX "StoreOrderItem_productId_idx" ON "StoreOrderItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreLedgerEntry_orderId_key" ON "StoreLedgerEntry"("orderId");

-- CreateIndex
CREATE INDEX "StoreLedgerEntry_traineeUserId_idx" ON "StoreLedgerEntry"("traineeUserId");

-- CreateIndex
CREATE INDEX "StoreLedgerEntry_createdAt_idx" ON "StoreLedgerEntry"("createdAt");

-- CreateIndex
CREATE INDEX "StoreLedgerEntry_source_idx" ON "StoreLedgerEntry"("source");

-- CreateIndex
CREATE INDEX "StoreLedgerEntry_status_idx" ON "StoreLedgerEntry"("status");

-- CreateIndex
CREATE INDEX "StoreInventoryAdjustment_productId_createdAt_idx" ON "StoreInventoryAdjustment"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreInventoryAdjustment_orderId_idx" ON "StoreInventoryAdjustment"("orderId");

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "StoreCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCart" ADD CONSTRAINT "StoreCart_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "TraineeProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCartItem" ADD CONSTRAINT "StoreCartItem_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "StoreCart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreCartItem" ADD CONSTRAINT "StoreCartItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "TraineeProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrderItem" ADD CONSTRAINT "StoreOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrderItem" ADD CONSTRAINT "StoreOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "StoreProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLedgerEntry" ADD CONSTRAINT "StoreLedgerEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLedgerEntry" ADD CONSTRAINT "StoreLedgerEntry_traineeUserId_fkey" FOREIGN KEY ("traineeUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLedgerEntry" ADD CONSTRAINT "StoreLedgerEntry_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreInventoryAdjustment" ADD CONSTRAINT "StoreInventoryAdjustment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreInventoryAdjustment" ADD CONSTRAINT "StoreInventoryAdjustment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreInventoryAdjustment" ADD CONSTRAINT "StoreInventoryAdjustment_adjustedById_fkey" FOREIGN KEY ("adjustedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ================= M3DL STORE — OFFICIAL CATEGORIES SEED =================
-- The Store is owned and operated exclusively by M3DL. These are the ONLY
-- official categories for the Store MVP. Idempotent (re-runnable).
INSERT INTO "StoreCategory" ("id", "key", "name", "nameAr", "sortOrder", "isActive", "updatedAt")
VALUES
  ('00000000-0000-4000-8000-00000000c001', 'gym_wear',   'Gym Wear',    'ملابس الجيم',    1, true, CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-00000000c002', 'sports_wear', 'Sports Wear', 'ملابس رياضية',  2, true, CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-00000000c003', 'supplements', 'Supplements', 'مكملات غذائية', 3, true, CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-00000000c004', 'food_meals',   'Food & Meals',  'وجبات وأكل',     4, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

