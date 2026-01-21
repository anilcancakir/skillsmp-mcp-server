import { describe, it, expect } from "vitest";
import {
  InstallSkillInputSchema,
  KeywordSearchInputSchema,
  AISearchInputSchema,
  GetSkillContentInputSchema,
  ListRepoSkillsInputSchema,
} from "./utils.js";

describe("InstallSkillInputSchema", () => {
  describe("skills transform", () => {
    it("parses comma-separated string to array", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1,skill2,skill3",
        agents: "claude-code",
      });
      expect(result.skills).toEqual(["skill1", "skill2", "skill3"]);
    });

    it("trims whitespace from skill names", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: " skill1 , skill2 ",
        agents: "claude-code",
      });
      expect(result.skills).toEqual(["skill1", "skill2"]);
    });

    it("accepts array input unchanged", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: ["skill1", "skill2"],
        agents: "claude-code",
      });
      expect(result.skills).toEqual(["skill1", "skill2"]);
    });

    it("returns empty array for empty string input", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "",
        agents: "claude-code",
      });
      // Empty string is falsy, so transform returns []
      expect(result.skills).toEqual([]);
    });
  });

  describe("agents transform", () => {
    it("parses comma-separated string to array", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code,cursor,codex",
      });
      expect(result.agents).toEqual(["claude-code", "cursor", "codex"]);
    });

    it("trims whitespace from agent names", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: " claude-code , cursor ",
      });
      expect(result.agents).toEqual(["claude-code", "cursor"]);
    });

    it("accepts array input unchanged", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: ["claude-code", "cursor"],
      });
      expect(result.agents).toEqual(["claude-code", "cursor"]);
    });
  });

  describe("global transform", () => {
    it("transforms string 'true' to boolean true", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
        global: "true",
      });
      expect(result.global).toBe(true);
    });

    it("transforms string 'false' to boolean false", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
        global: "false",
      });
      expect(result.global).toBe(false);
    });

    it("accepts boolean true directly", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
        global: true,
      });
      expect(result.global).toBe(true);
    });

    it("accepts boolean false directly", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
        global: false,
      });
      expect(result.global).toBe(false);
    });

    it("defaults to false when not provided", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
      });
      expect(result.global).toBe(false);
    });

    it("treats other string values as false", () => {
      const result = InstallSkillInputSchema.parse({
        source: "owner/repo",
        skills: "skill1",
        agents: "claude-code",
        global: "yes",
      });
      expect(result.global).toBe(false);
    });
  });

  describe("validation errors", () => {
    it("rejects empty source", () => {
      expect(() =>
        InstallSkillInputSchema.parse({
          source: "",
          skills: "skill1",
          agents: "claude-code",
        })
      ).toThrow();
    });

    it("rejects missing source", () => {
      expect(() =>
        InstallSkillInputSchema.parse({
          skills: "skill1",
          agents: "claude-code",
        })
      ).toThrow();
    });

    it("rejects extra fields (strict mode)", () => {
      expect(() =>
        InstallSkillInputSchema.parse({
          source: "owner/repo",
          skills: "skill1",
          agents: "claude-code",
          unknownField: "value",
        })
      ).toThrow();
    });
  });
});

describe("KeywordSearchInputSchema", () => {
  it("applies default values", () => {
    const result = KeywordSearchInputSchema.parse({ query: "test" });
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
    expect(result.sort_by).toBe("stars");
    expect(result.response_format).toBe("markdown");
  });

  it("accepts custom values", () => {
    const result = KeywordSearchInputSchema.parse({
      query: "test",
      page: 3,
      limit: 50,
      sort_by: "recent",
      response_format: "json",
    });
    expect(result.page).toBe(3);
    expect(result.limit).toBe(50);
    expect(result.sort_by).toBe("recent");
    expect(result.response_format).toBe("json");
  });

  it("rejects query exceeding 200 characters", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "a".repeat(201) })
    ).toThrow();
  });

  it("accepts query at exactly 200 characters", () => {
    const result = KeywordSearchInputSchema.parse({ query: "a".repeat(200) });
    expect(result.query).toHaveLength(200);
  });

  it("rejects empty query", () => {
    expect(() => KeywordSearchInputSchema.parse({ query: "" })).toThrow();
  });

  it("rejects missing query", () => {
    expect(() => KeywordSearchInputSchema.parse({})).toThrow();
  });

  it("enforces min limit of 1", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", limit: 0 })
    ).toThrow();
  });

  it("enforces max limit of 100", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", limit: 101 })
    ).toThrow();
  });

  it("accepts limit at exactly 100", () => {
    const result = KeywordSearchInputSchema.parse({ query: "test", limit: 100 });
    expect(result.limit).toBe(100);
  });

  it("enforces min page of 1", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", page: 0 })
    ).toThrow();
  });

  it("rejects invalid sort_by value", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", sort_by: "invalid" })
    ).toThrow();
  });

  it("rejects invalid response_format value", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", response_format: "xml" })
    ).toThrow();
  });

  it("rejects extra fields (strict mode)", () => {
    expect(() =>
      KeywordSearchInputSchema.parse({ query: "test", extraField: "value" })
    ).toThrow();
  });
});

describe("AISearchInputSchema", () => {
  it("applies default response_format", () => {
    const result = AISearchInputSchema.parse({ query: "test" });
    expect(result.response_format).toBe("markdown");
  });

  it("accepts json response_format", () => {
    const result = AISearchInputSchema.parse({
      query: "test",
      response_format: "json",
    });
    expect(result.response_format).toBe("json");
  });

  it("rejects query exceeding 500 characters", () => {
    expect(() =>
      AISearchInputSchema.parse({ query: "a".repeat(501) })
    ).toThrow();
  });

  it("accepts query at exactly 500 characters", () => {
    const result = AISearchInputSchema.parse({ query: "a".repeat(500) });
    expect(result.query).toHaveLength(500);
  });

  it("rejects empty query", () => {
    expect(() => AISearchInputSchema.parse({ query: "" })).toThrow();
  });

  it("rejects missing query", () => {
    expect(() => AISearchInputSchema.parse({})).toThrow();
  });

  it("rejects invalid response_format value", () => {
    expect(() =>
      AISearchInputSchema.parse({ query: "test", response_format: "html" })
    ).toThrow();
  });

  it("rejects extra fields (strict mode)", () => {
    expect(() =>
      AISearchInputSchema.parse({ query: "test", extra: "field" })
    ).toThrow();
  });
});

describe("GetSkillContentInputSchema", () => {
  it("applies default branch 'main'", () => {
    const result = GetSkillContentInputSchema.parse({
      owner: "anthropics",
      repo: "claude-code",
    });
    expect(result.branch).toBe("main");
  });

  it("accepts custom branch", () => {
    const result = GetSkillContentInputSchema.parse({
      owner: "anthropics",
      repo: "claude-code",
      branch: "develop",
    });
    expect(result.branch).toBe("develop");
  });

  it("allows optional path", () => {
    const result = GetSkillContentInputSchema.parse({
      owner: "anthropics",
      repo: "claude-code",
    });
    expect(result.path).toBeUndefined();
  });

  it("accepts path parameter", () => {
    const result = GetSkillContentInputSchema.parse({
      owner: "anthropics",
      repo: "claude-code",
      path: "skills/frontend",
    });
    expect(result.path).toBe("skills/frontend");
  });

  it("rejects empty owner", () => {
    expect(() =>
      GetSkillContentInputSchema.parse({
        owner: "",
        repo: "claude-code",
      })
    ).toThrow();
  });

  it("rejects missing owner", () => {
    expect(() =>
      GetSkillContentInputSchema.parse({
        repo: "claude-code",
      })
    ).toThrow();
  });

  it("rejects empty repo", () => {
    expect(() =>
      GetSkillContentInputSchema.parse({
        owner: "anthropics",
        repo: "",
      })
    ).toThrow();
  });

  it("rejects missing repo", () => {
    expect(() =>
      GetSkillContentInputSchema.parse({
        owner: "anthropics",
      })
    ).toThrow();
  });

  it("rejects extra fields (strict mode)", () => {
    expect(() =>
      GetSkillContentInputSchema.parse({
        owner: "anthropics",
        repo: "claude-code",
        extra: "field",
      })
    ).toThrow();
  });
});

describe("ListRepoSkillsInputSchema", () => {
  it("requires source parameter", () => {
    expect(() => ListRepoSkillsInputSchema.parse({})).toThrow();
  });

  it("accepts valid source", () => {
    const result = ListRepoSkillsInputSchema.parse({
      source: "anthropics/claude-code",
    });
    expect(result.source).toBe("anthropics/claude-code");
  });

  it("rejects empty source", () => {
    expect(() =>
      ListRepoSkillsInputSchema.parse({ source: "" })
    ).toThrow();
  });

  it("rejects extra fields (strict mode)", () => {
    expect(() =>
      ListRepoSkillsInputSchema.parse({
        source: "anthropics/claude-code",
        extra: "field",
      })
    ).toThrow();
  });
});
