const encoder = new TextEncoder();
function truncate(value: string, suffix = "") {
  // The numeric suffix is ASCII. encodeInto stops before a partial UTF-8 character.
  const base = Array.from(value.slice(0, 200))
    .slice(0, 100 - suffix.length)
    .join("");
  const { read } = encoder.encodeInto(
    base,
    new Uint8Array(200 - suffix.length),
  );
  return base.slice(0, read) + suffix;
}
export function portableTitle(title: string) {
  let value = truncate(title)
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, "_")
    .trim()
    .replace(/\.+$/, "");
  if (!value) return "Без названия";
  if (
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(value) ||
    value.toLowerCase() === ".notarium"
  )
    value = "_" + value;
  return value;
}
export const titleKey = (title: string) => portableTitle(title).toLowerCase();
export function availableTitle(base: string, used: Set<string>) {
  const name = portableTitle(base);
  let candidate = name;
  for (let i = 2; used.has(titleKey(candidate)); i++)
    candidate = truncate(name, ` (${i})`);
  return candidate;
}
