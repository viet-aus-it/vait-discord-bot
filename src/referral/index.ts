import type { SlashCommand } from '../shared/discord/slash-command';
import command from './command';

export const commands: SlashCommand[] = [command];

export { cleanupExpiredCode } from './utils';
