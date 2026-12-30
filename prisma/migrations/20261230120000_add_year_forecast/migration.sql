BEGIN;

-- CreateTable
CREATE TABLE "YearForecast" (
    "id" SERIAL NOT NULL,
    "year" SMALLINT NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "subcategoryId" INTEGER,
    "subscriptionId" INTEGER,
    "subscriptionName" TEXT,
    "isIncluded" BOOLEAN NOT NULL DEFAULT true,
    "monthlySum" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "oneTimeSum" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "comment" TEXT NOT NULL DEFAULT '',
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,

    CONSTRAINT "YearForecast_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "YearForecast_subscriptionId_year_key" ON "YearForecast"("subscriptionId", "year");

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_categoryId_projectId_fkey" FOREIGN KEY ("categoryId", "projectId") REFERENCES "Category"("id", "projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_subcategoryId_projectId_fkey" FOREIGN KEY ("subcategoryId", "projectId") REFERENCES "Subcategory"("id", "projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_subscriptionId_projectId_fkey" FOREIGN KEY ("subscriptionId", "projectId") REFERENCES "Subscription"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YearForecast" ADD CONSTRAINT "YearForecast_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- One row per category/subcategory and year, besides the subscription rows.
-- NULLS NOT DISTINCT, because subcategoryId is null for the "Other" row and for
-- categories without subcategories.
CREATE UNIQUE INDEX "YearForecast_non_subscription_row_key"
  ON "YearForecast" ("categoryId", "subcategoryId", "year", "projectId")
  NULLS NOT DISTINCT
  WHERE "subscriptionName" IS NULL;

ALTER TABLE "YearForecast" ADD CONSTRAINT "year_forecast_subscription_shape"
  CHECK ("subscriptionId" IS NULL OR "subscriptionName" IS NOT NULL);

ALTER TABLE "YearForecast" ENABLE ROW LEVEL SECURITY;

COMMIT;
