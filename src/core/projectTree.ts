import type { Workspace, TreeNode } from "./model";

export class ProjectIndex {
  readonly nodes: TreeNode[];
  private readonly byId = new Map<string, TreeNode>();
  private readonly children = new Map<string | null, TreeNode[]>();

  constructor(w: Pick<Workspace, "folders" | "notes">) {
    this.nodes = [
      ...w.folders.map((f) => ({ ...f, kind: "folder" as const })),
      ...w.notes.map((n) => ({ ...n, kind: "note" as const })),
    ];
    for (const node of this.nodes) {
      this.byId.set(node.id, node);
      const siblings = this.children.get(node.parentId);
      if (siblings) siblings.push(node);
      else this.children.set(node.parentId, [node]);
    }
  }
  get(id: string) {
    return this.byId.get(id);
  }
  childrenOf(id: string | null): readonly TreeNode[] {
    return this.children.get(id) ?? [];
  }
  subtree(id: string) {
    const ids = new Set([id]);
    for (const parent of ids)
      for (const child of this.childrenOf(parent)) ids.add(child.id);
    return ids;
  }
  breadcrumb(id: string) {
    const names: string[] = [];
    for (
      let node = this.get(id);
      node;
      node = node.parentId ? this.get(node.parentId) : undefined
    )
      names.push(node.title);
    return names.reverse().join(" / ");
  }
  matchingBranches(matches: (node: TreeNode) => boolean) {
    const visible = new Set<string>();
    for (const node of this.nodes) {
      if (!matches(node)) continue;
      let id: string | null = node.id;
      while (id && !visible.has(id)) {
        visible.add(id);
        id = this.get(id)?.parentId ?? null;
      }
    }
    return visible;
  }
}
