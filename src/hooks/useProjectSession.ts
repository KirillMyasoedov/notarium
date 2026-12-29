import { WorkspaceEdit } from "../core/workspaceEdit";
import { useCallback, useEffect, useRef, useState } from "react";
import { History } from "../core/history";
import { emptyWorkspace, type Workspace, type Note } from "../core/model";
import {
  loadAppState,
  persistWorkspace,
  savePreferences,
} from "../core/storage";
import { normalizePreferences, type Preferences } from "../core/preferences";

export function useProjectSession(setError: (message: string) => void) {
  const [workspace, setWorkspace] = useState<Workspace>(() => emptyWorkspace()),
    [path, setPath] = useState<string | null>(null),
    [loaded, setLoaded] = useState(false),
    [preferences, setPreferences] = useState<Preferences>(() =>
      normalizePreferences(null),
    ),
    [status, setStatus] = useState(""),
    [saveError, setSaveError] = useState("");
  const current = useRef(workspace),
    root = useRef(path),
    prefs = useRef(preferences),
    history = useRef(new History<Workspace>()),
    generation = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Keep the canonical workspace and history current for close, export and
  // navigation. Only the React view (tree, backlinks, word count) can wait.
  const viewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const batchStart = useRef<number | undefined>(undefined);
  const publishView = useCallback(() => {
    clearTimeout(viewTimer.current);
    batchStart.current = undefined;
    setWorkspace(current.current);
  }, []);
  useEffect(() => () => clearTimeout(viewTimer.current), []);
  const relocate = (p: string | null) => {
    root.current = p;
    setPath(p);
  };
  const setSession = (w: Workspace, p: string | null) => {
    current.current = w;
    relocate(p);
    publishView();

    history.current = new History<Workspace>();
    setError("");
    setSaveError("");
  };
  const commit = useCallback(
    (
      fn: (w: Workspace) => Workspace,
      remember = true,
      group = false,
      typing = false,
    ) => {
      const old = current.current,
        next = fn(old);
      if (next === old) return;
      if (remember) history.current.record(old, group);
      else history.current.breakGroup();
      current.current = next;
      if (!typing) return publishView();
      clearTimeout(pending.current);
      generation.current++;
      if (batchStart.current === undefined) {
        batchStart.current = performance.now();
        setStatus("Сохранение…");
      }
      clearTimeout(viewTimer.current);
      const remaining = 1000 - (performance.now() - batchStart.current);
      viewTimer.current = setTimeout(
        publishView,
        Math.min(120, Math.max(0, remaining)),
      );
    },
    [publishView],
  );
  const editNote = useCallback(
    (fn: (n: Note) => Note, group = false, typing = false) =>
      commit(
        (w) => ({
          ...w,
          notes: w.notes.map((n) =>
            n.id === w.activeId
              ? { ...fn(n), updated: new Date().toISOString() }
              : n,
          ),
        }),
        true,
        group,
        typing,
      ),
    [commit],
  );
  const openNote = useCallback(
    (id: string) => commit((w) => new WorkspaceEdit(w).open(id), false),
    [commit],
  );
  const undo = useCallback(
    (redo = false) => {
      const next = history.current.step(current.current, redo);
      current.current = next;
      publishView();
    },
    [publishView],
  );

  const saveNow = useCallback(async () => {
    clearTimeout(pending.current);
    if (!root.current) return;
    const gen = ++generation.current;
    try {
      await persistWorkspace(current.current, root.current);
      if (gen === generation.current) {
        setStatus("Сохранено");
        setSaveError("");
      }
    } catch (e) {
      if (gen === generation.current) {
        setStatus("Не сохранено");
        setSaveError(String(e));
      }
      throw e;
    }
  }, []);
  useEffect(() => {
    let mounted = true;
    loadAppState()
      .then((s) => {
        if (!mounted) return;
        setSession(s.workspace ?? emptyWorkspace(), s.path);
        const p = s.preferences ?? normalizePreferences(null);
        prefs.current = p;
        setPreferences(p);
        if (s.error) setError(s.error);
        setLoaded(true);
      })
      .catch((e) => {
        if (mounted) {
          setError(String(e));
          setLoaded(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!loaded || !path) return;
    setStatus("Сохранение…");
    pending.current = setTimeout(() => void saveNow().catch(() => {}), 200);
    return () => {
      clearTimeout(pending.current);
      generation.current++;
    };
  }, [workspace, path, loaded, saveNow]);
  useEffect(() => {
    prefs.current = preferences;
    if (!loaded) return;
    const t = setTimeout(() => {
      savePreferences(preferences).catch((e) => setError(String(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [preferences, loaded]);
  useEffect(() => {
    let disposed = false,
      unlisten: (() => void) | undefined;
    let closing = false;
    import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        return win.onCloseRequested(async (e) => {
          e.preventDefault();
          if (closing) return;
          closing = true;
          try {
            await saveNow();
            await savePreferences(prefs.current);
            await win.destroy();
          } catch (e) {
            closing = false;
            setError(
              "Закрытие отменено: не удалось сохранить изменения. " + String(e),
            );
          }
        });
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [saveNow]);
  return {
    workspace,
    path,
    loaded,
    preferences,
    setPreferences,
    status,
    saveError,
    setSaveError,
    current,
    root,
    prefs,
    canUndo: history.current.canUndo,
    canRedo: history.current.canRedo,
    commit,
    undo,
    editNote,
    publishView,
    openNote,
    saveNow,
    setSession,
    relocate,
  };
}
export type ProjectSessionState = ReturnType<typeof useProjectSession>;
