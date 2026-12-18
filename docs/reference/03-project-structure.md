# Project Structure

Overview of the VAIT Discord Bot directory layout and conventions.

## Directory Tree

```
vait-discord-bot/
├── bin/                         # Executable entry points
│   ├── main.ts                  # Bot entry point
│   ├── autobump.ts              # Autobump task
│   ├── birthday-announcements.ts # Birthday announcement task
│   ├── broadcast-reminder.ts    # Reminder broadcast task
│   ├── build-referral-list.ts   # Scrapes the OzBargain wiki into the referral generated list
│   ├── cleanup-expired-referrals.ts # Expired referral cleanup task
│   └── telemetry.ts             # OpenTelemetry SDK bootstrap (loaded via --import)
├── docs/                        # Project documentation (Diataxis framework)
│   ├── tutorials/               # Learning-oriented guides
│   ├── how-to/                  # Task-oriented guides
│   ├── reference/               # Information-oriented lookup
│   └── explanation/             # Understanding-oriented discussion
├── drizzle/                     # Generated Drizzle migrations
├── scripts/                     # Command deployment and onboarding scripts
│   ├── deploy-guild-commands.ts
│   ├── delete-guild-commands.ts
│   ├── delete-global-commands.ts
│   └── onboarding.sh            # Interactive .env setup
├── src/
│   ├── config.ts                # Keyword-match command config
│   ├── deploy-command.ts        # Command deployment helpers
│   ├── clients/                 # Discord and database client initialisation
│   │   ├── index.ts
│   │   ├── discord.ts           # Discord.js client setup
│   │   └── db/
│   │       ├── schema/          # Drizzle schema definitions
│   │       │   ├── schema.ts    # Database schema definition
│   │       │   └── relations.ts # Relational query builder relations
│   │       └── index.ts         # Drizzle client singleton
│   ├── context-menu-commands/   # Context menu command definitions
│   │   ├── builder.ts           # ContextMenuCommand interface
│   │   └── index.ts             # Command registry (exports `commands`)
│   ├── slash-commands/          # Slash command definitions
│   │   ├── builder.ts           # SlashCommand and Subcommand interfaces
│   │   ├── index.ts             # Command registry
│   │   └── [command-name]/      # Each command in its own directory
│   │       ├── index.ts         # Command definition and main handler
│   │       ├── index.test.ts    # Co-located tests (single-handler commands)
│   │       ├── [subcommand].ts  # One file per subcommand (multi-subcommand commands)
│   │       ├── [subcommand].test.ts
│   │       └── utils.ts         # Command-specific helpers (if needed)
│   └── utils/                   # Shared helper functions
│       ├── load-env.ts          # Zod environment config validation
│       ├── filtering-span-processor.ts  # Tail-based span sampling
│       ├── logger.ts            # Winston logger
│       ├── tracer.ts            # OTel tracer, recordSpanError
│       └── ...
├── test/
│   ├── fixtures/                # Test data and mock builders
│   │   ├── chat-input-command-interaction.ts  # Vitest test extension
│   │   ├── context-menu-command-interaction.ts
│   │   ├── autocomplete-interaction.ts
│   │   └── db-seed.ts           # Database seeding helpers
│   └── mocks/
│       ├── database/            # Testcontainer setup and per-file isolation
│       └── msw/                 # MSW HTTP mock server setup
├── .agents/                     # Agent rules and skills
│   ├── rules/                   # Domain-specific guidelines
│   └── skills/                  # Task-specific toolkits
└── .github/                     # GitHub templates and workflows
```

## Naming Conventions

| Entity                     | Convention        | Example                                        |
| -------------------------- | ----------------- | ---------------------------------------------- |
| Variables, functions       | camelCase         | `getUserData`, `messageContent`                |
| Types, interfaces, classes | PascalCase        | `UserData`, `CommandHandler`                   |
| Constants                  | UPPER_SNAKE_CASE  | `MAX_RETRIES`, `DEFAULT_TIMEOUT`               |
| Files                      | kebab-case        | `user-reputation.ts`, `fetch-weather.ts`       |
| Test files                 | `.test.ts` suffix | `index.test.ts`, `referral-new.test.ts`        |
| Command directories        | kebab-case        | `8ball/`, `mock-someone/`, `quote-of-the-day/` |

## Key Patterns

- **One command per directory**: each slash command lives in `src/slash-commands/[command-name]/`
- **Multi-subcommand commands**: `index.ts` assembles the subcommands, each subcommand has its own file and co-located test, and there is no `index.test.ts`
- **Co-located tests**: test files sit next to the source files they test
- **Top-level command exports**: `index.ts` declares `export const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), builds `const command: SlashCommand = { data, execute }` and default-exports it. Tests import the named handler and call it directly, not `command.execute(interaction)`
- **Subcommand module exports**: each subcommand file has `export const execute: SlashCommandHandler`, `const command: Subcommand = { data, execute }` and `export default command`. The router `index.ts` imports the default object and dispatches by name; subcommand tests import `{ execute }`
- **File naming exception**: `test/mocks/database/globalSetup.ts` is a documented camelCase exception to kebab-case
- **Named exports**: utility functions use named exports
- **Import grouping**: external imports first, then internal, then types
