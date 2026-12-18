# Testing Strategy

Design decisions behind the VAIT Discord Bot's testing approach.

## Why Testcontainers Over Mocked Databases

The project previously used mocked database calls, but this approach had a critical flaw: mocked tests could pass while the actual database queries failed in production. Mocks cannot catch query errors, constraint violations, or schema mismatches.

By using [testcontainers](https://node.testcontainers.org/), every database test runs against a real [PostgreSQL](https://www.postgresql.org/) instance with the actual [Drizzle](https://orm.drizzle.team/) schema applied. The trade-off is speed. Container startup adds ~5-10 seconds to the first test run and requires [Docker](https://www.docker.com/) to be running locally. The reliability gain is worth it.

## Why Template Database Isolation

Running all tests against a single shared database would cause test interference. Pushing the full schema per test file would be slow.

The template database pattern solves both problems: the schema is pushed once to a template database during global setup (`drizzle-kit push`, against a testcontainer locally or the CI service container), then each test file gets its own database cloned from the template via `CREATE DATABASE ... TEMPLATE`. This gives full isolation without redundant schema pushes.

Each test within a file starts with a clean slate because `cleanDb()` deletes every row from every table before each test.

See [Testing Utilities](../reference/07-testing-utilities.md) for the API reference of seed helpers and fixtures.

## Why Typed Mocks for Discord Interactions

[Discord.js](https://discord.js.org/) interaction objects are deeply nested interfaces with dozens of properties and methods. Manually stubbing each one would be fragile and verbose.

[vitest-mock-extended](https://www.npmjs.com/package/vitest-mock-extended)'s `mockDeep<T>()` creates a mock typed against the real discord.js interface, where every property and method is a mock function by default, so typos and signature drift are caught by the compiler. The `chatInputCommandInteractionTest` fixture wraps this in a [Vitest](https://vitest.dev/) test extension that pre-sets `guildId` and auto-resets between tests.

Typed mocks keep type safety while avoiding hand-written stubs. Mocked behaviour can still differ from runtime, but it works well because the tests focus on verifying command logic, not Discord.js internals.

## Why MSW Over Mocking Fetch

External API calls ([Open-Meteo](https://open-meteo.com/) geocoding and forecast, Advent of Code, Quote of the Day and XKCD) are intercepted by [MSW](https://mswjs.io/) at the network level rather than mocking `fetch` directly. MSW catches issues with URL construction, headers, and request/response serialisation that direct mocking would miss.

The trade-off is a slightly more complex setup (mock server lifecycle), but the MSW server is managed automatically by the test infrastructure.

## The Guiding Principle

Use real dependencies when possible, mock only at the boundary where the real dependency is impractical (Discord gateway) or unreliable (external APIs). This gives the highest confidence that tests reflect production behaviour.
