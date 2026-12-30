import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { evon } from 'mastra-gnani';
import { z } from 'zod';

const inventory = { notebooks: 17, pencils: 18 };

const checkStock = createTool({
  id: 'checkStock',
  description: 'Look up the number of units currently in stock for one product.',
  inputSchema: z.object({ product: z.enum(['notebooks', 'pencils']) }),
  execute: async ({ product }) => ({ product, available: inventory[product] }),
});

export function createInventoryAgent(voice) {
  return new Agent({
    id: 'inventory',
    name: 'Inventory assistant',
    instructions: [
      'Always check stock before answering an order question.',
      'Calculate how many more units to buy after subtracting available stock.',
      'Reply in one short English sentence with the quantity to buy in digits and the product.',
      'Never place an order.',
    ].join(' '),
    model: evon({ timeoutMs: 45000 }),
    voice,
    tools: { checkStock },
  });
}
