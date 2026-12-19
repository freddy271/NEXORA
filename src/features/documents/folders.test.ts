import { describe, expect, it } from "vitest";

import { folderOptions, folderPath } from "./folders";
import type { DocumentFolder } from "./types";

const f = (id: string, name: string, parent_id: string | null): DocumentFolder => ({
  id,
  name,
  parent_id,
  workspace_id: "w",
  created_at: "",
  updated_at: "",
});

describe("folders", () => {
  const folders = [f("a", "Clients", null), f("b", "Acme", "a"), f("c", "Receipts", null)];

  it("builds the breadcrumb path", () => {
    expect(folderPath(folders, "b").map((x) => x.name)).toEqual(["Clients", "Acme"]);
    expect(folderPath(folders, null)).toEqual([]);
  });

  it("survives a cycle", () => {
    const loop = [f("x", "X", "y"), f("y", "Y", "x")];
    expect(folderPath(loop, "x").length).toBe(2);
  });

  it("labels nested folders", () => {
    expect(folderOptions(folders).map((o) => o.label)).toEqual(["Clients", "Clients / Acme", "Receipts"]);
  });
});
