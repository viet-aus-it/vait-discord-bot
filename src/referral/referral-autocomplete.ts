import type { AutocompleteHandler } from '../shared/discord/slash-command';
import { searchServices } from './services';

export const autocomplete: AutocompleteHandler = async (interaction) => {
  const searchTerm = interaction.options.getString('service', true);

  const options = searchServices(searchTerm);
  await interaction.respond(options);
};
