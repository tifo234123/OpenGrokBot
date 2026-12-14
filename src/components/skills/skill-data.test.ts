import { describe, expect, it } from "vitest";
import { writtenSkillMd } from "../../../shared/written-skill";
import { editableSkill, sameDraft, skillDisplayName, skillInstructions, skillKind, skillSlug } from "./skill-data";

const WRITTEN = "written:bot settings";

describe("skill-data", () => {
  it("shows a written skill's instructions without its frontmatter or the lines the app adds", () => {
    const text = writtenSkillMd({ name: "research-and-report", description: "Research and Report", instructions: "# Research\n\nUse sources from the past week." });
    expect(skillInstructions(text)).toBe("# Research\n\nUse sources from the past week.");
  });

  it("shows any other SKILL.md body as it stands, frontmatter removed", () => {
    expect(skillInstructions("---\r\nname: pdf\r\ndescription: Reads PDFs\r\n---\r\n\r\nOpen the file.\n\n")).toBe("Open the file.");
    expect(skillInstructions("No frontmatter here.")).toBe("No frontmatter here.");
  });

  it("names a written skill by what the person typed when it still matches its command", () => {
    expect(skillDisplayName({ name: "research-and-report", description: "Research and Report", source: WRITTEN })).toBe("Research and Report");
    expect(skillDisplayName({ name: "research-and-report", description: "Writes a brief", source: WRITTEN })).toBe("research-and-report");
    expect(skillDisplayName({ name: "pdf", description: "Pdf", source: "library" })).toBe("pdf");
  });

  it("slugs a typed name the way the command is named", () => {
    expect(skillSlug("  Café Report! ")).toBe("cafe-report");
    expect(skillSlug("---")).toBe("");
  });

  it("calls a skill private, on all bots, from the library or other", () => {
    expect(skillKind({ source: WRITTEN })).toBe("private");
    expect(skillKind({ source: WRITTEN, origin: "private" })).toBe("private");
    expect(skillKind({ source: "x", origin: "library" })).toBe("library");
    expect(skillKind({ source: "x", origin: "library", allBots: true })).toBe("allBots");
    expect(skillKind({ source: "x", origin: "github" })).toBe("other");
  });

  it("lets the dialog rewrite only a private skill the person wrote", () => {
    expect(editableSkill({ source: WRITTEN })).toBe(true);
    expect(editableSkill({ source: WRITTEN, origin: "library" })).toBe(false);
    expect(editableSkill({ source: "https://skills.sh/acme/pdf" })).toBe(false);
  });

  it("treats drafts that differ only in surrounding space as unchanged", () => {
    const draft = { name: "a", description: "b", instructions: "c" };
    expect(sameDraft(draft, { name: " a ", description: "b\n", instructions: "  c" })).toBe(true);
    expect(sameDraft(draft, { ...draft, instructions: "c!" })).toBe(false);
  });
});
