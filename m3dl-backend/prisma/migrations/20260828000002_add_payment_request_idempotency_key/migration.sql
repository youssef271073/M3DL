-- AlterTable
-- Fix #4: idempotency key on PaymentRequest to dedupe double-click / refresh
-- submissions (previously applied via `db push`; recorded now as a migration).
ALTER TABLE "PaymentRequest" ADD COLUMN "idempotencyKey" TEXT;

-- CreateIndex
CREATE INDEX "PaymentRequest_idempotencyKey_idx" ON "PaymentRequest"("idempotencyKey");