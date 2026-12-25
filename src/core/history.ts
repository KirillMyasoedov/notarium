export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastGroupedAt: number | null = null;

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  breakGroup() {
    this.lastGroupedAt = null;
  }

  record(previous: T, group: boolean, now = Date.now()) {
    if (
      !group ||
      this.lastGroupedAt === null ||
      now - this.lastGroupedAt > 650
    ) {
      this.past.push(previous);
      if (this.past.length > 100) this.past.shift();
    }
    this.future.length = 0;
    this.lastGroupedAt = group ? now : null;
  }

  step(current: T, redo = false): T {
    const from = redo ? this.future : this.past;
    if (!from.length) return current;
    (redo ? this.past : this.future).push(current);
    this.breakGroup();
    return from.pop()!;
  }
}
