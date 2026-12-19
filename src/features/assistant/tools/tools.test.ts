import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// The tools call these at run time only; the tests check definitions and gating.
vi.mock("../../tasks/actions", () => ({ createTask: vi.fn(), updateTask: vi.fn() }));
vi.mock("../../crm/actions", () => ({ createActivity: vi.fn() }));
vi.mock("../../crm/queries", () => ({ listDealStages: vi.fn() }));
vi.mock("../../projects/queries", () => ({ getProject: vi.fn() }));
vi.mock("../../dashboard/queries", () => ({ getDashboardData: vi.fn() }));

const { apiTools, availableTools, runTool } = await import("./index");
const { likePattern } = await import("./define");

describe("assistant tools", () => {
  it("converts every tool to a valid, uniquely named API tool", () => {
    const tools = apiTools(availableTools("enterprise", true));
    const names = tools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z_]{1,64}$/);
      expect(t.description!.length).toBeGreaterThan(20);
      expect(t.input_schema.type).toBe("object");
      expect(JSON.stringify(t.input_schema)).not.toContain("$schema");
    }
  });

  it("hides write tools from read-only members", () => {
    const names = availableTools("business", false).map((t) => t.name);
    expect(names).toContain("search_tasks");
    expect(names).not.toContain("create_task");
    expect(names).not.toContain("update_task");
    expect(names).not.toContain("log_activity");
  });

  it("hides CRM tools from plans without the CRM feature", () => {
    const names = availableTools("free", true).map((t) => t.name);
    expect(names).toContain("search_projects");
    expect(names).not.toContain("search_deals");
  });

  it("rejects invalid input without running the tool", async () => {
    const tools = availableTools("business", true);
    const result = await runTool(tools, {} as never, "get_project", { id: "not-a-uuid" });
    expect(result.ok).toBe(false);
    const unknown = await runTool(tools, {} as never, "drop_tables", {});
    expect(unknown).toMatchObject({ ok: false });
  });
});

describe("likePattern", () => {
  it("strips characters that could change a PostgREST filter", () => {
    expect(likePattern("acme, inc.)*")).toBe("*acme inc.*");
    expect(likePattern("  ")).toBeNull();
    expect(likePattern(undefined)).toBeNull();
    expect(likePattern("O'Brien")).toBe("*O'Brien*");
  });
});
