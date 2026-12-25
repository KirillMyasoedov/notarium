import type { JSONContent } from "@tiptap/core";

const prefix = "notarium:";
export const noteHref = (id: string) => prefix + id;
export const linkedId = (href: unknown) =>
  typeof href === "string" && href.startsWith(prefix)
    ? href.slice(prefix.length)
    : null;

// Editor updates replace the JSON root. Discard its index with that snapshot.
const targets = new WeakMap<JSONContent, Set<string>>();
export function linksTo(content: JSONContent | string, id: string) {
  if (typeof content === "string")
    return Array.from(content.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)).some(
      (m) => linkedId(m[1]) === id,
    );
  let links = targets.get(content);
  if (!links) {
    links = new Set();
    function visit(node: JSONContent) {
      for (const mark of node.marks ?? []) {
        const target = mark.type === "link" && linkedId(mark.attrs?.href);
        if (target) links!.add(target);
      }
      node.content?.forEach(visit);
    }
    visit(content);
    targets.set(content, links);
  }
  return links.has(id);
}
