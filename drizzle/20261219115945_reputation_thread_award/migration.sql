CREATE TABLE "ReputationThreadAward" (
	"threadId" text,
	"userId" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "ReputationThreadAward_pkey" PRIMARY KEY("threadId","userId")
);
--> statement-breakpoint
ALTER TABLE "ReputationThreadAward" ADD CONSTRAINT "ReputationThreadAward_userId_User_id_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;