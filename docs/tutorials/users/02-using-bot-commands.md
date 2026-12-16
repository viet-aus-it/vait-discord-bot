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

Run `/birthday set` in your server. Enter the day, choose the month, and optionally enter a four-digit birth year. The form rejects invalid calendar dates and future dates. You can register 29 February without entering a year.

Select **Yes** for **Display age in announcements?** only if you want the bot to announce your age. This requires a valid birth year. For a new registration, the form defaults to **No**. When editing, the form shows your saved values. To clear your year, empty the year field and select **No** before submitting.

### View or Remove Your Birthday

Use `/birthday me` to check your saved date and age preference, or `/birthday remove` to delete your registration from the current server. Your form and replies are private, including any birth year you entered. Announcements show age only if you opted in, and never display your birth year.

Registration and removal confirmations disappear after 5 seconds. Validation messages disappear after 15 seconds. The `/birthday me` reply disappears after 30 seconds, and each `/birthday upcoming` page disappears 60 seconds after it is sent.

### See Upcoming Birthdays

Use `/birthday upcoming` to see this server's birthdays from today through day 30. Members can see the celebration day and month without seeing ages or birth years. The command sends no mention notifications. The bot celebrates 29 February birthdays on 28 February in non-leap years.

## Seasonal: Advent of Code

During December, track your server's [Advent of Code](https://adventofcode.com/) progress:

```
/aoc-leaderboard
```

## Full Reference

For the complete list of all commands and options, see the [Bot Commands Reference](../../reference/01-commands-list.md).
