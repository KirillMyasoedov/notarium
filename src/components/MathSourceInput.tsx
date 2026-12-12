import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { mathCompletion } from "../core/mathCompletion";
export const MathCompletionContext = createContext(true);

export default function MathSourceInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const enabled = useContext(MathCompletionContext);
  const input = useRef<HTMLInputElement>(null),
    pendingCaret = useRef<number | null>(null);
  const [caret, setCaret] = useState(value.length),
    [focused, setFocused] = useState(false),
    [collapsed, setCollapsed] = useState(true),
    [composing, setComposing] = useState(false),
    [dismissed, setDismissed] = useState(false),
    [scroll, setScroll] = useState(0);
  const completion =
    enabled && focused && collapsed && !composing && !dismissed
      ? mathCompletion(value, caret)
      : null;
  useLayoutEffect(() => {
    if (pendingCaret.current !== null) {
      input.current?.setSelectionRange(
        pendingCaret.current,
        pendingCaret.current,
      );
      setCaret(pendingCaret.current);
      pendingCaret.current = null;
    }
  }, [value]);
  return (
    <div className="math-source-input">
      <input
        ref={input}
        aria-label="Исходник формулы"
        placeholder="Например: y = {a+b}/x"
        value={value}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onScroll={(e) => setScroll(e.currentTarget.scrollLeft)}
        onSelect={(e) => {
          setCaret(e.currentTarget.selectionStart ?? 0);
          setCollapsed(
            e.currentTarget.selectionStart === e.currentTarget.selectionEnd,
          );
        }}
        onChange={(e) => {
          setDismissed(false);
          setCaret(e.currentTarget.selectionStart ?? 0);
          setCollapsed(true);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (
            e.nativeEvent.isComposing ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            e.shiftKey ||
            !completion
          )
            return;
          if (e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation();
            pendingCaret.current = caret + completion.suffix.length;
            onChange(
              value.slice(0, caret) + completion.suffix + value.slice(caret),
            );
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setDismissed(true);
          }
        }}
      />
      {completion && (
        <div className="math-source-ghost" aria-hidden="true">
          <span style={{ transform: `translateX(${-scroll}px)` }}>
            <span className="completion-prefix">{value.slice(0, caret)}</span>
            <span className="completion-suffix">{completion.suffix}</span>
          </span>
        </div>
      )}
    </div>
  );
}
