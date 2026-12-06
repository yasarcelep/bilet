const DEFAULT_MIN_TRANSFER_MINUTES = 30;
const DEFAULT_MAX_TRANSFER_MINUTES = 360;
const DEFAULT_RESULT_LIMIT = 20;

export function normalizeStation(station) {
  return station
    .trim()
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function timestamp(value) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function findSplitTickets(
  tickets,
  origin,
  destination,
  {
    minTransferMinutes = DEFAULT_MIN_TRANSFER_MINUTES,
    maxTransferMinutes = DEFAULT_MAX_TRANSFER_MINUTES,
    limit = DEFAULT_RESULT_LIMIT,
  } = {},
) {
  if (typeof origin !== "string" || typeof destination !== "string") return [];
  const start = normalizeStation(origin);
  const end = normalizeStation(destination);
  if (!start || !end || start === end || !Array.isArray(tickets)) return [];

  const incomingToDestination = new Map();
  for (const ticket of tickets) {
    if (
      typeof ticket.from !== "string" ||
      typeof ticket.to !== "string" ||
      normalizeStation(ticket.to) !== end
    ) {
      continue;
    }

    const departure = timestamp(ticket.departure);
    const arrival = timestamp(ticket.arrival);
    if (departure === null || arrival === null || arrival <= departure) continue;

    const legs = incomingToDestination.get(normalizeStation(ticket.from)) ?? [];
    legs.push({ ticket, departure, arrival });
    incomingToDestination.set(normalizeStation(ticket.from), legs);
  }

  const results = [];

  for (const first of tickets) {
    if (
      typeof first.from !== "string" ||
      typeof first.to !== "string" ||
      normalizeStation(first.from) !== start
    ) {
      continue;
    }

    const firstDeparture = timestamp(first.departure);
    const firstArrival = timestamp(first.arrival);
    if (
      firstDeparture === null ||
      firstArrival === null ||
      firstArrival <= firstDeparture
    ) {
      continue;
    }

    for (const second of incomingToDestination.get(normalizeStation(first.to)) ?? []) {
      if (second.ticket === first) continue;

      const transferMinutes = (second.departure - firstArrival) / 60_000;
      if (transferMinutes < minTransferMinutes || transferMinutes > maxTransferMinutes) {
        continue;
      }

      results.push({
        legs: [first, second.ticket],
        price: Number(first.price) + Number(second.ticket.price),
        departure: first.departure,
        arrival: second.ticket.arrival,
        durationMinutes: (second.arrival - firstDeparture) / 60_000,
        transferMinutes,
      });
    }
  }

  return results
    .filter((result) => Number.isFinite(result.price) && result.price >= 0)
    .sort(
      (a, b) =>
        a.price - b.price ||
        a.durationMinutes - b.durationMinutes ||
        a.departure.localeCompare(b.departure),
    )
    .slice(0, Math.max(0, limit));
}
