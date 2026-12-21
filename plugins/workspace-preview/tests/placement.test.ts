import { test } from "node:test";
import assert from "node:assert/strict";
import type { View } from "react-native";
import { compactOffset } from "../client/placement";

test("center the phone button in the free space after the launch picker", () => {
  const space = { offsetTop: 256, offsetHeight: 56, childElementCount: 0 };
  const button = { offsetTop: 192, nextElementSibling: { nextElementSibling: space } };
  assert.equal(compactOffset(button as unknown as View), 70);
});

test("hide the phone button when a worktree or another control takes the space", () => {
  const launch = { nextElementSibling: undefined as unknown };
  const button = { offsetTop: 256, nextElementSibling: launch } as unknown as View;
  assert.equal(compactOffset(button), null);
  launch.nextElementSibling = { offsetTop: 320, offsetHeight: 56, childElementCount: 1 };
  assert.equal(compactOffset(button), null);
});
