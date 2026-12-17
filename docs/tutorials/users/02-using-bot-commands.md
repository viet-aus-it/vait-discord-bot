# Using Bot Commands

A walkthrough of the VAIT Bot's key command categories.

## Fun Commands

These commands keep the community chat lively.

### Cowsay

Generate ASCII art of a cow speaking your text:

```
/cowsay text: Hello VAIT!
```

### Mock Someone

Reformat the previous message in aLtErNaTiNg CaSe:

```
/mock
```

### Hit and Insult

Tag members for some playful banter:

```
/hit @username
/insult @username
```

### Share an XKCD Comic

Use `/xkcd` to share a random [XKCD](https://xkcd.com/) comic in the channel. Use `/xkcd number:614` to select a specific comic. Each result includes a link to the original comic, its image, alt text and publication date.

## Reputation System

The reputation system lets community members recognise each other.

### Give Reputation

Thank someone who helped you:

```
/rep give user: @helpful-person
```

### Check Reputation

See your own or someone else's reputation:

```
/rep check
/rep check user: @someone
```

### Leaderboard

See the top community members by reputation:

```
/rep leaderboard
/rep leaderboard size: 20
```

## Referral Codes

Share and find referral codes within the community.

### Add a Referral Code

```
/referral new service: Uber code: ABC123 expiry: 2025-12-31
```

### Find a Referral Code

```
/referral random service: Uber
```

## Reminders

Set personal reminders that the bot will send you at the scheduled time.

### Set a Reminder by Date

```
/reminder on date: 2025-06-15 message: Submit tax return
```

### Set a Reminder by Duration

```
/reminder in duration: 2h message: Check the oven
```

### Manage Reminders

```
/reminder list
/reminder update id: abc123
/reminder delete id: abc123
```

## Birthdays

### Register or Edit Your Birthday

Run `/birthday set` in your server. The form opens with blank day and year fields and no month selected, including when you edit an existing registration. Enter the day, choose the month and optionally enter a four-digit birth year. The bot rejects invalid calendar dates and future dates when a year is supplied. You can register 29 February without a year.

Age display defaults to **No** on each form. Select **Yes** and enter a valid birth year to show your age in announcements. To clear a saved year, re-enter the day and month, leave the year blank and keep **No**. Closing the form, leaving it unsubmitted for two minutes or submitting invalid values leaves your saved registration and preference intact.

### View or Remove Your Birthday

Use `/birthday me` to check your saved date and age preference, or `/birthday remove` to delete your registration from the current server. Your form and replies are private, including any birth year you entered. Announcements show age only if you opted in, and never display your birth year.

Successful registration and removal replies are scheduled for deletion after 5 seconds. Validation messages disappear after 15 seconds. The `/birthday me` reply disappears after 30 seconds, and each `/birthday upcoming` page disappears 60 seconds after it is sent.

### See Upcoming Birthdays

Use `/birthday upcoming` to see current server members' birthdays from today through day 30, inclusive, using the Sydney calendar date. Members can see the celebration day and month without seeing ages or birth years. The command sends no mention notifications. The bot celebrates 29 February birthdays on 28 February in non-leap years.

## Seasonal: Advent of Code

During December, track your server's [Advent of Code](https://adventofcode.com/) progress:

```
/aoc-leaderboard
```

## Full Reference

For the complete list of all commands and options, see the [Bot Commands Reference](../../reference/01-commands-list.md).
