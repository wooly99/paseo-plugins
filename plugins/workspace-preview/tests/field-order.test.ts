import { test } from "node:test";
import assert from "node:assert/strict";
import type { View } from "react-native";
import { placeFirst } from "../client/field-order";

function fields(compact: boolean) {
  const controls: {
    offsetTop: number;
    offsetLeft: number;
    offsetWidth: number;
    offsetHeight: number;
    previousElementSibling?: unknown;
    setNativeProps(props: { style: { transform: Record<string, number>[] } }): void;
    shift: number;
  }[] = [];
  for (const [index, width] of [142, 128, 120, 125].entries()) {
    const prev = controls.at(-1);
    controls.push({
      offsetLeft: compact || !prev ? 16 : prev.offsetLeft + prev.offsetWidth + 8,
      offsetTop: compact ? index * 64 : 0,
      offsetWidth: compact ? 378 : width,
      offsetHeight: compact ? 56 : 30,
      previousElementSibling: prev,
      shift: 0,
      setNativeProps(props) {
        const edit = props.style.transform[0];
        this.shift = edit?.[compact ? "translateY" : "translateX"] ?? 0;
      },
    });
  }
  return controls;
}
for (const compact of [true, false]) {
  test(
    "native button leads the " +
      (compact ? "phone stack" : "wide row") +
      " and cleanup restores the form",
    () => {
      const controls = fields(compact);
      const [project, host, dir, button] = controls;
      const start = (field: typeof button) =>
        (compact ? field.offsetTop : field.offsetLeft) + field.shift;
      const length = (field: typeof button) => (compact ? field.offsetHeight : field.offsetWidth);
      const oldEnd = start(button) + length(button);
      const oldStart = start(project);
      const restore = placeFirst(button as unknown as View, compact);
      assert.ok(restore);
      assert.equal(start(button), oldStart);
      assert.equal(start(project), start(button) + length(button) + 8);
      assert.equal(start(host), start(project) + length(project) + 8);
      assert.equal(start(dir), start(host) + length(host) + 8);
      assert.equal(start(dir) + length(dir), oldEnd);
      restore();
      assert.deepEqual(
        controls.map((c) => c.shift),
        [0, 0, 0, 0],
      );
    },
  );
}

test("unknown native layouts are left intact", () => {
  assert.equal(placeFirst({} as View, true), undefined);
  const broken = fields(true);
  broken[1].offsetTop = 0;
  assert.equal(placeFirst(broken[3] as unknown as View, true), undefined);
  assert.deepEqual(
    broken.map((c) => c.shift),
    [0, 0, 0, 0],
  );
});
