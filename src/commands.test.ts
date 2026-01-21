import { describe, it, expect } from "vitest";
import { buildInstallCommand } from "./utils.js";

describe("buildInstallCommand", () => {
  it("builds basic command with single skill and agent", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["my-skill"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toBe('npx add-skill "owner/repo" -s "my-skill" -a claude-code -y');
  });

  it("includes multiple skills", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1", "skill2", "skill3"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain('-s "skill1" "skill2" "skill3"');
  });

  it("includes multiple agents", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: ["claude-code", "cursor", "codex"],
      global: false,
    });
    expect(cmd).toContain("-a claude-code cursor codex");
  });

  it("adds -g flag when global is true", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: ["claude-code"],
      global: true,
    });
    expect(cmd).toContain("-g");
    expect(cmd).toMatch(/-y -g$/);
  });

  it("omits -g flag when global is false", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).not.toContain("-g");
    expect(cmd).toMatch(/-y$/);
  });

  it("always includes -y flag", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain("-y");
  });

  it("quotes source to handle special characters", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo-with-dash",
      skills: ["skill1"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain('"owner/repo-with-dash"');
  });

  it("quotes skill names to handle spaces", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill with space"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain('"skill with space"');
  });

  it("handles GitHub URL as source", () => {
    const cmd = buildInstallCommand({
      source: "https://github.com/owner/repo",
      skills: ["skill1"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain('"https://github.com/owner/repo"');
  });

  it("handles empty skills array", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: [],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain("-s ");
    // Note: empty array produces "-s " without any skill names
  });

  it("handles empty agents array", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: [],
      global: false,
    });
    expect(cmd).toContain("-a ");
    // Note: empty array produces "-a " without any agent names
  });

  it("preserves order of skills", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["z-skill", "a-skill", "m-skill"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toMatch(/"z-skill".*"a-skill".*"m-skill"/);
  });

  it("preserves order of agents", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1"],
      agents: ["cursor", "claude-code", "codex"],
      global: false,
    });
    expect(cmd).toMatch(/cursor.*claude-code.*codex/);
  });

  it("handles special characters in skill names", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill-name_v2.0"],
      agents: ["claude-code"],
      global: false,
    });
    expect(cmd).toContain('"skill-name_v2.0"');
  });

  it("produces consistent command format", () => {
    const cmd = buildInstallCommand({
      source: "owner/repo",
      skills: ["skill1", "skill2"],
      agents: ["agent1", "agent2"],
      global: true,
    });

    // Verify command structure
    expect(cmd).toMatch(/^npx add-skill/);
    expect(cmd).toMatch(/"owner\/repo"/);
    expect(cmd).toMatch(/-s "skill1" "skill2"/);
    expect(cmd).toMatch(/-a agent1 agent2/);
    expect(cmd).toMatch(/-y/);
    expect(cmd).toMatch(/-g$/);
  });
});
