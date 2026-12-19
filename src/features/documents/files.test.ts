import { describe, expect, it } from "vitest";

import { fileKind, formatBytes, previewKind, storageFileName } from "./files";

describe("files", () => {
  it("detects kinds by mime type, then extension", () => {
    expect(fileKind("a.bin", "image/png")).toBe("image");
    expect(fileKind("Report.PDF")).toBe("pdf");
    expect(fileKind("data.xlsx", "application/octet-stream")).toBe("spreadsheet");
    expect(fileKind("noext")).toBe("other");
  });

  it("only previews what browsers can show", () => {
    expect(previewKind("photo.heic", "image/heic")).toBeNull();
    expect(previewKind("notes.md")).toBe("text");
    expect(previewKind("deck.pptx")).toBeNull();
  });

  it("makes safe storage names", () => {
    expect(storageFileName("Q3 Report (final).pdf")).toBe("Q3-Report-final.pdf");
    expect(storageFileName("../../etc/passwd")).toBe("file.etcpasswd");
    expect(storageFileName("日本.txt")).toBe("file.txt");
    expect(storageFileName("a/b\\c.EXE")).toBe("abc.exe");
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024 * 250)).toBe("250 MB");
    expect(formatBytes(1024 ** 3)).toBe("1 GB");
  });
});
