import { expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { documentSnapshot } from "../src/core/documentSnapshot";

it("shares unchanged JSON blocks without changing earlier snapshots", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*", attrs: { placement: { default: null } } },
      text: {},
    },
  });
  const paragraph = (s: string) =>
    schema.node("paragraph", { placement: { x: 16, y: 24 } }, schema.text(s));
  const stable = paragraph("keep");
  const original = schema.node("doc", null, [stable, paragraph("before")]);
  const edited = schema.node("doc", null, [stable, paragraph("after")]);
  const a = documentSnapshot(original),
    b = documentSnapshot(edited);
  expect(a).toEqual(original.toJSON());
  expect(b).toEqual(edited.toJSON());
  expect(a.content![0]).toBe(b.content![0]);
  expect(a.content![1]).not.toBe(b.content![1]);
});
