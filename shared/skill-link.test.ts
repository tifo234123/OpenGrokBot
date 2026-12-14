import { describe, expect, it } from "vitest";
import { skillLink, skillLinkName } from "./skill-link.ts";

describe("skill links", () => {
  it("round-trips a skill name through its link", () => {
    expect(skillLink("research-and-report")).toBe("openmausbot://skill/research-and-report");
    expect(skillLinkName("openmausbot://skill/research-and-report")).toBe("research-and-report");
    expect(skillLinkName(" openmausbot://skill/pdf/ ")).toBe("pdf");
  });

  it("names nothing for another address or a name a skill cannot have", () => {
    expect(skillLinkName("https://example.com/skill/pdf")).toBeNull();
    expect(skillLinkName("openmausbot://settings/apps")).toBeNull();
    expect(skillLinkName("openmausbot://skill/")).toBeNull();
    expect(skillLinkName("openmausbot://skill/Bad Name")).toBeNull();
    expect(skillLinkName("openmausbot://skill/-lead")).toBeNull();
    expect(skillLinkName(`openmausbot://skill/${"a".repeat(65)}`)).toBeNull();
  });
});
