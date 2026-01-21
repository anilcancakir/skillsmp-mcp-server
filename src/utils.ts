/**
 * Utility functions and types for SkillsMP MCP Server.
 * Extracted for testability.
 */

import { z } from "zod";
import axios, { AxiosError } from "axios";

// Constants
export const API_BASE_URL = "https://skillsmp.com/api/v1";
export const CHARACTER_LIMIT = 25000;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

// Enums
export enum ResponseFormat {
  MARKDOWN = "markdown",
  JSON = "json",
}

export enum SortBy {
  STARS = "stars",
  RECENT = "recent",
}

export enum Agent {
  CLAUDE_CODE = "claude-code",
  OPENCODE = "opencode",
  CODEX = "codex",
  CURSOR = "cursor",
  ANTIGRAVITY = "antigravity",
  GITHUB_COPILOT = "github-copilot",
  ROO = "roo",
}

// Types
export interface Skill {
  id?: string;
  name?: string;
  description?: string;
  stars?: number;
  author?: string;
  skillUrl?: string;
  githubUrl?: string;
  updatedAt?: number;
  [key: string]: unknown;
}

export interface KeywordSearchResponse {
  success?: boolean;
  data?: {
    skills?: Skill[];
    pagination?: {
      page?: number;
      limit?: number;
      total?: number;
      totalPages?: number;
      hasNext?: boolean;
      hasPrev?: boolean;
    };
  };
  error?: {
    code?: string;
    message?: string;
  };
}

export interface AISearchResult {
  file_id?: string;
  filename?: string;
  score?: number;
  skill?: Skill;
}

export interface AISearchResponse {
  success?: boolean;
  data?: {
    object?: string;
    search_query?: string;
    data?: AISearchResult[];
  };
  error?: {
    code?: string;
    message?: string;
  };
}

// Zod Schemas
export const KeywordSearchInputSchema = z
  .object({
    query: z
      .string()
      .min(1, "Query is required")
      .max(200, "Query must not exceed 200 characters")
      .describe(
        "Search query for skills (e.g., 'SEO', 'web scraper', 'data analysis')"
      ),
    page: z
      .number()
      .int()
      .min(1)
      .default(1)
      .describe("Page number for pagination"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_LIMIT)
      .default(DEFAULT_LIMIT)
      .describe(`Items per page (default: ${DEFAULT_LIMIT}, max: ${MAX_LIMIT})`),
    sort_by: z
      .nativeEnum(SortBy)
      .default(SortBy.STARS)
      .describe("Sort results by: 'stars' (default) or 'recent'"),
    response_format: z
      .nativeEnum(ResponseFormat)
      .default(ResponseFormat.MARKDOWN)
      .describe(
        "Output format: 'markdown' for human-readable or 'json' for machine-readable"
      ),
  })
  .strict();

export const AISearchInputSchema = z
  .object({
    query: z
      .string()
      .min(1, "Query is required")
      .max(500, "Query must not exceed 500 characters")
      .describe(
        "Natural language query for AI semantic search (e.g., 'How to create a web scraper', 'tools for SEO optimization')"
      ),
    response_format: z
      .nativeEnum(ResponseFormat)
      .default(ResponseFormat.MARKDOWN)
      .describe(
        "Output format: 'markdown' for human-readable or 'json' for machine-readable"
      ),
  })
  .strict();

export const GetSkillContentInputSchema = z
  .object({
    owner: z
      .string()
      .min(1)
      .describe("GitHub repository owner (e.g., 'davila7')"),
    repo: z
      .string()
      .min(1)
      .describe("GitHub repository name (e.g., 'claude-code-templates')"),
    path: z
      .string()
      .optional()
      .describe(
        "Path to skill within repo (e.g., 'cli-tool/components/skills/development/senior-prompt-engineer'). If not provided, lists available skills."
      ),
    branch: z
      .string()
      .default("main")
      .describe("Git branch (default: 'main')"),
  })
  .strict();

export const ListRepoSkillsInputSchema = z
  .object({
    source: z
      .string()
      .min(1)
      .describe(
        "GitHub shorthand 'owner/repo' (e.g., 'davila7/claude-code-templates') or full GitHub URL"
      ),
  })
  .strict();

export const InstallSkillInputSchema = z
  .object({
    source: z
      .string()
      .min(1)
      .describe(
        "GitHub shorthand 'owner/repo' (e.g., 'davila7/claude-code-templates'), full GitHub URL, or local path"
      ),
    skills: z
      .union([z.array(z.string()), z.string()])
      .transform((val) => {
        if (!val) return [];
        if (typeof val === "string") return val.split(",").map((s) => s.trim());
        return val;
      })
      .describe(
        "Skill names to install (comma-separated: 'skill1,skill2' or array). REQUIRED."
      ),
    agents: z
      .union([z.array(z.string()), z.string()])
      .transform((val) => {
        if (!val) return [];
        if (typeof val === "string") return val.split(",").map((s) => s.trim());
        return val;
      })
      .describe(
        "Target agents (comma-separated: 'claude-code,cursor'). Valid: opencode, claude-code, codex, cursor, antigravity, github-copilot, roo. REQUIRED."
      ),
    global: z
      .union([z.boolean(), z.string()])
      .default(false)
      .transform((val) => val === true || val === "true")
      .describe(
        "Install globally (user-level) instead of project-level (default: false)"
      ),
  })
  .strict();

// Inferred types from schemas
export type KeywordSearchInput = z.infer<typeof KeywordSearchInputSchema>;
export type AISearchInput = z.infer<typeof AISearchInputSchema>;
export type GetSkillContentInput = z.infer<typeof GetSkillContentInputSchema>;
export type ListRepoSkillsInput = z.infer<typeof ListRepoSkillsInputSchema>;
export type InstallSkillInput = z.infer<typeof InstallSkillInputSchema>;

// Utility Functions
export function getApiKey(): string {
  const apiKey = process.env.SKILLSMP_API_KEY;
  if (!apiKey) {
    throw new Error(
      "SKILLSMP_API_KEY environment variable is required. Set it with your SkillsMP API key."
    );
  }
  return apiKey;
}

export async function makeApiRequest<T>(
  endpoint: string,
  params: Record<string, string | number | undefined>
): Promise<T> {
  const apiKey = getApiKey();

  const filteredParams: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      filteredParams[key] = value;
    }
  }

  const response = await axios.get<T>(`${API_BASE_URL}/${endpoint}`, {
    params: filteredParams,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
    timeout: 30000,
  });

  return response.data;
}

export function handleApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    if (error.response) {
      const status = error.response.status;
      const data = error.response.data as
        | { error?: { code?: string; message?: string } }
        | undefined;
      const errorCode = data?.error?.code;
      const errorMsg = data?.error?.message;

      if (status === 401) {
        if (errorCode === "MISSING_API_KEY") {
          return "Error: API key not provided. Set SKILLSMP_API_KEY environment variable.";
        }
        if (errorCode === "INVALID_API_KEY") {
          return "Error: Invalid API key. Check your SKILLSMP_API_KEY value.";
        }
        return `Error: Authentication failed - ${errorMsg || "Unknown auth error"}`;
      }
      if (status === 400) {
        return `Error: Bad request - ${errorMsg || "Check your query parameters."}`;
      }
      if (status === 429) {
        return "Error: Rate limit exceeded. Please wait before making more requests.";
      }
      if (status === 500) {
        return "Error: SkillsMP server error. Please try again later.";
      }
      return `Error: API request failed (${status}) - ${errorMsg || "Unknown error"}`;
    }
    if (error.code === "ECONNABORTED") {
      return "Error: Request timed out. Please try again.";
    }
    if (error.code === "ENOTFOUND" || error.code === "ECONNREFUSED") {
      return "Error: Cannot connect to SkillsMP API. Check your network connection.";
    }
  }
  if (error instanceof Error) {
    return `Error: ${error.message}`;
  }
  return `Error: Unexpected error - ${String(error)}`;
}

export function formatSkillsMarkdown(
  skills: Skill[],
  query: string,
  total?: number
): string {
  const lines: string[] = [`# Skills Search Results: '${query}'`, ""];

  if (total !== undefined) {
    lines.push(`Found ${total} skills (showing ${skills.length})`);
  } else {
    lines.push(`Found ${skills.length} skills`);
  }
  lines.push("");

  for (const skill of skills) {
    const name = skill.name || "Unknown";
    const description = skill.description || "No description";
    const stars = skill.stars || 0;
    const author = skill.author || "Unknown";
    const skillUrl = skill.skillUrl || "";
    const githubUrl = skill.githubUrl || "";

    lines.push(`## ${name}`);
    if (stars) {
      lines.push(`⭐ ${stars} stars | By: ${author}`);
    } else {
      lines.push(`By: ${author}`);
    }
    lines.push("");
    lines.push(description);
    if (skillUrl) {
      lines.push(`\n🔗 [View Skill](${skillUrl})`);
    }
    if (githubUrl) {
      lines.push(`📦 [GitHub](${githubUrl})`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}

export function formatSkillsJson(
  skills: Skill[],
  query: string,
  page: number = 1,
  limit: number = DEFAULT_LIMIT,
  total?: number
): string {
  const response: Record<string, unknown> = {
    query,
    page,
    limit,
    count: skills.length,
    skills,
  };

  if (total !== undefined) {
    response.total = total;
    response.has_more = total > page * limit;
  }

  let result = JSON.stringify(response, null, 2);

  if (result.length > CHARACTER_LIMIT) {
    const half = Math.max(1, Math.floor(skills.length / 2));
    response.skills = skills.slice(0, half);
    response.truncated = true;
    response.truncation_message = `Response truncated from ${skills.length} to ${half} items. Use 'page' parameter to see more results.`;
    result = JSON.stringify(response, null, 2);
  }

  return result;
}

// Command building utility for install
export function buildInstallCommand(params: {
  source: string;
  skills: string[];
  agents: string[];
  global: boolean;
}): string {
  let cmd = `npx add-skill "${params.source}"`;
  cmd += ` -s ${params.skills.map((s) => `"${s}"`).join(" ")}`;
  cmd += ` -a ${params.agents.join(" ")}`;
  cmd += " -y";
  if (params.global) {
    cmd += " -g";
  }
  return cmd;
}

// GitHub URL construction utilities
export function buildRawGitHubUrl(
  owner: string,
  repo: string,
  branch: string,
  path: string
): string {
  return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
}

export function buildGitHubApiUrl(
  owner: string,
  repo: string,
  path: string,
  branch: string
): string {
  return `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`;
}

export const SKILL_FILE_NAMES = ["skill.md", "SKILL.md", "Skill.md"];

export function buildSkillPath(basePath: string, fileName: string): string {
  return basePath ? `${basePath}/${fileName}` : fileName;
}
