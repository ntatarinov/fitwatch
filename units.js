// Единицы измерения: километры и мили, килограммы и фунты, сантиметры и футы с дюймами.
// В памяти и на сервере всегда метрика (км, кг, см); пересчёт только на границе экрана: показать и принять ввод.
// Нагрузка в подходах тренировки (кг на штанге и гантелях) остаётся в килограммах.
(function (root) {
  "use strict";
  const LB = 0.45359237, IN = 2.54, MI = 1.609344;
  const DEFAULT = { dist: "km", weight: "kg", height: "cm" };
  const OPTIONS = { dist: ["km", "mi"], weight: ["kg", "lb"], height: ["cm", "ft"] };
  const LABELS = { km: "км", mi: "мили", kg: "кг", lb: "фунт", cm: "см", ft: "фут" };
  const r1 = v => Math.round(v * 10) / 10;
  const cur = u => u || (root.Guide && root.Guide.units ? root.Guide.units() : DEFAULT);
  const comma = v => String(v).replace(".", ",");

  // ---- вес: хранится в кг с одним знаком
  const weightOut = (kg, u) => (cur(u).weight === "lb" ? r1(kg / LB) : r1(kg));
  const weightIn = (v, u) => (cur(u).weight === "lb" ? r1(Number(v) * LB) : r1(Number(v)));
  const weightUnit = u => (cur(u).weight === "lb" ? "фунт" : "кг");
  const fmtWeight = (kg, u) => comma(weightOut(kg, u)) + " " + weightUnit(u);

  // ---- рост: хранится в целых см; в футах показывается как 5′ 9″, вводится двумя полями
  const totalIn = cm => Math.round(cm / IN);
  const heightParts = cm => { const t = totalIn(cm); return { ft: Math.floor(t / 12), in: t % 12 }; };
  const heightIn = (ft, inch) => Math.round((Number(ft) * 12 + Number(inch || 0)) * IN);
  const fmtHeight = (cm, u) => { if (cur(u).height !== "ft") return Math.round(cm) + " см"; const p = heightParts(cm); return p.ft + "′ " + p.in + "″"; };

  // ---- расстояние: километры в милях с одним знаком
  const distOut = (km, u) => (cur(u).dist === "mi" ? r1(km / MI) : r1(km));
  const distUnit = u => (cur(u).dist === "mi" ? "мили" : "км");
  const fmtDist = (km, u) => comma(distOut(km, u)) + " " + distUnit(u);

  // Значение замера по виду («weight» или «height») для списков и графиков: в футах рост идёт дюймами, чтобы точка графика была числом.
  const measureOut = (kind, v, u) => (kind === "weight" ? weightOut(v, u) : cur(u).height === "ft" ? totalIn(v) : Math.round(v));
  const measureIn = (kind, v, u) => (kind === "weight" ? weightIn(v, u) : cur(u).height === "ft" ? Math.round(Number(v) * IN) : Math.round(Number(v)));
  const measureUnit = (kind, u) => (kind === "weight" ? weightUnit(u) : cur(u).height === "ft" ? "дюйм" : "см");
  const fmtMeasure = (kind, v, u) => (kind === "weight" ? fmtWeight(v, u) : fmtHeight(v, u));

  const api = { DEFAULT, OPTIONS, LABELS, LB, IN, MI, weightOut, weightIn, weightUnit, fmtWeight, heightParts, heightIn, fmtHeight, distOut, distUnit, fmtDist, measureOut, measureIn, measureUnit, fmtMeasure };
  root.Units = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
