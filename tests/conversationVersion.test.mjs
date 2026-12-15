import test from "node:test";
import assert from "node:assert/strict";
import { canMarkRead, conversationVersion, reducer } from "../src/services/inboxReducer.js";
import { handle, resetMock, subscribe } from "../src/services/mockBackend.js";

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
  for (const expectedVersion of [undefined, null, true, "", "0", -1, 1.2, NaN]) {
    await assert.rejects(patch({ status: "IN_PROGRESS", expectedVersion }), { status: 400 });
  }
  assert.equal((await latest()).status, "OPEN");
  const { conversation } = await patch({ status: "IN_PROGRESS", expectedVersion: 0 });
  assert.equal(conversation.version, 1);
  assert.equal(conversation.status, "IN_PROGRESS");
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
    assignedAgent: "minh", status: "RESOLVED", unreadCount: 0, expectedVersion: 1,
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

test("HN-19: a successful outbound increments once even when the same requestId is replayed", async () => {
  resetMock();
  await telegram();
  const body = { conversationId: id, content: "reply", requestId: "1700000001000-test" };
  const sent = await handle("POST", "/messages/reply", body);
  assert.equal(sent.conversation.version, 2);
  const replay = await handle("POST", "/messages/reply", body);
  assert.equal(replay.message.messageId, sent.message.messageId);
  assert.deepEqual(replay.conversation, sent.conversation);
  assert.deepEqual(await latest(), sent.conversation);
});
