import test from "node:test";
import assert from "node:assert/strict";
import { canMarkRead, reducer } from "../src/services/inboxReducer.js";
import { conversationVersion } from "../src/services/conversationVersion.js";
import { handle, resetMock, subscribe } from "../src/services/mockBackend.js";
import { patchConversation } from "../src/services/apiClient.js";

const id = "CONV#telegram#42";
const path = "/conversations/" + encodeURIComponent(id);
const old = {
  conversationId: id, messageId: "MSG#100#1", direction: "INBOUND",
  createdAt: "2026-01-01T01:00:00.000Z", content: "first",
};
const current = {
  conversationId: id, version: 4, lastMessage: old.content, lastMessageAt: old.createdAt,
  lastMessageDirection: "INBOUND", unreadCount: 0, status: "RESOLVED", assignedAgent: "minh",
};
const state = { conversations: [current], messages: { [id]: [old] } };
const ready = (s) => canMarkRead(s, s.conversations[0]);
const history = (s, forVersion, list) => reducer(s, { type: "messages", id, forVersion, list });
const inbound = (s, conversation, message) => reducer(s, {
  type: "event", evt: { event: "NEW_MESSAGE", conversation, message },
});

const malformed = [null, false, "0", "4", -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1];

test("HN-19: malformed metadata never becomes a legacy write or confirms unread", () => {
  const legacy = { ...current, version: 0, unreadCount: 1 };
  const initial = { ...state, conversations: [legacy] };
  for (const version of malformed) {
    const broken = { ...legacy, version, status: "OPEN", unreadCount: 0 };
    assert.equal(conversationVersion(broken), null);
    const next = inbound(initial, broken, { ...old, messageId: "MSG#200#2" });
    assert.deepEqual(next.conversations, [legacy]);
    assert.equal(next.messages[id].length, 2);
    assert.equal(ready(next), false);
    const first = { ...state, conversations: [{ ...legacy, version }] };
    assert.equal(ready(history(first, null, [old])), false);
    const restored = reducer(first, { type: "conversations", list: [{ ...current, version: undefined }] });
    assert.equal(conversationVersion(restored.conversations[0]), 0);
  }
});

test("HN-19: the highest safe version is readable but cannot advance", () => {
  const max = { ...current, version: Number.MAX_SAFE_INTEGER, unreadCount: 1 };
  const next = history({ ...state, conversations: [max] }, max.version, [old]);
  assert.equal(ready(next), false);
  assert.deepEqual(reducer(next, { type: "conversation", conversation: current }).conversations, [max]);
});

test("HN-19: a valid replay confirms a message first seen with an invalid WS version", () => {
  const msg = { ...old, messageId: "MSG#200#2", createdAt: "2026-01-01T02:00:00.000Z" };
  const conv = { ...current, version: 5, unreadCount: 1, lastMessageAt: msg.createdAt };
  const early = inbound(state, { ...conv, version: "5" }, msg);
  assert.deepEqual(early.conversations, [current]);
  const replay = inbound(early, conv, msg);
  assert.equal(replay.messages[id].length, 2);
  assert.equal(ready(replay), true);
});

test("HN-19: invalid PATCH preconditions fail before authentication or transport", async () => {
  for (const expectedVersion of [undefined, ...malformed, Number.MAX_SAFE_INTEGER]) {
    for (const patch of [{ status: "OPEN" }, { unreadCount: 0 }, { assignedAgent: "a", expectedAssignedAgent: "b" }]) {
      await assert.rejects(patchConversation(id, { ...patch, expectedVersion }), { status: 400 });
    }
  }
  for (const expectedAssignedAgent of [undefined, null, " ", 3, "x".repeat(129)]) {
    await assert.rejects(patchConversation(id, { expectedVersion: 0, assignedAgent: "a", expectedAssignedAgent }),
      { status: 400 });
  }
});

test("HN-19: stale REST, pagination, PATCH and WS cannot roll back the conversation", () => {
  assert.equal(conversationVersion({}), 0);
  for (const version of [undefined, 0, 3]) {
    const conversation = { ...current, version, status: "OPEN", lastMessageAt: "2027-01-01" };
    for (const type of ["conversations", "moreConversations", "replaceConversations", "conversation", "event"]) {
      const next = reducer(state, {
        type, list: [conversation], conversation, evt: { event: "CONVERSATION_UPDATED", conversation },
      });
      assert.deepEqual(next.conversations, [current]);
    }
  }
});

test("HN-19: stale WS still merges messages by id and retains SENT on replay", () => {
  const conversation = { ...current, version: 2, unreadCount: 5 };
  const event = (s, status) => reducer(s, {
    type: "event", evt: {
      event: "OUTBOUND_MESSAGE", conversation,
      message: { ...old, messageId: "MSG#200#2", direction: "OUTBOUND", status },
    },
  });
  const next = event(event(event(state, "FAILED"), "SENT"), "FAILED");
  assert.deepEqual(next.conversations, [current]);
  assert.equal(next.messages[id].length, 2);
  assert.equal(next.messages[id][1].status, "SENT");
});

test("HN-19: a new unread count with unchanged preview needs the corresponding inbound", () => {
  const conversation = { ...current, version: 5, unreadCount: 1 };
  const late = { ...old, messageId: "MSG#50#2", createdAt: "2026-01-01T00:00:00.000Z" };
  const updated = reducer(history(state, 4, [old]), { type: "conversation", conversation });
  assert.equal(ready(updated), false);
  assert.equal(ready(history(updated, 4, [old])), false);
  assert.equal(ready(history(updated, 5, [old])), false);
  assert.equal(ready(inbound(updated, conversation, old)), false);
  assert.equal(ready(inbound(updated, conversation, late)), true);
  assert.equal(ready(history(updated, 5, [late, old])), true);
});

test("HN-19: missing latest message, insufficient history and WS gaps block automatic reads", () => {
  const msg = { ...old, messageId: "MSG#300#3", createdAt: "2026-01-01T03:00:00.000Z" };
  const conversation = { ...current, version: 6, lastMessageAt: msg.createdAt, unreadCount: 1 };
  const next = reducer(state, { type: "conversation", conversation });
  assert.equal(ready(history(next, 6, [old])), false);
  assert.equal(ready(inbound(state, conversation, msg)), false);
  assert.equal(ready(history(next, 6, [msg])), true);
  const short = history({ conversations: [{ ...conversation, unreadCount: 3 }], messages: {} }, 6, [old, msg]);
  assert.equal(ready(short), false);
  assert.equal(ready(reducer(history(next, 6, [msg]), { type: "openConversation", id })), false);
});

test("HN-19: duplicate IDs and messages from other threads cannot cover missing unread messages", () => {
  const conversation = { ...current, version: 6, unreadCount: 2 };
  const late = { ...old, messageId: "MSG#50#2" };
  const other = { ...old, conversationId: "other", messageId: "MSG#51#3" };
  const next = reducer(state, { type: "conversations", list: [conversation] });
  const partial = history(next, 6, [old, late, late, other]);
  assert.equal(ready(partial), false);
  assert.equal(ready(inbound(partial, conversation, late)), false);
  assert.equal(ready(inbound(partial, conversation, { ...late, messageId: "MSG#52#4" })), true);
});

test("HN-19: manual unread can be read on reselect, even when WS precedes PATCH response", () => {
  const conversation = { ...current, version: 5, unreadCount: 1 };
  const event = { type: "event", evt: { event: "CONVERSATION_UPDATED", conversation } };
  const next = reducer(reducer(state, event), { type: "conversation", conversation, manualUnread: true });
  assert.equal(ready(next), false);
  assert.equal(ready(history(reducer(next, { type: "openConversation", id }), 5, [old])), true);
  const newer = reducer(next, { type: "conversation", conversation: { ...conversation, version: 6, unreadCount: 2 } });
  const stale = reducer(newer, { type: "conversation", conversation, manualUnread: true });
  assert.equal(ready(history(stale, 6, [old])), false);
});

const v5 = { ...current, version: 5, unreadCount: 1 };
const v6 = { ...current, version: 6, unreadCount: 2 };
const late5 = { ...old, messageId: "MSG#50#5", createdAt: "2026-01-01T00:05:00.000Z" };
const late6 = { ...old, messageId: "MSG#60#6", createdAt: "2026-01-01T00:06:00.000Z" };
const meta = (s, conversation) => reducer(s, { type: "conversation", conversation });

test("HN-19: distinct inbound IDs can share a WS snapshot, then one current GET confirms both", () => {
  for (const [first, second] of [[late5, late6], [late6, late5]]) {
    const partial = inbound(state, v6, first);
    const both = inbound(inbound(partial, v6, first), v6, second);
    assert.equal(both.messages[id].length, 3);
    assert.equal(ready(both), false);
    assert.equal(ready(history(both, 5, [first, second, old])), false);
    assert.equal(ready(history(both, 6, [old])), false);
    assert.equal(ready(history(both, 6, [first, second, old])), true);
    assert.equal(ready(history(partial, 6, [first, first, old])), false);
  }
});

const firstPage = (s, forVersion, nextToken) => reducer(s, {
  type: "messages", id, forVersion, nextToken,
  list: Array.from({ length: 50 }, (_, i) => ({ ...old, messageId: "MSG#100#" + i })),
});
const older = (s, page, list, nextToken = null) => reducer(s, {
  type: "olderMessages", id, cursor: page.cursor, list, nextToken,
});

test("HN-19: first open cannot clear a late inbound hidden beyond the first 50 messages", () => {
  const start = reducer({ conversations: [v5], messages: {} }, { type: "openConversation", id });
  const first = firstPage(start, 5, "page2");
  assert.equal(ready(first), false);
  const second = older(first, first.messagePages[id], [late6], "page3");
  assert.equal(ready(second), false);
  const end = older(second, second.messagePages[id], [late5]);
  assert.equal(ready(end), true);
  assert.equal(ready(firstPage(start, 5, null)), true);
});

test("HN-19: an old cursor or stale GET cannot complete a refreshed page chain", () => {
  const first = firstPage({ conversations: [v5], messages: {} }, 5, "page2");
  const refreshed = firstPage(first, 5, "page2");
  const stale = history(refreshed, 4, [old]);
  assert.equal(ready(stale), false);
  assert.equal(ready(older(stale, first.messagePages[id], [late5])), false);
  assert.equal(ready(older(stale, refreshed.messagePages[id], [late5])), true);
});

test("HN-19: a read update does not discard a page already being fetched", () => {
  const first = firstPage({ conversations: [v5], messages: {} }, 5, "page2");
  const read = meta(first, { ...current, version: 6 });
  const loaded = older(read, first.messagePages[id], [late5]);
  assert.equal(loaded.messages[id].length, 51);
  assert.equal(loaded.conversations[0].unreadCount, 0);
  assert.equal(loaded.messagePages[id].unverifiedUnread, false);
  assert.equal(ready(inbound(loaded, { ...v5, version: 7 }, late6)), true);
});

test("HN-19: a new WS event cannot certify missing unread from a previous page", () => {
  const first = firstPage({ conversations: [v5], messages: {} }, 5, "page2");
  const changed = inbound(first, v6, late6);
  assert.equal(ready(changed), false);
  assert.equal(ready(older(changed, first.messagePages[id], [late5])), false);
  assert.equal(ready(history(changed, 6, [late5, late6, old])), true);
});

test("HN-19: known read baseline allows a fresh WS message even with older pages", () => {
  const first = firstPage({ conversations: [current], messages: {} }, 4, "page2");
  const next = inbound(first, v5, late5);
  assert.equal(ready(next), true);
  assert.equal(next.messagePages[id].cursor.nextToken, "page2");
  const partial = firstPage({ conversations: [v5], messages: {} }, 5, "page2");
  const read = meta(partial, { ...current, version: 6 });
  assert.equal(ready(inbound(read, { ...v5, version: 7 }, late6)), true);
});

test("HN-19: when only metadata arrives, the matching last page can supply the missing ID", () => {
  const loaded = firstPage({ conversations: [current], messages: {} }, 4, null);
  const waiting = firstPage(meta(loaded, v5), 5, "page2");
  assert.equal(ready(waiting), false);
  assert.equal(ready(older(waiting, waiting.messagePages[id], [])), false);
  assert.equal(ready(older(waiting, waiting.messagePages[id], [late5])), true);
});

test("HN-19: stale first page after an inbound cannot certify earlier unread", () => {
  const opening = reducer({ conversations: [v5], messages: {} }, { type: "openConversation", id });
  const next = inbound(opening, v6, late6);
  assert.equal(ready(history(next, 5, [old])), false);
  assert.equal(ready(history(next, 6, [late5, late6, old])), true);
});

test("HN-19: unknown v3 message cannot satisfy a pending v5 read after REST", () => {
  const waiting = history(meta(state, v5), 5, [old]);
  const stale = inbound(waiting, { ...current, version: 3 }, { ...old, messageId: "MSG#30#3" });
  assert.equal(stale.messages[id].length, 2);
  assert.equal(ready(stale), false);
  assert.equal(ready(inbound(stale, v5, late5)), true);
});

test("HN-19: REST preceding metadata needs confirmation, not a second new ID", () => {
  const early = history(state, 4, [late5, old]);
  const waiting = meta(early, v5);
  assert.equal(ready(waiting), false);
  assert.equal(ready(history(waiting, 5, [old])), false);
  assert.equal(ready(history(waiting, 5, [late5, old])), true);
  assert.equal(ready(inbound(waiting, v5, late5)), true);
});

test("HN-19: v6 then v5 closes the exact gap once without rolling back metadata", () => {
  const gap = inbound(state, v6, late6);
  assert.equal(ready(gap), false);
  assert.equal(ready(inbound(gap, v6, late6)), false);
  const filled = inbound(gap, v5, late5);
  assert.equal(ready(filled), true);
  assert.equal(filled.conversations[0].version, 6);
  assert.equal(filled.messages[id].length, 3);
  assert.equal(ready(gap), false);
});

test("HN-19: backfill must match the current version, not an older page or stale GET", () => {
  const gap = inbound(state, v6, late6);
  const page = reducer(gap, { type: "olderMessages", id, list: [old] });
  const stale = history(page, 5, [late5, old]);
  assert.equal(ready(stale), false);
  assert.equal(ready(history(stale, 6, [late5, late6, old])), true);
});

test("HN-19: a stale WS ID still cannot confirm v5 when history echoes it", () => {
  const previous = { ...old, messageId: "MSG#30#3" };
  const next = inbound(meta(state, v5), { ...current, version: 3 }, previous);
  assert.equal(ready(history(next, 5, [previous, old])), false);
  assert.equal(ready(history(next, 5, [previous, late5, old])), true);
});

test("HN-19: stale WS disqualifies a speculative REST ID from the next unread", () => {
  const previous = { ...old, messageId: "MSG#30#3" };
  const early = history(state, 4, [previous, old]);
  const stale = inbound(early, { ...current, version: 3 }, previous);
  const waiting = meta(stale, v5);
  assert.equal(ready(history(waiting, 5, [previous, old])), false);
  assert.equal(ready(history(waiting, 5, [previous, late5, old])), true);
});

test("HN-19: an empty resync cannot cover a version gap", () => {
  const gap = inbound(state, { ...v6, unreadCount: 1 }, late6);
  assert.equal(ready(history(gap, 6, [])), false);
  assert.equal(ready(history(gap, 6, [late6, old])), true);
});

test("HN-19: the same ID across two versions cannot fill a gap twice", () => {
  const next = inbound(inbound(state, v6, late6), v5, late6);
  assert.equal(ready(next), false);
  assert.equal(ready(history(next, 6, [late5, late6, old])), true);
});

test("HN-19: legacy inbound still permits marking the visible latest message", () => {
  const legacy = { ...current, version: undefined };
  const msg = { ...old, messageId: "MSG#200#2", createdAt: "2026-01-01T02:00:00.000Z" };
  const next = inbound({ ...state, conversations: [legacy] },
    { ...legacy, unreadCount: 1, lastMessageAt: msg.createdAt }, msg);
  assert.equal(ready(next), true);
});

const store = new Map([["omni_mock_delay_ms", "-1"]]);
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
};
const patch = (body) => handle("PATCH", path, body);
const latest = async () => (await handle("GET", "/conversations")).conversations[0];
const telegram = (messageId = 10, date = 1700000000) => handle("POST", "/webhook/telegram", {
  message: {
    chat: { id: 42 }, from: { first_name: "user" + messageId },
    message_id: messageId, date, text: "text" + messageId,
  },
});

test("HN-19: legacy starts at 0 and invalid expectedVersion returns 400 without writing", async () => {
  resetMock();
  await telegram();
  const db = JSON.parse(store.get("omni_mock_db"));
  delete db.conversations[id].version;
  store.set("omni_mock_db", JSON.stringify(db));
  assert.equal((await latest()).version, 0);
  for (const expectedVersion of [undefined, null, true, "", "0", -1, 1.2, NaN, Number.MAX_SAFE_INTEGER]) {
    await assert.rejects(patch({ status: "IN_PROGRESS", expectedVersion }), { status: 400 });
  }
  assert.equal((await latest()).status, "OPEN");
  const { conversation } = await patch({ status: "IN_PROGRESS", expectedVersion: 0 });
  assert.equal(conversation.version, 1);
  assert.equal(conversation.status, "IN_PROGRESS");
});

test("HN-19: invalid assignment preconditions fail before mutation or conflict checks", async () => {
  resetMock();
  await telegram();
  const snapshot = await latest();
  for (const expectedAssignedAgent of [undefined, null, 1, "", "  ", "a".repeat(129)]) {
    await assert.rejects(patch({ assignedAgent: "agent", expectedAssignedAgent, expectedVersion: 1 }),
      { status: 400 });
  }
  assert.deepEqual(await latest(), snapshot);
});

test("HN-19: stored zero is not the same as a legacy item without version", async () => {
  resetMock();
  await telegram();
  const db = JSON.parse(store.get("omni_mock_db"));
  db.conversations[id].version = 0;
  store.set("omni_mock_db", JSON.stringify(db));
  await assert.rejects(patch({ status: "RESOLVED", expectedVersion: 0 }), { status: 409 });
  assert.equal((await latest()).status, "OPEN");
});

test("HN-19: mock writers never reset or overflow an invalid stored version", async () => {
  resetMock();
  await telegram();
  const db = JSON.parse(store.get("omni_mock_db"));
  for (const version of [0, null, -1, "4", Number.MAX_SAFE_INTEGER]) {
    db.conversations[id].version = version;
    const before = JSON.stringify(db);
    store.set("omni_mock_db", before);
    assert.equal((await latest()).version, version);
    await assert.rejects(telegram(11), /INVALID_CONVERSATION_VERSION/);
    await assert.rejects(handle("POST", "/messages/reply", { conversationId: id, content: "reply" }),
      /INVALID_CONVERSATION_VERSION/);
    assert.equal(store.get("omni_mock_db"), before);
  }
});

test("HN-19: PATCH can perform the last safe increment exactly once", async () => {
  resetMock();
  await telegram();
  const db = JSON.parse(store.get("omni_mock_db"));
  const expectedVersion = Number.MAX_SAFE_INTEGER - 1;
  db.conversations[id].version = expectedVersion;
  store.set("omni_mock_db", JSON.stringify(db));
  const { conversation } = await patch({ expectedVersion, status: "RESOLVED" });
  assert.equal(conversation.version, Number.MAX_SAFE_INTEGER);
  await assert.rejects(patch({ expectedVersion: conversation.version, status: "OPEN" }), { status: 400 });
  assert.deepEqual(await latest(), conversation);
});

test("HN-19: only one concurrent PATCH wins, conflicts return the latest state without events", async (t) => {
  resetMock();
  await telegram();
  const events = [];
  const subscription = subscribe((event) => events.push(event));
  t.after(() => subscription.close());
  const results = await Promise.allSettled(["minh", "lan"].map((assignedAgent) =>
    patch({ assignedAgent, expectedAssignedAgent: "unassigned", expectedVersion: 1 })
  ));
  const winner = results.find((r) => r.status === "fulfilled").value.conversation;
  const loser = results.find((r) => r.status === "rejected").reason;
  assert.equal(winner.version, 2);
  assert.equal(loser.status, 409);
  assert.deepEqual(loser.body.conversation, winner);
  for (const body of [
    { expectedVersion: 1, unreadCount: 0, expectedLastMessageAt: winner.lastMessageAt },
    { expectedVersion: 1, status: "RESOLVED" },
    { expectedVersion: 2, status: "RESOLVED", expectedLastMessageAt: "stale" },
    { expectedVersion: 2, assignedAgent: "lan", expectedAssignedAgent: "unassigned" },
  ]) {
    await assert.rejects(patch(body), (e) => {
      assert.equal(e.status, 409);
      assert.ok(e.body.error);
      assert.deepEqual(e.body.conversation, winner);
      return true;
    });
  }
  assert.deepEqual(await latest(), winner);
  assert.deepEqual(events, [{ event: "CONVERSATION_UPDATED", conversation: winner }]);
});

test("HN-19: late inbound increments version and unread only, duplicates do nothing", async () => {
  resetMock();
  await telegram();
  const { conversation } = await patch({
    assignedAgent: "minh", expectedAssignedAgent: "unassigned", status: "RESOLVED", unreadCount: 0, expectedVersion: 1,
  });
  await telegram(9, 1699999999);
  await telegram(9, 1699999999);
  await telegram(2);
  assert.deepEqual(await latest(), { ...conversation, version: 4, unreadCount: 2 });
  assert.equal((await handle("GET", path + "/messages")).messages.length, 3);
  await telegram(11, 1700000001);
  const reopened = await latest();
  assert.equal(reopened.version, 5);
  assert.equal(reopened.lastMessage, "text11");
  assert.equal(reopened.status, "OPEN");
  assert.equal(reopened.assignedAgent, "minh");
});

test("HN-19: claim and delivery each increment once, replay does not increment", async () => {
  resetMock();
  await telegram();
  const body = { conversationId: id, content: "reply", requestId: "1700000001000-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  await assert.rejects(handle("POST", "/messages/reply", { ...body, requestId: "invalid" }), { status: 400 });
  assert.equal((await latest()).version, 1);
  const sent = await handle("POST", "/messages/reply", body);
  assert.equal(sent.conversation.version, 3);
  const replay = await handle("POST", "/messages/reply", body);
  assert.equal(replay.message.messageId, sent.message.messageId);
  assert.deepEqual(replay.conversation, sent.conversation);
  assert.deepEqual(await latest(), sent.conversation);
  const { conversation } = await patch({
    expectedVersion: 3, expectedAssignedAgent: sent.conversation.assignedAgent, assignedAgent: "unassigned",
  });
  const repeated = await handle("POST", "/messages/reply", body);
  assert.deepEqual(repeated.conversation, conversation);
  await assert.rejects(handle("POST", "/messages/reply", { ...body, content: "different" }), { status: 409 });
  assert.deepEqual(await latest(), conversation);
  assert.equal((await handle("GET", path + "/messages")).messages.length, 2);
});
