-- Add optional contact fields used by the user and teacher management APIs.
ALTER TABLE "User"
ADD COLUMN "phoneNumber" TEXT,
ADD COLUMN "address" TEXT;

ALTER TABLE "AuditLog"
ADD COLUMN "userAgent" TEXT;
