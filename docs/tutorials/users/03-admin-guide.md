# Server Admin Guide

Set up and manage the VAIT Bot's admin features on your Discord server.

## Prerequisites

- Manage Channels permission for server settings, autobump and thread moderation
- Administrator permission for birthday admin commands and `/rep reset-thread`
- Administrator permission or a role named "moderator" for `/rep take` and `/rep set`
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

You should see a confirmation message. The honeypot is active immediately, with no bot restart required.

### Set Up Advent of Code Tracking

Configure your server's [Advent of Code](https://adventofcode.com/) leaderboard:

```
/server-settings set-advent-of-code-key key: YOUR_SESSION_KEY leaderboard-id: YOUR_LEADERBOARD_ID
```

Members can then use `/aoc-leaderboard` to see the server's ranking.

## Reset Thread Reputation Eligibility

Run `/rep reset-thread` inside the thread or forum post to let all members use `/rep give-thread` there again. The private reply shows how many allowances were cleared. Previous reputation points and audit entries are preserved.

## Manage Birthday Celebrations

These commands require Administrator permission. Command replies, previews and confirmations are private.

Successful settings changes and removals disappear after 5 seconds, permission errors after 10 seconds, and validation messages and manual run results after 15 seconds. Channel details disappear after 30 seconds. Statistics and successful previews disappear after 60 seconds. These timers apply to those private replies. Cancellation, expiry and some error replies have no dismissal timer.

### Set the Announcement Channel

```
/birthday-admin set-channel channel: #birthdays
```

Choose a server text channel where the bot can view the channel, send messages and embed links. Use `/birthday-admin view-channel` to check the setting and `/birthday-admin clear-channel` to disable announcements while keeping registrations and the last processed date.

### Preview or Run Announcements

Use `/birthday-admin preview` to preview a single birthday or set `multiple: True` for a group preview. Previews use sample members and send no channel messages or notifications. Use `/birthday-admin stats` to check settings, the last processed date and counts across all saved registrations. The counts can include departed members.

The deployment host determines when the scheduled job runs. Scheduled and normal manual runs can process the current Sydney date at any local time. A successful run marks that date as processed, and later normal runs skip it. If the scheduled job fails or misses a day, use `/birthday-admin run` on that Sydney date. There is no automatic same-day retry.

Announcements use an English embed and mention only eligible current members. The bot calculates an opted-in member’s age as the celebration year minus the birth year.

Wait for any scheduled run to finish and check the channel before running manually. If both runs start before either marks the date as processed, both may send announcements. A failed run may already have delivered some messages. A successful pass records the date even when nobody is eligible.

If someone registers after today's announcements have been processed, use `/birthday-admin run force:True` and confirm to include them that day. This may notify members who were already celebrated. Otherwise, their registration remains eligible for its next annual celebration.

### Remove Registrations

Use `/birthday-admin remove user: @someone` to remove one registration, or `/birthday-admin remove-all` to clear the server's registrations while keeping its settings and processing history.

For bulk removal and forced resends, choose **Confirm** or **Cancel** in the private prompt. The bot accepts buttons only from the administrator who opened the prompt, checks their permission again and closes the prompt after a choice or 60 seconds.

## Manage Thread Auto-Bumping

These commands need Manage Channels permission.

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

These commands need Administrator permission or a role named "moderator".

### Take Reputation from a User

```
/rep take user: @someone
```

Removes 1 reputation point.

### Set a User's Reputation

```
/rep set user: @someone rep: 10
```

Sets the user's reputation to exactly 10.

## Moderation Commands

These commands need Manage Channels permission.

### Remove Users by Role from a Thread

Inside a thread, run:

```
/removeuserbyrole name: @role-name
```

All members with that role are removed from the thread. This only works inside threads, not in regular channels.

## Full Reference

See [Bot Commands Reference](../../reference/01-commands-list.md) for the complete list of admin and member commands.
