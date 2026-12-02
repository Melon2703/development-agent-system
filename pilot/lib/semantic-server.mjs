import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { proposalAcknowledgement, semanticTools, proposalFeedback } from './semantic-protocol.mjs';

// This server has no product or checkpoint inputs. The native hook owns all transitions.
const server = new Server({ name: 'das-semantic', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: semanticTools }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const feedback = proposalFeedback(params.name, params.arguments);
  return { content: [{ type: 'text', text: feedback ?? proposalAcknowledgement }],
    ...(feedback && { isError: true }) };
});
await server.connect(new StdioServerTransport());
