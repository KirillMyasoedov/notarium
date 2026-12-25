import { emptyWorkspace, type Workspace } from "./model";
import type { ProjectSession } from "./storage";

interface ProjectFiles {
  openProject(): Promise<ProjectSession | null>;
  createProject(
    name: string,
    workspace: Workspace,
  ): Promise<ProjectSession | null>;
  moveProject(): Promise<{ path: string; warning?: string } | null>;
  openWorkspaceFile(): Promise<Workspace | null>;
  exportWorkspace(workspace: Workspace): Promise<void>;
}
interface ProjectState {
  saveNow(): Promise<void>;
  setSession(w: Workspace, path: string | null): void;
  relocate(path: string): void;
  commit(change: (w: Workspace) => Workspace): void;
}

export class ProjectCommands {
  constructor(
    private state: ProjectState,
    private files: ProjectFiles,
  ) {}
  private async switchProject(load: () => Promise<ProjectSession | null>) {
    await this.state.saveNow();
    const result = await load();
    if (!result?.workspace) return false;
    this.state.setSession(result.workspace, result.path);
    return true;
  }
  open() {
    return this.switchProject(() => this.files.openProject());
  }
  create(name: string, legacy?: Workspace) {
    const title = name.trim();
    return this.switchProject(() =>
      this.files.createProject(title, legacy ?? emptyWorkspace(title)),
    );
  }
  async move() {
    await this.state.saveNow();
    const result = await this.files.moveProject();
    if (result) this.state.relocate(result.path);
    return result;
  }
  async importNotes() {
    const imported = await this.files.openWorkspaceFile();
    if (!imported) return false;
    this.state.commit((current) => ({ ...imported, name: current.name }));
    return true;
  }
  exportNotes(workspace: Workspace) {
    return this.files.exportWorkspace(workspace);
  }
}
