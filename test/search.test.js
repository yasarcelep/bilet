import test from "node:test";
import assert from "node:assert/strict";
import { findSplitTickets } from "../src/search.js";

const tickets = [
  { from: "Istanbul", to: "Ankara", departure: "2026-12-06T08:00:00", arrival: "2026-12-06T12:00:00", price: 500 },
  { from: "Ankara", to: "Izmir", departure: "2026-12-06T12:30:00", arrival: "2026-12-06T18:00:00", price: 400 },
  { from: "Ankara", to: "Izmir", departure: "2026-12-06T14:00:00", arrival: "2026-12-06T19:00:00", price: 300 },
  { from: "Istanbul", to: "Eskisehir", departure: "2026-12-06T09:00:00", arrival: "2026-12-06T11:00:00", price: 200 },
  { from: "Eskisehir", to: "Izmir", departure: "2026-12-06T11:15:00", arrival: "2026-12-06T16:00:00", price: 250 },
];

test("finds valid split tickets and sorts by total price", () => {
  const options = findSplitTickets(tickets, " İstanbul ", "İzmir");

  assert.equal(options.length, 2);
  assert.deepEqual(options.map((option) => option.price), [800, 900]);
  assert.equal(options[0].legs[0].to, "Ankara");
});

test("excludes connections that are too short or too long", () => {
  const options = findSplitTickets(tickets, "Istanbul", "Izmir", {
    minTransferMinutes: 30,
    maxTransferMinutes: 45,
  });

  assert.deepEqual(options.map((option) => option.price), [900]);
});

test("limits returned options and rejects invalid search inputs", () => {
  assert.equal(findSplitTickets(tickets, "Istanbul", "Izmir", { limit: 1 }).length, 1);
  assert.deepEqual(findSplitTickets(tickets, "", "Izmir"), []);
  assert.deepEqual(findSplitTickets(tickets, "Istanbul", "Istanbul"), []);
});
