# Test Your Command

Write tests for a slash command using the bot's testing infrastructure: mock Discord interactions, test against a real [PostgreSQL](https://www.postgresql.org/) database, and intercept HTTP requests.

## Prerequisites

- Completed [Build Your First Slash Command](./01-your-first-slash-command.md)
- [Docker](https://www.docker.com/) running (for [testcontainers](https://node.testcontainers.org/))
- Familiarity with [Vitest](https://vitest.dev/) basics

## Part 1: Test a Simple Command

Create a test file next to your command, e.g. `src/slash-commands/ping/index.test.ts`:

```typescript
import { describe, expect } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { ping } from './index';

describe('ping', () => {
  chatInputCommandInteractionTest('should reply with Pong!', async ({ interaction }) => {
    await ping(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('Pong!');
  });
});
```

Each test file has one top-level `describe` named after the module under test, wrapping all tests and hooks. Add nested `describe` blocks only where tests naturally group.

Mock option values like this:

```typescript
import type { User } from 'discord.js';
import { mockDeep } from 'vitest-mock-extended';

interaction.options.getString.mockReturnValueOnce('hello');

const mockUser = mockDeep<User>();
mockUser.id = '123';
// displayName is a readonly getter on User, so it is assigned at runtime rather than typed as a literal
Object.assign(mockUser, { displayName: 'Sam' });
interaction.options.getUser.mockReturnValueOnce(mockUser);

interaction.options.getNumber.mockReturnValueOnce(42);
```

See [Testing Utilities](../../reference/07-testing-utilities.md) for the full fixture API reference.

## Part 2: Test Database Interactions

Database tests run against a real PostgreSQL container automatically. Seed test data, run the command, and assert the result. This example assumes the `/kudos check` subcommand from [tutorial 02](./02-database-backed-feature.md):

```typescript
import { describe, expect } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../../test/fixtures/db-seed';
import { execute } from './check';

describe('kudos check', () => {
  chatInputCommandInteractionTest('should read from the database', async ({ interaction }) => {
    await seedUser('user-1', 10);
    interaction.user.id = 'user-1';
    interaction.options.getUser.mockReturnValueOnce(null);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith(expect.stringContaining('10'));
  });
});
```

See [Testing Utilities](../../reference/07-testing-utilities.md) for all available seed helpers.

## Part 3: Test HTTP Requests with MSW

For commands that call external APIs, use [MSW](https://mswjs.io/) to intercept requests. This sketch uses a made-up weather endpoint and the `joke` command from [tutorial 05](./05-external-api-integration.md) has a complete runnable version. Real tests import from `msw/http`:

```typescript
import { HttpResponse, http } from 'msw/http';
import { describe, expect } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { server } from '../../../test/mocks/msw/server';
import { weather } from './index';

describe('weather', () => {
  chatInputCommandInteractionTest('should display weather', async ({ interaction }) => {
    server.use(
      http.get('https://api.weather.example/current', () => {
        return HttpResponse.json({ temp: 25, condition: 'Sunny' });
      })
    );

    await weather(interaction);

    expect(interaction.reply).toHaveBeenCalledWith(expect.stringContaining('25'));
  });
});
```

## Part 4: Mock Complex Discord Objects

Use typed deep mocks rather than `as GuildMember` casts, so the compiler still catches property typos. This is a fragment, adapt the command call and assertion to your own command:

```typescript
import { Collection, type GuildMember } from 'discord.js';
import { mockDeep } from 'vitest-mock-extended';

describe('ping', () => {
  chatInputCommandInteractionTest('should handle guild members', async ({ interaction }) => {
    const member = mockDeep<GuildMember>();
    // displayName is a readonly getter on GuildMember, so it is assigned at runtime
    Object.assign(member, { nickname: 'Sam', displayName: 'Sammy' });

    const mockMembers = new Collection<string, GuildMember>();
    mockMembers.set('user-1', member);
    interaction.guild!.members.cache.get.mockImplementation((id) => mockMembers.get(id));

    await ping(interaction);

    expect(interaction.reply).toHaveBeenCalledWith(expect.stringContaining('Sam'));
  });
});
```

## Part 5: Run the Tests

```bash
pnpm test src/slash-commands/ping/index.test.ts
```

You should see all tests pass. Try running the full suite:

```bash
pnpm test
```

## What's Next

- [Testing Utilities](../../reference/07-testing-utilities.md) , full API reference for fixtures and seed helpers
- [Testing Strategy](../../explanation/03-testing-strategy.md) ; design decisions behind the testing approach
- [pnpm Scripts](../../reference/02-pnpm-scripts.md) ; all test-related scripts
