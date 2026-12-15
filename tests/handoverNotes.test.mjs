import test from "node:test";
import assert from "node:assert/strict";
import { notesForAgent } from "../src/services/handoverNotes.js";

test("Chỉ hiển thị ghi chú cho người viết hoặc người nhận", () => {
  const notes = { a: { author: "minh", targetAgent: "lan", note: "Hẹn gọi lại" } };
  assert.deepEqual(notesForAgent(notes, "minh"), notes);
  assert.deepEqual(notesForAgent(notes, "lan"), notes);
  assert.deepEqual(notesForAgent(notes, "hoa"), {});
  assert.deepEqual(notesForAgent(notes, ""), {});
});
