# Bot Commands

Complete reference of all VAIT Discord Bot commands.

## Member Commands

### Fun

| Command                              | Description                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `/8ball <question>`                  | Ask the magic 8ball a question and receive a random response                                |
| `/allcap [sentence]`                 | Transform text into spaced uppercase format                                                 |
| `/cowsay [sentence]`                 | Generate ASCII art of a cow speaking your text                                              |
| `/devjoke`                           | Share a random programming joke from [JokeAPI](https://v2.jokeapi.dev/)                     |
| `/disclaimer [type] [lang]`          | Display a disclaimer. `type`: general (default) or financial. `lang`: en or vi (default vi) |
| `/hit <target1> [target2..target11]` | Deal random damage to the tagged members, `target1` is required                             |
| `/insult [target]`                   | Generate a random insult, aimed at `target` (free text) if given                            |
| `/mock [sentence]`                   | Reformat a sentence in alternating case (sPoNgEbOb style)                                   |
| `/powerball <count>`                 | Generate random Powerball numbers for 1 to 10 games                                         |
| `/qotd`                              | Display an inspirational quote of the day                                                   |
| `/xkcd [number]`                     | Share a random or specific [XKCD](https://xkcd.com/) comic                                  |

### Utilities

| Command               | Description                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `/weather [location]` | Show current conditions and a three-day [Open-Meteo](https://open-meteo.com/) forecast. Defaults to Melbourne. |
| `/aoc-leaderboard`    | Show the server's Advent of Code leaderboard                                                                   |

### Reputation

| Command                   | Description                                              |
| ------------------------- | -------------------------------------------------------- |
| `/rep check`              | Check your current reputation score                      |
| `/rep give @user`         | Give 1 reputation point to another user                  |
| `/rep give-thread`        | Give 1 reputation point to each eligible thread member   |
| `/rep leaderboard [size]` | Display the top users by reputation (default 10, max 25) |

Any server member can use `/rep give-thread` once successfully per thread, including forum posts. Run it inside the target thread with no parameters. Bots and the member running the command are excluded.

The bot needs the Server Members Intent enabled to [list thread members](https://docs.discord.com/developers/resources/channel#list-thread-members).

### Referral

| Command                                                   | Description                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/referral new <service> <link_or_code> [expiry_date]`    | Add a referral code or link. `expiry_date` is `DD/MM/YYYY`, default 30 days from now |
| `/referral random <service>`                              | Retrieve a random referral code for a service                                        |
| `/referral list`                                          | List your referral codes                                                             |
| `/referral update <service> [link_or_code] [expiry_date]` | Update your referral code for a service                                              |
| `/referral delete <service>`                              | Delete your referral code for a service                                              |

### Reminders

| Command                                  | Description                                            |
| ---------------------------------------- | ------------------------------------------------------ |
| `/reminder on <date> <message>`          | Set a reminder for a specific date, `DD/MM/YYYY hh:mm` |
| `/reminder in <duration> <message>`      | Set a reminder after a duration                        |
| `/reminder list`                         | List your active reminders                             |
| `/reminder update <id> [date] [message]` | Update an existing reminder                            |
| `/reminder delete <id>`                  | Delete a reminder                                      |

### Birthday

These guild-only commands take no slash command options. Registration and edits use a private modal.

| Command              | Description                                      |
| -------------------- | ------------------------------------------------ |
| `/birthday set`      | Register or edit your birthday                   |
| `/birthday me`       | View your birthday and age visibility preference |
| `/birthday remove`   | Remove your birthday registration                |
| `/birthday upcoming` | View server birthdays from today through day 30  |

See [Using Bot Commands](../tutorials/users/02-using-bot-commands.md#birthdays) for the registration form and privacy settings.

## Admin/Mod Commands

Required permissions differ per command:

- `/rep take` and `/rep set`: Administrator permission or a role named "moderator" (checked when the command runs)
- `/rep reset-thread`: Administrator permission (checked when the command runs)
- `/server-settings`, `/autobump-threads` and `/removeuserbyrole`: Manage Channels permission
- `/birthday-admin` (guild-only): Administrator permission. Moderator access alone is insufficient.

| Command                                                          | Description                                                                               |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `/rep take @user`                                                | Remove 1 reputation point from a user                                                     |
| `/rep set @user <rep>`                                           | Set a user's reputation to a specific number (minimum 0)                                  |
| `/rep reset-thread`                                              | Reset who can give reputation again in the current thread or forum post                   |
| `/server-settings honeypot-channel <channel>`                    | Set a honeypot channel; users who post in it are banned and their recent messages deleted |
| `/server-settings reminder-channel <channel>`                    | Set the channel for reminder notifications                                                |
| `/server-settings set-advent-of-code-key <key> <leaderboard-id>` | Configure Advent of Code leaderboard tracking                                             |
| `/autobump-threads list`                                         | List threads that are automatically bumped                                                |
| `/autobump-threads add <thread>`                                 | Add a thread to the autobump list                                                         |
| `/autobump-threads remove <thread>`                              | Remove a thread from the autobump list                                                    |
| `/removeuserbyrole <name>`                                       | Remove all users with a role from the current thread (`name` is a role)                   |
| `/birthday-admin set-channel <channel>`                          | Set the birthday announcement channel                                                     |
| `/birthday-admin view-channel`                                   | View the birthday announcement channel                                                    |
| `/birthday-admin clear-channel`                                  | Disable birthday announcements                                                            |
| `/birthday-admin remove <user>`                                  | Remove a member's birthday registration                                                   |
| `/birthday-admin remove-all`                                     | Remove all birthday registrations in the server                                           |
| `/birthday-admin stats`                                          | View birthday statistics and settings                                                     |
| `/birthday-admin preview [multiple]`                             | Preview one or more birthdays privately                                                   |
| `/birthday-admin run [force]`                                    | Run today's birthday announcements                                                        |

`set-channel` requires a server text channel and `remove` requires a Discord user. The optional Boolean options `multiple` and `force` default to false. Bulk removal and forced runs require confirmation. See the [Server Admin Guide](../tutorials/users/03-admin-guide.md#manage-birthday-celebrations) for setup and recovery.

## Context Menu Commands

Currently none registered. See [Bot Commands Design](../explanation/02-bot-commands-design.md) for the context menu command pattern.
