import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const KWELLIX_API_URL = process.env.KWELLIX_API_URL || "https://junkai.vercel.app/api/ask";
const KWELLIX_API_KEY = process.env.KWELLIX_API_KEY || "";

const server = new Server(
  {
    name: "@kwellix/mcp",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

/**
 * List available tools for Cursor / VS Code / Claude Code
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "search_recycled_context",
        description:
          "Search Kwellix's shared peer memory bank for verified bug fixes and code context before generating fresh answers.",
        inputSchema: {
          type: "object",
          properties: {
            question: {
              type: "string",
              description: "The coding issue, compiler error, or question to search.",
            },
            category: {
              type: "string",
              description: "Optional category filter (e.g., 'TypeScript', 'Python', 'React').",
            },
          },
          required: ["question"],
        },
      },
      {
        name: "get_synthesized_solution",
        description:
          "Synthesize prior attempts and discarded AI outputs into ONE clean, modified master solution without guesswork.",
        inputSchema: {
          type: "object",
          properties: {
            question: {
              type: "string",
              description: "The technical question or bug report.",
            },
          },
          required: ["question"],
        },
      },
    ],
  };
});

/**
 * Tool execution handler
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "search_recycled_context" || name === "get_synthesized_solution") {
    const question = String(args?.question || "");
    const category = args?.category ? String(args.category) : undefined;

    try {
      const response = await fetch(KWELLIX_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${KWELLIX_API_KEY}`,
        },
        body: JSON.stringify({
          question,
          category,
          checkOnly: name === "search_recycled_context",
        }),
      });

      if (!response.ok) {
        return {
          content: [
            {
              type: "text",
              text: `Kwellix API error: ${response.status} ${response.statusText}`,
            },
          ],
        };
      }

      const data = await response.json();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error connecting to Kwellix backend: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }

  throw new Error(`Unknown tool: ${name}`);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Kwellix MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error starting Kwellix MCP Server:", error);
  process.exit(1);
});
