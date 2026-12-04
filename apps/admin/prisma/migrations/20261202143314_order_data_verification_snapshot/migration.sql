-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "imageVerificationStatus" "MediaVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "productDataStatus" "ProductDataStatus" NOT NULL DEFAULT 'SAMPLE_UNVERIFIED';
