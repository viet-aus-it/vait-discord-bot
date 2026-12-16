# Server Admin Guide

Set up and manage the VAIT Bot's admin features on your Discord server.

## Prerequisites

- Administrator permission on your Discord server
- The VAIT Bot invited to your server

## Configure Server Settings

### Set the Reminder Channel

Pick a text channel where the bot sends reminder notifications:

```
/server-settings reminder-channel channel: #reminders
```

You should see a confirmation message. From now on, all reminders broadcast to that channel.

### Set Up a Honeypot Channel

Designate a channel as a honeypot trap. Any user who posts in the honeypot channel is automatically banned and has their messages from the past hour deleted.

```
/server-settings honeypot-channel channel: #honeypot
```

You should see a confirmation message. The honeypot is active immediately — no bot restart required.

### Set Up Advent of Code Tracking

Configure your server's [Advent of Code](https://adventofcode.com/) leaderboard:

```
/server-settings aoc-settings aoc-key: YOUR_SESSION_KEY leaderboard-id: YOUR_LEADERBOARD_ID
```

Members can then use `/aoc-leaderboard` to see the server's ranking.

## Manage Birthday Celebrations

These commands require Administrator permission. Command replies, previews and confirmations are private.

Successful settings changes and removals disappear after 5 seconds, permission errors after 10 seconds, and validation messages and manual run results after 15 seconds. Channel details disappear after 30 seconds. Statistics and successful previews disappear after 60 seconds. These timers apply only to private replies.

### Set the Announcement Channel

```
/birthday-admin set-channel channel: #birthdays
```

Choose a server text channel where the bot can view the channel, send messages and embed links. Use `/birthday-admin view-channel` to check the setting and `/birthday-admin clear-channel` to disable announcements while keeping registrations.

### Preview or Run Announcements

Use `/birthday-admin test` to preview a single birthday or set `multiple: True` for a group preview. Use `/birthday-admin stats` to check registration counts, settings and the last processed date.

Automatic announcements start at 09:00 Australia/Sydney and can catch up later that day. Members who register or edit their birthday after 09:00 are still eligible if today's announcements have not been processed. Run `/birthday-admin run` at any Sydney local time to announce today's birthdays in the configured channel. A successful manual run also marks the date as processed.

If someone registers after today's announcements have been processed, use `/birthday-admin run force:True` and confirm to include them that day. This may notify members who were already celebrated. Otherwise, their registration remains eligible for its next annual celebration.

### Remove Registrations

Use `/birthday-admin remove user: @someone` to remove one registration, or `/birthday-admin remove-all` to clear the server's registrations while keeping its settings and processing history.

For bulk removal and forced resends, choose **Confirm** or **Cancel** in the private prompt. Only the initiating administrator can confirm, and the prompt expires after 60 seconds.

## Manage Thread Auto-Bumping

Keep important threads active by auto-bumping them on a schedule.

### Add a Thread

Navigate to the thread you want to keep active, then run:

```
/autobump-threads add thread: #your-thread
```

You should see a confirmation that the thread was added.

### List Auto-Bumped Threads

```
/autobump-threads list
```

You should see a list of all threads currently being auto-bumped.

### Remove a Thread

```
/autobump-threads remove thread: #your-thread
```

## Manage Reputation

### Take Reputation from a User

```
/rep take user: @someone
```

Removes 1 reputation point.

### Set a User's Reputation

```
/rep set user: @someone amount: 10
```

Sets the user's reputation to exactly 10.

## Moderation Commands

### Remove Users by Role from a Thread

Inside a thread, run:

```
/removeuserbyrole name: @role-name
```

All members with that role are removed from the thread. This only works inside threads, not in regular channels.

## Full Reference

See [Bot Commands Reference](../../reference/01-commands-list.md) for the complete list of admin and member commands.
