import ask8ball from './8ball/command';
import allCap from './all-cap/command';
import getAocLeaderboard from './aoc/command';
import autobumpThread from './autobump/command';
import birthdayAdmin from './birthday/admin/command';
import birthday from './birthday/command';
import cowsayCommand from './cowsay/command';
import danhCommand from './danh-someone/command';
import devjoke from './devjoke/command';
import getdisclaimer from './disclaimer/command';
import insultCommand from './insult/command';
import mockCommand from './mock-someone/command';
import removeUserByRole from './moderation/command';
import playPowerball from './powerball/command';
import quoteOfTheDay from './quote-of-the-day/command';
import referral from './referral/command';
import reminder from './reminder/command';
import reputation from './reputation/command';
import serverSettings from './server-settings/command';
import type { ContextMenuCommand } from './shared/discord/context-menu-command';
import type { SlashCommand } from './shared/discord/slash-command';
import weatherCommand from './weather/command';
import xkcd from './xkcd/command';

export const slashCommands: SlashCommand[] = [
  allCap,
  ask8ball,
  autobumpThread,
  birthday,
  birthdayAdmin,
  cowsayCommand,
  danhCommand,
  devjoke,
  getAocLeaderboard,
  getdisclaimer,
  insultCommand,
  mockCommand,
  playPowerball,
  quoteOfTheDay,
  referral,
  reminder,
  removeUserByRole,
  reputation,
  serverSettings,
  weatherCommand,
  xkcd,
];

export const contextMenuCommands: ContextMenuCommand[] = [];
