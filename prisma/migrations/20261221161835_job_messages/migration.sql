-- CreateTable
CREATE TABLE "job_messages" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "traderId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_messages_jobId_traderId_createdAt_idx" ON "job_messages"("jobId", "traderId", "createdAt");

-- AddForeignKey
ALTER TABLE "job_messages" ADD CONSTRAINT "job_messages_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "marketplace_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_messages" ADD CONSTRAINT "job_messages_traderId_fkey" FOREIGN KEY ("traderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_messages" ADD CONSTRAINT "job_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
