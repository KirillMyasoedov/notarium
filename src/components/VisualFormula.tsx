import { useEffect, useRef } from "react";
import { MathfieldElement } from "mathlive";

MathfieldElement.fontsDirectory = "/mathlive-fonts";
MathfieldElement.soundsDirectory = "/mathlive-sounds";

export default function VisualFormula({
  latex,
  onChange,
}: {
  latex: string;
  onChange: (value: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    const field = new MathfieldElement();
    field.value = latex;
    field.mathVirtualKeyboardPolicy = "manual";
    const listener = () => latest.current(field.value);
    field.addEventListener("input", listener);
    host.current?.replaceChildren(field);
    field.focus();
    return () => {
      field.removeEventListener("input", listener);
      field.remove();
    };
  }, []);
  useEffect(() => {
    const field = host.current?.firstElementChild;
    if (field instanceof MathfieldElement && field.value !== latex)
      field.setValue(latex, { silenceNotifications: true });
  }, [latex]);
  return <div ref={host} className="mathlive-host" />;
}
