import type { View } from "react-native";

type Field = {
  readonly previousElementSibling?: Field | null;
  readonly offsetTop: number;
  readonly offsetLeft: number;
  readonly offsetHeight: number;
  readonly offsetWidth: number;
  setNativeProps: View["setNativeProps"];
};

// Native Flexbox has no CSS order. Move the actual press targets within the
// existing row, keeping all subsequent fields and the form's dimensions intact.
// Use layout offsets, which exclude transforms even on a second layout pass.
export function placeFirst(view: View | null, compact: boolean) {
  const button = view as unknown as Field | null;
  if (!button?.previousElementSibling || !button.setNativeProps) return;
  const start = (node: Field) => (compact ? node.offsetTop : node.offsetLeft);
  const size = (node: Field) => (compact ? node.offsetHeight : node.offsetWidth);
  const before: Field[] = [];
  let next = button;
  for (
    let node: Field | null | undefined = button.previousElementSibling;
    node;
    node = node.previousElementSibling
  ) {
    if (!node.offsetWidth || !node.offsetHeight) continue;
    if (!node.setNativeProps || start(node) + size(node) > start(next)) return;
    before.push(node);
    next = node;
  }
  if (before.length < 2 || !size(button)) return;
  const gap = start(button) - start(before[0]) - size(before[0]);
  const distance = start(button) - start(next);
  if (!Number.isFinite(distance + gap) || gap < 0 || gap > size(button)) return;

  function shift(field: Field, by: number) {
    const delta = compact ? { translateY: by } : { translateX: by };
    field.setNativeProps({ style: { transform: by ? [delta] : [] } });
  }
  const moved: Field[] = [];
  const restore = () => {
    for (const node of moved) {
      try {
        shift(node, 0);
      } catch {
        /* The native field may already be unmounted. */
      }
    }
  };
  try {
    for (const node of before) {
      shift(node, size(button) + gap);
      moved.push(node);
    }
    shift(button, -distance);
    moved.push(button);
    return restore;
  } catch {
    restore();
  }
}
