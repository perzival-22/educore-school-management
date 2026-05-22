-- Track the sports or co-curricular activities a student participates in.
ALTER TABLE "Student"
ADD COLUMN "sports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
