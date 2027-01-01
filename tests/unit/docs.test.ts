import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogPage } from "../../scripts/catalogPage.ts";
import { BUILT_IN_OBJECTS } from "../../src/core/catalog.ts";
import { parseProject } from "../../src/core/model.ts";

const root = join(import.meta.dirname, "..", "..");
const docs = join(root, "docs");
const read = (file: string): string => readFileSync(file, "utf8");
const pages = readdirSync(docs, { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".md"))
  .map((name) => join(docs, name));
const files = [join(root, "README.md"), join(docs, "llms.txt"), ...pages];

/** The name that GitHub gives to a heading in a link. */
const anchors = (text: string): string[] =>
  [...text.matchAll(/^#{1,6} (.+)$/gm)].map(([, title = ""]) =>
    title
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N} _-]/gu, "")
      .replaceAll(" ", "-"),
  );

function links(file: string): string[] {
  const text = read(file).replaceAll(/```[\s\S]*?```/g, "");
  const found = [...text.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"|^\[\d+\]: (\S+)/gm)];
  return found.map((m) => m[1] ?? m[2] ?? m[3] ?? "").filter((link) => !/^(https?:|mailto:)/.test(link));
}

describe("documentation", () => {
  it.each(files.map((file) => [relative(root, file), file]))("%s has only links that work", (_, file) => {
    for (const link of links(file)) {
      const [path = "", anchor] = link.split("#");
      const target = path ? join(dirname(file), path) : file;
      expect(existsSync(target), link).toBe(true);
      if (anchor) expect(anchors(read(target)), link).toContain(anchor);
    }
  });

  it("has a title in each page", () => {
    for (const page of pages) expect(read(page), page).toMatch(/^---\ntitle: ".+"\n---\n\n# /);
  });

  it("lists each page in the README, in the index and in llms.txt", () => {
    const index = join(docs, "README.md");
    for (const list of [join(root, "README.md"), index, join(docs, "llms.txt")]) {
      const listed = links(list).map((link) => join(dirname(list), link.split("#")[0] ?? ""));
      for (const page of pages) if (page !== index) expect(listed, list).toContain(page);
    }
  });

  it("has examples that the editor can read", () => {
    const example = (page: string): unknown =>
      JSON.parse(read(join(docs, page)).match(/```json\n([\s\S]*?)```/)?.[1] ?? "");
    const project = parseProject(example("reference/project-format.md"));
    const objectDefinitions = [example("customize/object-types.md")];
    expect(parseProject({ ...project, objectDefinitions }).objectDefinitions).toHaveLength(1);
    expect(BUILT_IN_OBJECTS.map((d) => d.id)).toContain(project.shots[0]?.objects[0]?.definitionId);
  });

  it("has the catalog of the code", () => {
    expect(read(join(docs, "reference", "catalog.md")), "Run: npm run docs:catalog").toBe(catalogPage());
  });
});
