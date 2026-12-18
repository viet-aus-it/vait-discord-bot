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
│   ├── commands.ts              # Composition root: exports slashCommands and contextMenuCommands
│   ├── config.ts                # Composition root: message trigger config, including honeypot handlers
│   ├── [feature]/               # One folder per feature slice
│   │   ├── command.ts           # Slash command definition and handler (or subcommand router)
│   │   ├── command.test.ts      # Co-located tests (single-handler commands)
│   │   ├── [subcommand].ts      # One file per subcommand (multi-subcommand commands)
│   │   ├── [subcommand].test.ts
│   │   ├── utils.ts          # Database access and helpers for the feature (if needed)
│   │   └── admin/command.ts     # Admin variant as a separate top-level command (if needed)
│   └── shared/                  # Feature-agnostic code, never imports a feature, commands.ts or config.ts
│       ├── discord/             # Client, command types, processors, fetcher, auto-dismiss, permission, deploy-command
│       │   ├── slash-command.ts          # SlashCommand and Subcommand interfaces
│       │   ├── context-menu-command.ts   # ContextMenuCommand interface
│       │   ├── interaction-processor.ts  # Dispatches interactions to injected commands
│       │   └── message-processor.ts      # Dispatches messages using injected config
│       ├── db/                  # Drizzle client singleton and schema
│       │   ├── index.ts
│       │   └── schema/          # schema.ts and relations.ts
│       ├── telemetry/           # logger.ts, tracer.ts, filtering-span-processor.ts
│       └── lib/                 # Generic helpers: date, random, is-blank, load-env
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
| Test files                 | `.test.ts` suffix | `command.test.ts`, `referral-new.test.ts`      |
| Feature directories        | kebab-case        | `8ball/`, `mock-someone/`, `quote-of-the-day/` |

## Key Patterns

- **One folder per feature**: each feature lives in `src/[feature]/`, and its slash command is always `command.ts`
- **No barrel exports**: there is no slice `index.ts`. Import from the file that defines the symbol, including from `bin/` scripts
- **Dependency direction**: features may import other features' files directly. `shared/` never imports a feature, `commands.ts` or `config.ts`; `bin/main.ts` injects the command lists into `processInteraction` and the honeypot handlers into `processMessage` via config
- **Registration**: add each new command to `src/commands.ts`
- **Multi-subcommand commands**: `command.ts` assembles the subcommands, each subcommand has its own file and co-located test, and there is no `command.test.ts`
- **Admin commands**: an admin variant is a separate top-level command in `admin/command.ts`, because `setDefaultMemberPermissions` applies per top-level command only (see [Architecture](../explanation/01-architecture.md))
- **Data access**: database access for a feature lives in `utils.ts`. `member/utils.ts` owns `getOrCreateUser`
- **Co-located tests**: test files sit next to the source files they test
- **Top-level command exports**: `command.ts` declares `export const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), builds `const command: SlashCommand = { data, execute }` and default-exports it. Tests import the named handler and call it directly, not `command.execute(interaction)`
- **Subcommand module exports**: each subcommand file has `export const execute: SlashCommandHandler`, `const command: Subcommand = { data, execute }` and `export default command`. The router `command.ts` imports the default object and dispatches by name; subcommand tests import `{ execute }`
- **File naming exception**: `test/mocks/database/globalSetup.ts` is a documented camelCase exception to kebab-case
- **Named exports**: helper functions use named exports
- **Import grouping**: external imports first, then internal, then types
