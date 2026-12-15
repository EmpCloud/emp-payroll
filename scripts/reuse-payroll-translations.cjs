const fs = require("node:fs"),
  path = require("node:path");
const folder = path.resolve(__dirname, "../packages/client/src/locales");
const codes = ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"];
const all = Object.fromEntries(
  codes.map((code) => [
    code,
    JSON.parse(fs.readFileSync(path.join(folder, code + ".json"), "utf8")),
  ]),
);
function flatten(data, prefix = "") {
  return Object.fromEntries(
    Object.entries(data).flatMap(([key, value]) =>
      value && typeof value === "object"
        ? Object.entries(flatten(value, prefix + key + "."))
        : [[prefix + key, value]],
    ),
  );
}
const english = flatten(all.en),
  pending = {},
  copied = {};
for (const code of codes.slice(1)) {
  const flat = flatten(all[code]),
    lookup = new Map();
  for (const [key, source] of Object.entries(english)) {
    if (
      key.startsWith("payrollCopy.") ||
      typeof source !== "string" ||
      typeof flat[key] !== "string" ||
      flat[key] === source
    )
      continue;
    if (!lookup.has(source)) lookup.set(source, flat[key]);
  }
  let count = 0;
  const missing = [];
  for (const source of Object.keys(all.en.payrollCopy)) {
    const current = all[code].payrollCopy?.[source];
    all[code].payrollCopy ??= {};
    if ((!current || current === source) && lookup.has(source)) {
      all[code].payrollCopy[source] = lookup.get(source);
      count++;
    } else if (!current) all[code].payrollCopy[source] = source;
    if (
      all[code].payrollCopy[source] === source &&
      /[A-Za-z]{3}/.test(source.replace(/{{[^{}]+}}/g, "")) &&
      !/^[A-Z\d\W]+$/.test(source)
    )
      missing.push(source);
  }
  copied[code] = count;
  pending[code] = missing;
  fs.writeFileSync(path.join(folder, code + ".json"), JSON.stringify(all[code], null, 2) + "\n");
}
fs.writeFileSync(
  path.resolve(__dirname, "../payroll-translation-pending.json"),
  JSON.stringify(pending, null, 2),
);
console.log(
  JSON.stringify(
    {
      reused: copied,
      pending: Object.fromEntries(
        Object.entries(pending).map(([code, items]) => [code, items.length]),
      ),
    },
    null,
    2,
  ),
);
