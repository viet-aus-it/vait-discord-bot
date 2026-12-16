CREATE TABLE "Birthday" (
	"guildId" text,
	"userId" text,
	"day" integer NOT NULL,
	"month" integer NOT NULL,
	"birthYear" integer,
	"showAge" boolean DEFAULT false NOT NULL,
	"updatedAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "Birthday_pkey" PRIMARY KEY("guildId","userId"),
	CONSTRAINT "birthday_day_check" CHECK ("day" between 1 and 31),
	CONSTRAINT "birthday_month_check" CHECK ("month" between 1 and 12),
	CONSTRAINT "birthday_year_check" CHECK ("birthYear" is null or "birthYear" > 0),
	CONSTRAINT "birthday_age_visibility_check" CHECK (not "showAge" or "birthYear" is not null)
);
--> statement-breakpoint
ALTER TABLE "ServerChannelsSettings" ADD COLUMN "birthdayChannel" text;--> statement-breakpoint
ALTER TABLE "ServerChannelsSettings" ADD COLUMN "birthdayLanguage" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "ServerChannelsSettings" ADD COLUMN "birthdayProcessedDate" date;--> statement-breakpoint
ALTER TABLE "Birthday" ADD CONSTRAINT "Birthday_userId_User_id_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ServerChannelsSettings" ADD CONSTRAINT "birthday_language_check" CHECK ("birthdayLanguage" in ('en', 'vi'));