import { describe, it, expect } from "vitest";
import {
  formatSkillsMarkdown,
  formatSkillsJson,
  type Skill,
  CHARACTER_LIMIT,
} from "./utils.js";

const mockSkill: Skill = {
  name: "test-skill",
  description: "A test skill for testing",
  stars: 42,
  author: "testuser",
  skillUrl: "https://skillsmp.com/skills/test",
  githubUrl: "https://github.com/testuser/test",
};

describe("formatSkillsMarkdown", () => {
  it("formats single skill correctly", () => {
    const result = formatSkillsMarkdown([mockSkill], "test query");
    expect(result).toContain("# Skills Search Results: 'test query'");
    expect(result).toContain("## test-skill");
    expect(result).toContain("⭐ 42 stars");
    expect(result).toContain("By: testuser");
    expect(result).toContain("A test skill for testing");
    expect(result).toContain("[View Skill](https://skillsmp.com/skills/test)");
    expect(result).toContain("[GitHub](https://github.com/testuser/test)");
  });

  it("handles skill with missing optional fields", () => {
    const minimalSkill: Skill = {};
    const result = formatSkillsMarkdown([minimalSkill], "query");
    expect(result).toContain("## Unknown");
    expect(result).toContain("No description");
    expect(result).toContain("By: Unknown");
    expect(result).not.toContain("⭐");
    expect(result).not.toContain("[View Skill]");
    expect(result).not.toContain("[GitHub]");
  });

  it("shows total count when provided", () => {
    const result = formatSkillsMarkdown([mockSkill], "query", 100);
    expect(result).toContain("Found 100 skills (showing 1)");
  });

  it("shows count without total when not provided", () => {
    const result = formatSkillsMarkdown([mockSkill], "query");
    expect(result).toContain("Found 1 skills");
    expect(result).not.toContain("showing");
  });

  it("handles empty skills array", () => {
    const result = formatSkillsMarkdown([], "query");
    expect(result).toContain("Found 0 skills");
    expect(result).not.toContain("##"); // No skill headers
  });

  it("handles skill with zero stars (shows By: only)", () => {
    const zeroStarsSkill: Skill = { ...mockSkill, stars: 0 };
    const result = formatSkillsMarkdown([zeroStarsSkill], "query");
    expect(result).toContain("By: testuser");
    expect(result).not.toContain("⭐");
  });

  it("handles skill with stars but no author", () => {
    const noAuthorSkill: Skill = { ...mockSkill, author: undefined };
    const result = formatSkillsMarkdown([noAuthorSkill], "query");
    expect(result).toContain("⭐ 42 stars");
    expect(result).toContain("By: Unknown");
  });

  it("handles skill with only skillUrl", () => {
    const onlySkillUrlSkill: Skill = {
      name: "skill",
      skillUrl: "https://example.com",
    };
    const result = formatSkillsMarkdown([onlySkillUrlSkill], "query");
    expect(result).toContain("[View Skill](https://example.com)");
    expect(result).not.toContain("[GitHub]");
  });

  it("handles skill with only githubUrl", () => {
    const onlyGithubUrlSkill: Skill = {
      name: "skill",
      githubUrl: "https://github.com/user/repo",
    };
    const result = formatSkillsMarkdown([onlyGithubUrlSkill], "query");
    expect(result).toContain("[GitHub](https://github.com/user/repo)");
    expect(result).not.toContain("[View Skill]");
  });

  it("formats multiple skills", () => {
    const skills: Skill[] = [
      { name: "skill1", description: "First skill" },
      { name: "skill2", description: "Second skill" },
      { name: "skill3", description: "Third skill" },
    ];
    const result = formatSkillsMarkdown(skills, "test");
    expect(result).toContain("## skill1");
    expect(result).toContain("## skill2");
    expect(result).toContain("## skill3");
    expect(result).toContain("First skill");
    expect(result).toContain("Second skill");
    expect(result).toContain("Third skill");
    expect(result).toContain("Found 3 skills");
  });

  it("includes separator between skills", () => {
    const skills: Skill[] = [
      { name: "skill1" },
      { name: "skill2" },
    ];
    const result = formatSkillsMarkdown(skills, "test");
    expect(result).toContain("---");
  });
});

describe("formatSkillsJson", () => {
  it("formats single skill correctly", () => {
    const result = formatSkillsJson([mockSkill], "test query");
    const parsed = JSON.parse(result);
    expect(parsed.query).toBe("test query");
    expect(parsed.count).toBe(1);
    expect(parsed.skills).toHaveLength(1);
    expect(parsed.skills[0].name).toBe("test-skill");
    expect(parsed.skills[0].description).toBe("A test skill for testing");
    expect(parsed.skills[0].stars).toBe(42);
  });

  it("includes pagination info when total provided", () => {
    const result = formatSkillsJson([mockSkill], "query", 1, 20, 100);
    const parsed = JSON.parse(result);
    expect(parsed.total).toBe(100);
    expect(parsed.has_more).toBe(true);
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
  });

  it("calculates has_more correctly when on last page", () => {
    const result = formatSkillsJson([mockSkill], "query", 5, 20, 100);
    const parsed = JSON.parse(result);
    expect(parsed.has_more).toBe(false); // 5 * 20 = 100 >= 100
  });

  it("calculates has_more correctly when there are more pages", () => {
    const result = formatSkillsJson([mockSkill], "query", 2, 20, 100);
    const parsed = JSON.parse(result);
    expect(parsed.has_more).toBe(true); // 2 * 20 = 40 < 100
  });

  it("does not include total when not provided", () => {
    const result = formatSkillsJson([mockSkill], "query");
    const parsed = JSON.parse(result);
    expect(parsed.total).toBeUndefined();
    expect(parsed.has_more).toBeUndefined();
  });

  it("uses default pagination values", () => {
    const result = formatSkillsJson([mockSkill], "query");
    const parsed = JSON.parse(result);
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
  });

  it("uses provided page and limit", () => {
    const result = formatSkillsJson([mockSkill], "query", 3, 50);
    const parsed = JSON.parse(result);
    expect(parsed.page).toBe(3);
    expect(parsed.limit).toBe(50);
  });

  it("handles empty skills array", () => {
    const result = formatSkillsJson([], "query");
    const parsed = JSON.parse(result);
    expect(parsed.count).toBe(0);
    expect(parsed.skills).toHaveLength(0);
  });

  it("truncates when exceeding CHARACTER_LIMIT", () => {
    // Create many skills with large descriptions to exceed limit
    const manySkills: Skill[] = Array.from({ length: 500 }, (_, i) => ({
      name: `skill-${i}`,
      description: "A".repeat(100), // Large descriptions
      stars: i,
      author: "user",
      skillUrl: `https://example.com/skill-${i}`,
      githubUrl: `https://github.com/user/skill-${i}`,
    }));

    const result = formatSkillsJson(manySkills, "query");
    const parsed = JSON.parse(result);
    expect(parsed.truncated).toBe(true);
    expect(parsed.skills.length).toBeLessThan(manySkills.length);
    expect(parsed.truncation_message).toContain("truncated");
    expect(parsed.truncation_message).toContain("500");
  });

  it("preserves all fields in non-truncated response", () => {
    const skillWithAllFields: Skill = {
      id: "123",
      name: "full-skill",
      description: "Description",
      stars: 100,
      author: "author",
      skillUrl: "https://skillsmp.com/skill",
      githubUrl: "https://github.com/author/skill",
      updatedAt: 1234567890,
      customField: "custom value",
    };
    const result = formatSkillsJson([skillWithAllFields], "query");
    const parsed = JSON.parse(result);
    expect(parsed.skills[0].id).toBe("123");
    expect(parsed.skills[0].customField).toBe("custom value");
  });

  it("produces valid JSON", () => {
    const result = formatSkillsJson([mockSkill], "query");
    expect(() => JSON.parse(result)).not.toThrow();
  });

  it("formats JSON with indentation", () => {
    const result = formatSkillsJson([mockSkill], "query");
    expect(result).toContain("\n");
    expect(result).toContain("  ");
  });
});

describe("CHARACTER_LIMIT constant", () => {
  it("has expected value", () => {
    expect(CHARACTER_LIMIT).toBe(25000);
  });
});
