import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { annotationPalette } from "../client/annotation-visuals";

test("Markdown comments stay readable when the file pane inherits black text", () => {
  const dom = new JSDOM('<body style="color: black"><div data-testid="workspace-file-pane" style="background-color: #181b1a"></div></body>');
  const { document } = dom.window;
  const pane = document.querySelector("div")!;
  const editor = document.createElement("div");
  try {
    annotationPalette(editor, pane);
    assert.equal(editor.style.getPropertyValue("--quote-bg"), "rgb(24, 27, 26)");
    assert.equal(editor.style.getPropertyValue("--quote-fg"), "white");

    pane.style.color = "#fafafa";
    annotationPalette(editor, pane);
    assert.equal(editor.style.getPropertyValue("--quote-fg"), "rgb(250, 250, 250)");

    pane.style.backgroundColor = "white";
    pane.style.color = "";
    annotationPalette(editor, pane);
    assert.equal(editor.style.getPropertyValue("--quote-fg"), "rgb(0, 0, 0)");
  } finally { dom.window.close(); }
});
