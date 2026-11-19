BEGIN;

-- CreateTable
CREATE TABLE "SubscriptionHistoricalPrice" (
    "id" SERIAL NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "cost" DECIMAL(9,2) NOT NULL,
    "untilDate" DATE NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,

    CONSTRAINT "SubscriptionHistoricalPrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionHistoricalPrice_subscriptionId_untilDate_key" ON "SubscriptionHistoricalPrice"("subscriptionId", "untilDate");

-- AddForeignKey
ALTER TABLE "SubscriptionHistoricalPrice" ADD CONSTRAINT "SubscriptionHistoricalPrice_subscriptionId_projectId_fkey" FOREIGN KEY ("subscriptionId", "projectId") REFERENCES "Subscription"("id", "projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionHistoricalPrice" ADD CONSTRAINT "SubscriptionHistoricalPrice_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionHistoricalPrice" ADD CONSTRAINT "SubscriptionHistoricalPrice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionHistoricalPrice" ADD CONSTRAINT "SubscriptionHistoricalPrice_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SubscriptionHistoricalPrice" ENABLE ROW LEVEL SECURITY;

COMMIT;
