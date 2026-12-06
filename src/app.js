import { findSplitTickets, normalizeStation } from "./search.js";

const cityList = ["İstanbul", "Ankara", "Eskişehir", "İzmir", "Bursa"];
const fromInput = document.querySelector("#origin");
const toInput = document.querySelector("#destination");
const dateInput = document.querySelector("#travel-date");
const form = document.querySelector("#search-form");
const results = document.querySelector("#results");
const status = document.querySelector("#search-status");

const now = new Date();
const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  .toISOString()
  .slice(0, 10);
dateInput.value = localDate;
dateInput.min = localDate;

function sampleTickets(date) {
  const at = (dayOffset, time) => {
    const day = new Date(`${date}T12:00:00`);
    day.setDate(day.getDate() + dayOffset);
    const datePart = [
      day.getFullYear(),
      String(day.getMonth() + 1).padStart(2, "0"),
      String(day.getDate()).padStart(2, "0"),
    ].join("-");
    return `${datePart}T${time}:00`;
  };

  return [
    { from: "İstanbul", to: "Ankara", departure: at(0, "08:00"), arrival: at(0, "13:00"), price: 520, provider: "Örnek sefer" },
    { from: "Ankara", to: "İzmir", departure: at(0, "13:45"), arrival: at(0, "20:30"), price: 610, provider: "Örnek sefer" },
    { from: "İstanbul", to: "Eskişehir", departure: at(0, "09:00"), arrival: at(0, "12:00"), price: 390, provider: "Örnek sefer" },
    { from: "Eskişehir", to: "İzmir", departure: at(0, "13:00"), arrival: at(0, "18:30"), price: 470, provider: "Örnek sefer" },
    { from: "İstanbul", to: "Ankara", departure: at(0, "15:00"), arrival: at(0, "20:00"), price: 460, provider: "Örnek sefer" },
    { from: "Ankara", to: "İzmir", departure: at(0, "21:00"), arrival: at(1, "04:30"), price: 580, provider: "Örnek sefer" },
    { from: "İstanbul", to: "Bursa", departure: at(0, "10:00"), arrival: at(0, "13:00"), price: 300, provider: "Örnek sefer" },
    { from: "Bursa", to: "İzmir", departure: at(0, "14:00"), arrival: at(0, "18:00"), price: 420, provider: "Örnek sefer" },
  ];
}

function formatTime(value) {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function showResults(journeys) {
  results.replaceChildren();

  if (!journeys.length) {
    status.textContent = "Bu örnek seferlerde uygun parçalı bilet bulunamadı.";
    return;
  }

  status.textContent = `${journeys.length} parçalı bilet seçeneği bulundu.`;
  for (const journey of journeys) {
    const item = document.createElement("article");
    item.className = "journey";

    const route = document.createElement("h3");
    route.textContent = `${journey.legs[0].from} → ${journey.legs[0].to} → ${journey.legs[1].to}`;

    for (const leg of journey.legs) {
      const segment = document.createElement("p");
      segment.textContent = `${leg.from} → ${leg.to}: ${formatTime(leg.departure)} – ${formatTime(leg.arrival)}`;
      item.append(segment);
    }

    const duration = document.createElement("p");
    const hours = Math.floor(journey.durationMinutes / 60);
    const minutes = Math.round(journey.durationMinutes % 60);
    duration.textContent = `Toplam yolculuk: ${hours} sa ${minutes} dk`;

    const transfer = document.createElement("p");
    transfer.textContent = `Aktarma bekleme süresi: ${Math.round(journey.transferMinutes)} dk`;

    const price = document.createElement("p");
    price.className = "price";
    price.textContent = `${journey.price.toLocaleString("tr-TR")} ₺ toplam`;

    item.prepend(route);
    item.append(duration, transfer, price);
    results.append(item);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const origin = fromInput.value.trim();
  const destination = toInput.value.trim();

  if (!origin || !destination) {
    status.textContent = "Lütfen kalkış ve varış şehirlerini yazın.";
    return;
  }
  if (!dateInput.value) {
    status.textContent = "Lütfen yolculuk tarihini seçin.";
    return;
  }

  const tickets = sampleTickets(dateInput.value);
  showResults(findSplitTickets(tickets, origin, destination));
});

for (const input of [fromInput, toInput]) {
  input.addEventListener("input", () => {
    const value = normalizeStation(input.value);
    const match = cityList.find((city) => normalizeStation(city) === value);
    input.setCustomValidity(value && !match ? "Örnek arama için listelenen şehirlerden birini kullanın." : "");
  });
}
