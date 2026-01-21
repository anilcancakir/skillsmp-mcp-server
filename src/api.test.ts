import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import {
  makeApiRequest,
  getApiKey,
  API_BASE_URL,
  buildRawGitHubUrl,
  buildGitHubApiUrl,
  buildSkillPath,
  SKILL_FILE_NAMES,
} from "./utils.js";

describe("API Request Functions", () => {
  let mock: MockAdapter;
  const originalEnv = process.env.SKILLSMP_API_KEY;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    process.env.SKILLSMP_API_KEY = "test-api-key";
  });

  afterEach(() => {
    mock.restore();
    if (originalEnv !== undefined) {
      process.env.SKILLSMP_API_KEY = originalEnv;
    } else {
      delete process.env.SKILLSMP_API_KEY;
    }
  });

  describe("getApiKey", () => {
    it("returns API key from environment", () => {
      expect(getApiKey()).toBe("test-api-key");
    });

    it("throws when API key not set", () => {
      delete process.env.SKILLSMP_API_KEY;
      expect(() => getApiKey()).toThrow("SKILLSMP_API_KEY");
    });

    it("throws when API key is empty string", () => {
      process.env.SKILLSMP_API_KEY = "";
      expect(() => getApiKey()).toThrow("SKILLSMP_API_KEY");
    });
  });

  describe("makeApiRequest", () => {
    it("sends request with correct headers", async () => {
      mock.onGet(`${API_BASE_URL}/test`).reply((config) => {
        expect(config.headers?.Authorization).toBe("Bearer test-api-key");
        expect(config.headers?.Accept).toBe("application/json");
        return [200, { data: "test" }];
      });

      await makeApiRequest("test", {});
    });

    it("filters undefined params", async () => {
      mock.onGet(`${API_BASE_URL}/test`).reply((config) => {
        expect(config.params).not.toHaveProperty("undefined_key");
        expect(config.params.defined_key).toBe("value");
        return [200, { data: "test" }];
      });

      await makeApiRequest("test", {
        defined_key: "value",
        undefined_key: undefined,
      });
    });

    it("passes through all defined params", async () => {
      mock.onGet(`${API_BASE_URL}/test`).reply((config) => {
        expect(config.params.string_param).toBe("string");
        expect(config.params.number_param).toBe(42);
        return [200, { data: "test" }];
      });

      await makeApiRequest("test", {
        string_param: "string",
        number_param: 42,
      });
    });

    it("returns response data", async () => {
      const expectedData = { skills: [{ name: "skill1" }] };
      mock.onGet(`${API_BASE_URL}/test`).reply(200, expectedData);

      const result = await makeApiRequest<typeof expectedData>("test", {});
      expect(result).toEqual(expectedData);
    });

    it("throws on network error", async () => {
      mock.onGet(`${API_BASE_URL}/test`).networkError();

      await expect(makeApiRequest("test", {})).rejects.toThrow();
    });

    it("throws on timeout", async () => {
      mock.onGet(`${API_BASE_URL}/test`).timeout();

      await expect(makeApiRequest("test", {})).rejects.toThrow();
    });

    it("throws on 4xx errors", async () => {
      mock.onGet(`${API_BASE_URL}/test`).reply(400, { error: "Bad request" });

      await expect(makeApiRequest("test", {})).rejects.toThrow();
    });

    it("throws on 5xx errors", async () => {
      mock.onGet(`${API_BASE_URL}/test`).reply(500, { error: "Server error" });

      await expect(makeApiRequest("test", {})).rejects.toThrow();
    });

    it("constructs correct URL with endpoint", async () => {
      mock.onGet(`${API_BASE_URL}/skills/search`).reply(200, { data: [] });

      await makeApiRequest("skills/search", { q: "test" });
      expect(mock.history.get.length).toBe(1);
      expect(mock.history.get[0].url).toBe(`${API_BASE_URL}/skills/search`);
    });
  });

  describe("API_BASE_URL constant", () => {
    it("has correct value", () => {
      expect(API_BASE_URL).toBe("https://skillsmp.com/api/v1");
    });
  });
});

describe("API Response Parsing", () => {
  describe("Keyword Search Response", () => {
    it("parses skills from data.skills array", () => {
      const response = {
        success: true,
        data: {
          skills: [
            { name: "skill1", stars: 10 },
            { name: "skill2", stars: 20 },
          ],
          pagination: {
            page: 1,
            limit: 20,
            total: 100,
          },
        },
      };

      const skills = response.data?.skills || [];
      const total = response.data?.pagination?.total;

      expect(skills).toHaveLength(2);
      expect(skills[0].name).toBe("skill1");
      expect(total).toBe(100);
    });

    it("handles empty skills array", () => {
      const response = {
        success: true,
        data: {
          skills: [],
          pagination: { total: 0 },
        },
      };

      const skills = response.data?.skills || [];
      expect(skills).toHaveLength(0);
    });

    it("handles missing pagination", () => {
      const response = {
        success: true,
        data: {
          skills: [{ name: "skill1" }],
        },
      };

      const total = response.data?.pagination?.total;
      expect(total).toBeUndefined();
    });

    it("handles null/undefined data", () => {
      const response: { success: boolean; data?: { skills?: unknown[] } } = { success: false };
      const skills = response.data?.skills || [];
      expect(skills).toHaveLength(0);
    });
  });

  describe("AI Search Response", () => {
    it("parses skills from data.data[].skill structure", () => {
      const response = {
        success: true,
        data: {
          object: "search_results",
          search_query: "test query",
          data: [
            { file_id: "1", score: 0.9, skill: { name: "skill1" } },
            { file_id: "2", score: 0.8, skill: { name: "skill2" } },
          ],
        },
      };

      type SkillType = { name: string };
      const skills = (response.data?.data || [])
        .map((item) => item.skill)
        .filter((skill): skill is SkillType => skill !== undefined);

      expect(skills).toHaveLength(2);
      expect(skills[0].name).toBe("skill1");
    });

    it("filters out items with undefined skill", () => {
      const response = {
        success: true,
        data: {
          data: [
            { file_id: "1", score: 0.9, skill: { name: "skill1" } },
            { file_id: "2", score: 0.8, skill: undefined },
            { file_id: "3", score: 0.7 } as { file_id: string; score: number; skill?: { name: string } },
          ],
        },
      };

      type SkillType = { name: string };
      const skills = (response.data?.data || [])
        .map((item) => item.skill)
        .filter((skill): skill is SkillType => skill !== undefined);

      expect(skills).toHaveLength(1);
      expect(skills[0].name).toBe("skill1");
    });

    it("handles empty data array", () => {
      const response = {
        success: true,
        data: {
          data: [],
        },
      };

      type SkillType = { name: string };
      const skills = (response.data?.data || [])
        .map((item: { skill?: SkillType }) => item.skill)
        .filter((skill): skill is SkillType => skill !== undefined);

      expect(skills).toHaveLength(0);
    });
  });
});

describe("GitHub URL Construction", () => {
  describe("buildRawGitHubUrl", () => {
    it("builds correct URL for root skill file", () => {
      const url = buildRawGitHubUrl("anthropics", "claude-code", "main", "skill.md");
      expect(url).toBe("https://raw.githubusercontent.com/anthropics/claude-code/main/skill.md");
    });

    it("builds correct URL for nested skill file", () => {
      const url = buildRawGitHubUrl(
        "anthropics",
        "claude-code",
        "main",
        "plugins/frontend/skill.md"
      );
      expect(url).toBe(
        "https://raw.githubusercontent.com/anthropics/claude-code/main/plugins/frontend/skill.md"
      );
    });

    it("handles different branches", () => {
      const url = buildRawGitHubUrl("owner", "repo", "develop", "skill.md");
      expect(url).toContain("/develop/");
      expect(url).toBe("https://raw.githubusercontent.com/owner/repo/develop/skill.md");
    });

    it("handles branch with slashes", () => {
      const url = buildRawGitHubUrl("owner", "repo", "feature/new-skill", "skill.md");
      expect(url).toBe("https://raw.githubusercontent.com/owner/repo/feature/new-skill/skill.md");
    });
  });

  describe("buildGitHubApiUrl", () => {
    it("builds correct API URL for root path", () => {
      const url = buildGitHubApiUrl("anthropics", "claude-code", "", "main");
      expect(url).toBe("https://api.github.com/repos/anthropics/claude-code/contents/?ref=main");
    });

    it("builds correct API URL for nested path", () => {
      const url = buildGitHubApiUrl("anthropics", "claude-code", "skills/frontend", "main");
      expect(url).toBe(
        "https://api.github.com/repos/anthropics/claude-code/contents/skills/frontend?ref=main"
      );
    });

    it("handles different branches", () => {
      const url = buildGitHubApiUrl("owner", "repo", "path", "develop");
      expect(url).toContain("ref=develop");
    });
  });

  describe("SKILL_FILE_NAMES constant", () => {
    it("contains all case variations", () => {
      expect(SKILL_FILE_NAMES).toContain("skill.md");
      expect(SKILL_FILE_NAMES).toContain("SKILL.md");
      expect(SKILL_FILE_NAMES).toContain("Skill.md");
    });

    it("has exactly 3 variations", () => {
      expect(SKILL_FILE_NAMES).toHaveLength(3);
    });
  });

  describe("buildSkillPath", () => {
    it("handles empty path (root level)", () => {
      const skillPath = buildSkillPath("", "skill.md");
      expect(skillPath).toBe("skill.md");
    });

    it("handles nested path", () => {
      const skillPath = buildSkillPath("plugins/frontend", "skill.md");
      expect(skillPath).toBe("plugins/frontend/skill.md");
    });

    it("handles deeply nested path", () => {
      const skillPath = buildSkillPath("a/b/c/d", "SKILL.md");
      expect(skillPath).toBe("a/b/c/d/SKILL.md");
    });

    it("handles path with trailing slash correctly", () => {
      // Note: the function doesn't strip trailing slashes
      const skillPath = buildSkillPath("path/", "skill.md");
      expect(skillPath).toBe("path//skill.md");
    });
  });
});
