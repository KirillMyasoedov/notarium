import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import { useEffect, useState } from "react";
import { FolderOpen, ArrowLeft } from "lucide-react";
import {
  keyChord,
  actionLabels,
  defaultShortcuts,
  type Action,
} from "../core/preferences";

export default function SettingsPage({
  preferences,
  setPreferences,
  path,
  error,
  setError,
  onClose,
  onReveal,
}: {
  preferences: Session["preferences"];
  setPreferences: Session["setPreferences"];
  path: string | null;
  error: string;
  setError: (message: string) => void;
  onClose: () => void;
  onReveal: () => void;
}) {
  const [capture, setCapture] = useState<Action | null>(null);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (capture) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") {
          setCapture(null);
          return;
        }
        const chord = keyChord(e);
        if (!chord || (!e.ctrlKey && !e.altKey && !e.metaKey)) return;
        const conflict = Object.entries(preferences.shortcuts).find(
          ([a, s]) => a !== capture && s === chord,
        );
        if (conflict) {
          setError(
            "Сочетание уже назначено: " + actionLabels[conflict[0] as Action],
          );
          return;
        }
        setPreferences((p) => ({
          ...p,
          shortcuts: { ...p.shortcuts, [capture]: chord },
        }));
        setCapture(null);
        return;
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [capture, preferences, setError, setPreferences]);
  return (
    <div className="settings-page">
      <header>
        <button
          onClick={() => {
            onClose();
            setCapture(null);
            setError("");
          }}
        >
          <ArrowLeft size={17} />К документу
        </button>
        <h1>Настройки</h1>
      </header>
      <main>
        <h2>Ввод формул</h2>
        <label className="completion-setting">
          <input
            type="checkbox"
            checked={preferences.mathCompletion}
            onChange={(e) =>
              setPreferences((p) => ({
                ...p,
                mathCompletion: e.target.checked,
              }))
            }
          />
          Дополнение названий в формулах
        </label>
        <p>
          Подсказка появляется полупрозрачным текстом после ввода хотя бы
          половины названия (от двух букв). Tab принимает дополнение, Escape
          скрывает его.
        </p>
        <h2>Горячие клавиши</h2>
        <p>
          Нажмите на сочетание и введите новое. Используйте Ctrl (⌘ на macOS)
          или Alt. Escape отменяет назначение.
        </p>
        {(Object.keys(actionLabels) as Action[]).map((a) => (
          <div className="shortcut-setting" key={a}>
            <span>{actionLabels[a]}</span>
            <button
              className={capture === a ? "recording" : ""}
              onClick={() => setCapture(a)}
            >
              {capture === a ? "Нажмите сочетание…" : preferences.shortcuts[a]}
            </button>
          </div>
        ))}
        <button
          className="secondary"
          onClick={() => {
            setPreferences((p) => ({
              ...p,
              shortcuts: { ...defaultShortcuts },
            }));
            setCapture(null);
          }}
        >
          Восстановить сочетания
        </button>
        <h2>Масштаб документа</h2>
        <label className="settings-zoom">
          <input
            type="range"
            min="25"
            max="250"
            step="1"
            aria-label="Масштаб в настройках"
            value={preferences.zoom}
            onChange={(e) =>
              setPreferences((p) => ({ ...p, zoom: +e.target.value }))
            }
          />
          {preferences.zoom}%
        </label>
        <p>Масштаб можно менять ползунком или Ctrl + колёсико мыши.</p>
        <h2>Папка проекта</h2>
        <p className="settings-project-path">
          {path ?? "Папка ещё не выбрана"}
        </p>
        {path && (
          <button className="secondary" onClick={onReveal}>
            <FolderOpen size={16} />
            Показать в файловом менеджере
          </button>
        )}
        <h2>Сохранение и перенос</h2>
        <p>
          Записи хранятся отдельными файлами .notarium.json. Структура папок
          повторяет библиотеку. Служебные данные и резервная копия находятся в
          .notarium. Чтобы перенести проект на другой компьютер, скопируйте всю
          корневую папку и откройте её в Notarium.
        </p>
        {error && <p className="error">{error}</p>}
      </main>
    </div>
  );
}
