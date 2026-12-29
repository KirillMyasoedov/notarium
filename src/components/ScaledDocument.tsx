import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// CSS zoom disagrees with WebKit's pointer/geometry APIs. Keep layout dimensions
// explicit and use the standard HTML transform coordinate system instead.
export default function ScaledDocument({
  scale,
  children,
}: {
  scale: number;
  children: ReactNode;
}) {
  const page = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(750);
  useLayoutEffect(() => {
    const element = page.current;
    if (!element) return;
    const update = () => setHeight(element.offsetHeight);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, []);
  return (
    <div
      className="document-scale"
      style={{ width: 780 * scale, height: height * scale }}
    >
      <article
        ref={page}
        className="document"
        data-document-scale={scale}
        style={{ width: `${100 / scale}%`, transform: `scale(${scale})` }}
      >
        {children}
      </article>
    </div>
  );
}
