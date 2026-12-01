"use strict";

// 기준 단위로 바꾼 총내용량을 구한 뒤 같은 양의 가격을 비교한다.
const MODES = {
  volume: {
    basis: 100, baseUnit: "mL", units: { mL: 1, L: 1000 },
    sizeLabel: "한 개의 용량", qtyLabel: "묶음 수량", qtyUnit: "개",
    examples: [
      { price: "5,400", size: "500", unit: "mL", qty: "6" },
      { price: "6,400", size: "2", unit: "L", qty: "2" }
    ]
  },
  weight: {
    basis: 100, baseUnit: "g", units: { g: 1, kg: 1000 },
    sizeLabel: "한 개의 무게", qtyLabel: "묶음 수량", qtyUnit: "개",
    examples: [
      { price: "6,000", size: "250", unit: "g", qty: "4" },
      { price: "5,500", size: "1", unit: "kg", qty: "1" }
    ]
  },
  count: {
    basis: 1, baseUnit: "개", units: { 개: 1 },
    sizeLabel: "한 팩의 낱개 수", qtyLabel: "묶음 수량", qtyUnit: "팩",
    examples: [
      { price: "8,400", size: "10", unit: "개", qty: "3" },
      { price: "9,600", size: "12", unit: "개", qty: "3" }
    ]
  }
};
const letters = ["A", "B", "C", "D"];
const active = new Set([0, 1]);
const addProduct = document.querySelector("#add-product");
const fields = ["price", "size", "qty"];
const products = document.querySelector("#products");
const title = document.querySelector("#result-title");
const detail = document.querySelector("#result-detail");
const bars = document.querySelector("#bars");
const announce = document.querySelector("#announce");
const savedInputs = {};
let mode = "volume";
let announceTimer;

function examplesFor(key) {
  const config = MODES[key];
  return letters.map((letter, index) => config.examples[index]
    ? { ...config.examples[index] }
    : { price: "", size: "", unit: config.baseUnit, qty: "1" });
}
function readNumber(raw, integer) {
  const cleaned = raw.trim();
  const pattern = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
  if (!pattern.test(cleaned)) return NaN;
  const number = Number(cleaned.replaceAll(",", ""));
  if (number > 1e9 || (integer && !Number.isInteger(number))) return NaN;
  return number;
}
function compute(input, currentMode) {
  const config = MODES[currentMode];
  const issue = {};
  const amount = readNumber(input.price, true);
  const size = readNumber(input.size, currentMode === "count");
  const qty = readNumber(input.qty, true);
  if (!Number.isFinite(amount)) issue.price = "전체 가격을 0원 이상의 정수로 입력해 주세요.";
  if (!Number.isFinite(size) || size <= 0 || (currentMode !== "count" && size < 0.001)) {
    issue.size = currentMode === "count" ? "한 팩의 낱개 수를 1 이상의 정수로 입력해 주세요." : "한 개의 양을 0.001 이상으로 입력해 주세요.";
  }
  if (!Number.isFinite(qty) || qty < 1) issue.qty = "묶음 수량을 1 이상의 정수로 입력해 주세요.";
  for (const key of fields) {
    if (Number(input[key].replaceAll(",", "")) > 1e9) issue[key] = "각 값은 10억 이하로 입력해 주세요.";
  }
  const total = size * config.units[input.unit] * qty;
  return { issue, price: Object.keys(issue).length ? null : amount * config.basis / total };
}
function won(value) {
  if (value > 0 && value < 0.001) return "0.001원 미만";
  return value.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) + "원";
}
function setHeadline(parts) {
  title.replaceChildren();
  for (const part of parts) {
    if (typeof part === "string") title.append(part);
    else {
      const highlight = document.createElement("strong");
      highlight.textContent = part.text;
      title.append(highlight);
    }
  }
}
function buildCards() {
  const config = MODES[mode];
  const template = document.querySelector("#product-template");
  products.replaceChildren();
  letters.forEach((letter, index) => {
    if (!active.has(index)) return;
    const card = template.content.firstElementChild.cloneNode(true);
    card.dataset.index = index;
    card.classList.add(letter.toLowerCase());
    const exclude = card.querySelector(".exclude");
    exclude.hidden = index < 2;
    exclude.setAttribute("aria-label", "상품 " + letter + " 비교에서 제외");
    card.querySelector("h2").textContent = "상품 " + letter;
    card.querySelector(".letter").textContent = letter;
    card.querySelector('[data-label="size"]').textContent = config.sizeLabel;
    card.querySelector('[data-label="qty"]').textContent = config.qtyLabel;
    card.querySelector(".qty-unit").textContent = config.qtyUnit;
    card.querySelector(".subtotal-label").textContent = config.basis + config.baseUnit + "당";
    const hint = card.querySelector(".field-note");
    hint.id = "hint-" + letter;
    for (const key of fields) {
      const input = card.querySelector('[data-key="' + key + '"]');
      input.id = key + "-" + letter;
      input.value = savedInputs[mode][index][key];
      input.setAttribute("aria-describedby", hint.id);
      card.querySelector('[data-label="' + key + '"]').htmlFor = input.id;
    }
    const unit = card.querySelector("select");
    unit.setAttribute("aria-label", "상품 " + letter + " " + config.sizeLabel + " 단위");
    for (const name of Object.keys(config.units)) unit.add(new Option(name, name));
    unit.value = savedInputs[mode][index].unit;
    unit.hidden = mode === "count";
    card.querySelector(".count-unit").hidden = !unit.hidden;
    if (mode === "count") card.querySelector('[data-key="size"]').inputMode = "numeric";
    products.append(card);
  });
  const next = letters.find((letter, index) => !active.has(index));
  addProduct.disabled = !next;
  document.querySelector("#add-text").textContent = next ? "상품 " + next + " 추가" : "상품 4개 비교 중";
  document.querySelector(".add-icon").hidden = !next;
  document.querySelector("#slot-count").textContent = active.size + " / 4";
  document.querySelectorAll("[data-mode]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });
}
function buildBars(entries, high, winners) {
  bars.replaceChildren();
  for (const { index, price } of entries) {
    const row = document.createElement("div");
    row.className = "bar-row" + (winners.includes(index) ? " winner" : "");
    const caption = document.createElement("div");
    caption.className = "bar-caption";
    const amount = document.createElement("b");
    amount.textContent = won(price);
    caption.append("상품 " + letters[index], amount);
    const track = document.createElement("div");
    track.className = "track";
    track.setAttribute("aria-hidden", "true");
    const fill = document.createElement("div");
    fill.className = "fill";
    fill.style.width = (high ? price / high * 100 : 0) + "%";
    track.append(fill);
    row.append(caption, track);
    bars.append(row);
  }
}
function showResult(speak = true) {
  const config = MODES[mode];
  const base = config.basis + config.baseUnit;
  const entries = [];
  const pending = [];
  for (const card of products.children) {
    const index = Number(card.dataset.index);
    const input = savedInputs[mode][index];
    const calculation = compute(input, mode);
    const hint = card.querySelector(".field-note");
    const missing = fields.filter(key => !input[key].trim());
    const invalid = fields.filter(key => input[key].trim() && key in calculation.issue);
    hint.textContent = invalid.length ? calculation.issue[invalid[0]] : "";
    hint.hidden = !hint.textContent;
    for (const key of fields) {
      card.querySelector('[data-key="' + key + '"]').setAttribute("aria-invalid", String(invalid.includes(key)));
    }
    card.querySelector(".subtotal-value").textContent = calculation.price === null ? "—" : won(calculation.price);
    if (missing.length || invalid.length) pending.push(letters[index]);
    else entries.push({ index, price: calculation.price });
  }

  bars.hidden = entries.length < 2;
  if (bars.hidden) {
    bars.replaceChildren();
    setHeadline(["비교할 상품 정보를 입력해 주세요"]);
    detail.textContent = "상품 2개 이상의 입력을 마치면 " + base + "당 가격을 비교해요.";
  } else {
    const prices = entries.map(entry => entry.price);
    const high = Math.max(...prices);
    const low = Math.min(...prices);
    const diff = high - low;
    const winners = entries.filter(entry =>
      entry.price - low <= entry.price * Number.EPSILON * 4
    ).map(entry => entry.index);
    const names = winners.map(index => letters[index]).join("·");
    if (winners.length === entries.length) {
      setHeadline(["비교한 상품의 단위 가격이 ", { text: "같아요" }]);
      detail.textContent = "모두 " + base + "당 " + won(low) + "이에요.";
    } else {
      const percent = diff / high * 100;
      let savings = percent.toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "%";
      if (percent < 0.05) savings = "0.1% 미만";
      if (percent >= 99.95 && low > 0) savings = "99.9% 이상";
      if (entries.length === 2) {
        setHeadline(["상품 " + names + "가 ", { text: savings }, " 더 저렴해요"]);
      } else {
        const label = winners.length > 1 ? "공동 최저가" : "최저가";
        setHeadline([{ text: label }, " · 상품 " + names]);
      }
      detail.textContent = entries.length === 2
        ? "같은 " + base + " 기준으로 " + won(diff) + " 차이예요."
        : "가장 비싼 상품보다 " + base + "당 " + won(diff) + " (" + savings + ") 저렴해요.";
    }
    buildBars(entries, high, winners);
  }
  if (pending.length) detail.textContent += " · 상품 " + pending.join("·") + " 입력 대기";
  clearTimeout(announceTimer);
  if (speak) announceTimer = setTimeout(() => { announce.textContent = title.textContent + ". " + detail.textContent; }, 450);
}
function openMode(key) {
  mode = key;
  if (!savedInputs[mode]) savedInputs[mode] = examplesFor(mode);
  buildCards();
  showResult();
}
function updateInput(event) {
  const key = event.target.dataset.key;
  if (!key) return;
  const index = Number(event.target.closest(".product").dataset.index);
  savedInputs[mode][index][key] = event.target.value;
  showResult();
}
products.addEventListener("input", updateInput);
products.addEventListener("change", event => {
  if (event.target.tagName === "SELECT") updateInput(event);
});
products.addEventListener("focusout", event => {
  if (event.target.dataset.key !== "price") return;
  const parsed = readNumber(event.target.value, true);
  if (Number.isFinite(parsed)) {
    event.target.value = parsed.toLocaleString("ko-KR");
    const index = Number(event.target.closest(".product").dataset.index);
    savedInputs[mode][index].price = event.target.value;
  }
});
document.querySelector(".modes").addEventListener("click", event => {
  const key = event.target.closest("button")?.dataset.mode;
  if (key && key !== mode) openMode(key);
});
document.querySelector("#reset").addEventListener("click", () => {
  savedInputs[mode] = examplesFor(mode);
  openMode(mode);
});
addProduct.addEventListener("click", () => {
  const index = letters.findIndex((letter, slot) => !active.has(slot));
  if (index === -1) return;
  active.add(index);
  buildCards();
  showResult();
  document.getElementById("price-" + letters[index]).focus();
});
products.addEventListener("click", event => {
  const exclude = event.target.closest(".exclude");
  if (!exclude) return;
  const index = Number(exclude.closest(".product").dataset.index);
  if (index < 2) return;
  active.delete(index);
  buildCards();
  showResult();
  addProduct.focus();
});
const theme = document.querySelector("#theme");
function syncTheme() {
  applyTheme();
  theme.setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
}
theme.addEventListener("click", () => {
  preferredTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("basket-theme", preferredTheme); } catch {}
  syncTheme();
});
systemDark.addEventListener("change", syncTheme);
syncTheme();
const guide = document.querySelector("#guide");
document.querySelector("#help").addEventListener("click", () => guide.showModal());
guide.addEventListener("click", event => {
  if (event.target === guide) guide.close();
});
openMode(mode);
