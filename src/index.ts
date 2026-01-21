#!/usr/bin/env node
/**
 * MCP Server for SkillsMP API.
 *
 * Provides tools to search skills using keyword and AI semantic search
 * from the SkillsMP marketplace.
 *
 * Environment Variables:
 *   SKILLSMP_API_KEY: Your SkillsMP API key (required)
 *   TRANSPORT: 'stdio' (default) or 'http'
 *   PORT: HTTP port when using http transport (default: 3000)
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import axios, { AxiosError } from "axios";
import { exec } from "child_process";
import { promisify } from "util";

import {
  // Constants
  API_BASE_URL,
  // Enums
  ResponseFormat,
  // Types
  type Skill,
  type KeywordSearchResponse,
  type AISearchResponse,
  type KeywordSearchInput,
  type AISearchInput,
  type GetSkillContentInput,
  type ListRepoSkillsInput,
  type InstallSkillInput,
  // Schemas
  KeywordSearchInputSchema,
  AISearchInputSchema,
  GetSkillContentInputSchema,
  ListRepoSkillsInputSchema,
  InstallSkillInputSchema,
  // Utility functions
  getApiKey,
  makeApiRequest,
  handleApiError,
  formatSkillsMarkdown,
  formatSkillsJson,
  SKILL_FILE_NAMES,
} from "./utils.js";

const execAsync = promisify(exec);

// Create MCP server
const server = new McpServer({
  name: "skillsmp-mcp-server",
  version: "1.0.0",
});

// Register keyword search tool
server.registerTool(
  "skillsmp_search",
  {
    title: "Search Skills",
    description: `Search SkillsMP marketplace for AI coding skills by keywords.

Parameters:
- query: Search terms (e.g., "fastapi", "react testing")
- page: Page number (default: 1)
- limit: Results per page (default: 20, max: 100)
- sort_by: "stars" (default) or "recent"

Returns skills with name, description, author, stars, and GitHub URL.`,
    inputSchema: KeywordSearchInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params: KeywordSearchInput) => {
    try {
      const requestParams: Record<string, string | number | undefined> = {
        q: params.query,
        page: params.page,
        limit: params.limit,
        sortBy: params.sort_by,
      };

      const data = await makeApiRequest<KeywordSearchResponse>(
        "skills/search",
        requestParams
      );

      const skills = data.data?.skills || [];
      const total = data.data?.pagination?.total;

      if (!skills.length) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No skills found matching '${params.query}'. Try different keywords.`,
            },
          ],
        };
      }

      const output = {
        query: params.query,
        page: params.page,
        limit: params.limit,
        count: skills.length,
        total,
        has_more: total !== undefined ? total > params.page * params.limit : undefined,
        skills: skills.map((s) => ({
          name: s.name,
          description: s.description,
          stars: s.stars,
          author: s.author,
          skillUrl: s.skillUrl,
          githubUrl: s.githubUrl,
        })),
      };

      let textContent: string;
      if (params.response_format === ResponseFormat.MARKDOWN) {
        textContent = formatSkillsMarkdown(skills, params.query, total);
      } else {
        textContent = formatSkillsJson(
          skills,
          params.query,
          params.page,
          params.limit,
          total
        );
      }

      return {
        content: [{ type: "text" as const, text: textContent }],
        structuredContent: output,
      };
    } catch (error) {
      return {
        content: [{ type: "text" as const, text: handleApiError(error) }],
      };
    }
  }
);

// Register AI semantic search tool
server.registerTool(
  "skillsmp_ai_search",
  {
    title: "AI Search Skills",
    description: `Semantic search for skills using natural language queries. Powered by AI to understand intent.

Use this when keywords aren't enough - describe what you want to accomplish.

Parameters:
- query: Natural language query (e.g., "How to build REST APIs with authentication")

Examples: "tools for web scraping", "help with React testing", "automate deployments"`,
    inputSchema: AISearchInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params: AISearchInput) => {
    try {
      const data = await makeApiRequest<AISearchResponse>("skills/ai-search", {
        q: params.query,
      });

      // AI search returns skills nested in data.data[].skill
      const skills = (data.data?.data || [])
        .map((item) => item.skill)
        .filter((skill): skill is Skill => skill !== undefined);

      if (!skills.length) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No skills found for '${params.query}'. Try rephrasing your query.`,
            },
          ],
        };
      }

      const output = {
        query: params.query,
        count: skills.length,
        skills: skills.map((s) => ({
          name: s.name,
          description: s.description,
          stars: s.stars,
          author: s.author,
          skillUrl: s.skillUrl,
          githubUrl: s.githubUrl,
        })),
      };

      let textContent: string;
      if (params.response_format === ResponseFormat.MARKDOWN) {
        textContent = formatSkillsMarkdown(skills, params.query);
      } else {
        textContent = formatSkillsJson(skills, params.query);
      }

      return {
        content: [{ type: "text" as const, text: textContent }],
        structuredContent: output,
      };
    } catch (error) {
      return {
        content: [{ type: "text" as const, text: handleApiError(error) }],
      };
    }
  }
);

// Register get skill content tool
server.registerTool(
  "skillsmp_get_skill_content",
  {
    title: "Get Skill Content",
    description: `Read skill file content (SKILL.md) from a GitHub repository. Use to preview a skill before installing.

Parameters:
- owner: GitHub username/org (e.g., "anthropics")
- repo: Repository name (e.g., "claude-code")
- path: Path to skill folder (e.g., "plugins/frontend-design/skills/frontend-design")
- branch: Git branch (default: "main")

If path has no skill.md, returns directory listing.`,
    inputSchema: GetSkillContentInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params: GetSkillContentInput) => {
    try {
      // Use GitHub raw content API directly
      const basePath = params.path || "";

      for (const fileName of SKILL_FILE_NAMES) {
        const skillPath = basePath ? `${basePath}/${fileName}` : fileName;
        const rawUrl = `https://raw.githubusercontent.com/${params.owner}/${params.repo}/${params.branch}/${skillPath}`;

        try {
          const response = await axios.get(rawUrl, {
            timeout: 30000,
            headers: {
              Accept: "text/plain",
            },
          });

          return {
            content: [{ type: "text" as const, text: response.data }],
            structuredContent: {
              owner: params.owner,
              repo: params.repo,
              path: skillPath,
              branch: params.branch,
              content: response.data,
            },
          };
        } catch {
          // Try next file name
          continue;
        }
      }

      // If no skill file found, fall through to directory listing
      throw new AxiosError("Skill file not found", "404", undefined, undefined, {
        status: 404,
        statusText: "Not Found",
        headers: {},
        config: {} as never,
        data: {},
      });
    } catch (error) {
      // If skill.md not found, try listing directory via GitHub API
      if (error instanceof AxiosError && error.response?.status === 404) {
        try {
          const apiUrl = `https://api.github.com/repos/${params.owner}/${params.repo}/contents/${params.path || ""}?ref=${params.branch}`;
          const dirResponse = await axios.get(apiUrl, {
            timeout: 30000,
            headers: {
              Accept: "application/vnd.github.v3+json",
            },
          });

          const items = dirResponse.data;
          if (Array.isArray(items)) {
            const listing = items.map((item: { name: string; type: string; path: string }) => ({
              name: item.name,
              type: item.type,
              path: item.path,
            }));

            return {
              content: [
                {
                  type: "text" as const,
                  text: `Directory listing for ${params.owner}/${params.repo}/${params.path || ""}:\n\n${JSON.stringify(listing, null, 2)}`,
                },
              ],
              structuredContent: {
                owner: params.owner,
                repo: params.repo,
                path: params.path,
                branch: params.branch,
                type: "directory",
                items: listing,
              },
            };
          }

          return {
            content: [{ type: "text" as const, text: JSON.stringify(dirResponse.data, null, 2) }],
          };
        } catch {
          return {
            content: [{ type: "text" as const, text: `Error: Path '${params.path}' not found in ${params.owner}/${params.repo}` }],
          };
        }
      }
      return {
        content: [{ type: "text" as const, text: handleApiError(error) }],
      };
    }
  }
);

// Register list repo skills tool
server.registerTool(
  "skillsmp_list_repo_skills",
  {
    title: "List Repository Skills",
    description: `List all available skills in a GitHub repository without installing.

Parameters:
- source: GitHub shorthand "owner/repo" (e.g., "anthropics/claude-code")

Returns skill names and descriptions found in the repository.`,
    inputSchema: ListRepoSkillsInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params: ListRepoSkillsInput) => {
    try {
      const { stdout, stderr } = await execAsync(
        `npx add-skill "${params.source}" --list`,
        { timeout: 60000 }
      );

      const output = stdout || stderr;

      return {
        content: [{ type: "text" as const, text: output }],
      };
    } catch (error) {
      if (error instanceof Error && "stdout" in error) {
        const execError = error as { stdout?: string; stderr?: string; message: string };
        const output = execError.stdout || execError.stderr || execError.message;
        return {
          content: [{ type: "text" as const, text: `Error listing skills: ${output}` }],
        };
      }
      return {
        content: [{ type: "text" as const, text: `Error: ${error instanceof Error ? error.message : String(error)}` }],
      };
    }
  }
);

// Register install skill tool
server.registerTool(
  "skillsmp_install_skill",
  {
    title: "Install Skill",
    description: `Install skills from GitHub to AI coding agents.

Parameters:
- source: GitHub "owner/repo" (e.g., "anthropics/claude-code") [REQUIRED]
- skills: Skill names, comma-separated (e.g., "frontend-design,backend-dev") [REQUIRED]
- agents: Target agents, comma-separated [REQUIRED]
  Valid: claude-code, cursor, codex, opencode, antigravity, github-copilot, roo
- global: Install user-level instead of project-level (default: false)

Example: source="anthropics/claude-code", skills="frontend-design", agents="claude-code"`,
    inputSchema: InstallSkillInputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  async (params: InstallSkillInput) => {
    try {
      // Validate required params
      if (!params.skills || params.skills.length === 0) {
        return {
          content: [{ type: "text" as const, text: "Error: 'skills' parameter is required. Specify skill names to install (comma-separated)." }],
        };
      }
      if (!params.agents || params.agents.length === 0) {
        return {
          content: [{ type: "text" as const, text: "Error: 'agents' parameter is required. Specify target agents (e.g., 'claude-code', 'cursor')." }],
        };
      }

      // Build command: npx add-skill "source" -s skill1 skill2 -a agent1 agent2 -y [-g]
      let cmd = `npx add-skill "${params.source}"`;
      cmd += ` -s ${params.skills.map((s) => `"${s}"`).join(" ")}`;
      cmd += ` -a ${params.agents.join(" ")}`;
      cmd += " -y"; // Skip confirmation prompts

      if (params.global) {
        cmd += " -g";
      }

      const { stdout, stderr } = await execAsync(cmd, { timeout: 120000 });

      const output = stdout || stderr || "Skill installed successfully.";

      return {
        content: [{ type: "text" as const, text: output }],
        structuredContent: {
          success: true,
          command: cmd,
          source: params.source,
          skills: params.skills,
          agents: params.agents,
          global: params.global,
          output,
        },
      };
    } catch (error) {
      if (error instanceof Error && "stdout" in error) {
        const execError = error as { stdout?: string; stderr?: string; message: string };
        const output = execError.stdout || execError.stderr || execError.message;
        return {
          content: [{ type: "text" as const, text: `Installation failed: ${output}` }],
          structuredContent: {
            success: false,
            source: params.source,
            error: output,
          },
        };
      }
      return {
        content: [{ type: "text" as const, text: `Error: ${error instanceof Error ? error.message : String(error)}` }],
      };
    }
  }
);

// Transport handlers
async function runStdio(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("SkillsMP MCP server running via stdio");
}

async function runHttp(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.post("/mcp", async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  const port = parseInt(process.env.PORT || "3000", 10);
  app.listen(port, () => {
    console.error(`SkillsMP MCP server running on http://localhost:${port}/mcp`);
  });
}

// Main
const transport = process.env.TRANSPORT || "stdio";

if (transport === "http") {
  runHttp().catch((error) => {
    console.error("Server error:", error);
    process.exit(1);
  });
} else {
  runStdio().catch((error) => {
    console.error("Server error:", error);
    process.exit(1);
  });
}
