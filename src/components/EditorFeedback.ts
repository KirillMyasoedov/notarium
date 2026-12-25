import { createContext, useContext } from "react";
import { exportTextFile } from "../core/storage";

export const EditorErrorContext = createContext<(message: string) => void>(
  console.error,
);

export function useEditorExport() {
  const report = useContext(EditorErrorContext);
  return async (name: string, content: string) => {
    try {
      await exportTextFile(name, content);
    } catch (error) {
      report("Ошибка экспорта: " + String(error));
    }
  };
}
