import * as referral from '../referral';
import * as reminder from '../reminder';
import * as reputation from '../reputation';
import * as serverSettings from '../server-settings';
import type { SlashCommand } from '../shared/discord/slash-command';
import ask8ball from './8ball';
import allCap from './all-cap';
import getAocLeaderboard from './aoc-leaderboard';
import autobumpThread from './autobump-threads';
import birthday from './birthday';
import birthdayAdmin from './birthday-admin';
import cowsayCommand from './cowsay';
import danhCommand from './danh-someone';
import getdisclaimer from './disclaimer';
import insultCommand from './insult';
import mockCommand from './mock-someone';
import removeUserByRole from './moderate-users';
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
  ...referral.commands,
  ...reminder.commands,
  removeUserByRole,
  ...reputation.commands,
  ...serverSettings.commands,
  weatherCommand,
  xkcd,
];
