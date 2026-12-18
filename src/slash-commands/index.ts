import getAocLeaderboard from '../aoc/command';
import autobumpThread from '../autobump/command';
import birthdayAdmin from '../birthday/admin/command';
import birthday from '../birthday/command';
import removeUserByRole from '../moderation/moderate-users';
import referral from '../referral/command';
import reminder from '../reminder/command';
import reputation from '../reputation/command';
import serverSettings from '../server-settings/command';
import type { SlashCommand } from '../shared/discord/slash-command';
import ask8ball from './8ball';
import allCap from './all-cap';
import cowsayCommand from './cowsay';
import danhCommand from './danh-someone';
import getdisclaimer from './disclaimer';
import insultCommand from './insult';
import mockCommand from './mock-someone';
import playPowerball from './powerball';
import quoteOfTheDay from './quote-of-the-day';
import weatherCommand from './weather';
import xkcd from './xkcd';

export const commands: SlashCommand[] = [
  allCap,
  ask8ball,
  autobumpThread,
  birthday,
  birthdayAdmin,
  cowsayCommand,
  danhCommand,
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
