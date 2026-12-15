const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  folder = path.join(root, "packages/client/src/locales");
const queue = JSON.parse(
  fs.readFileSync(path.join(__dirname, "payroll-local-copy-queue.json"), "utf8"),
);
const rows = fs
  .readFileSync(path.join(__dirname, "payroll-local-translations.jsonl"), "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const codes = ["es", "de", "fr", "pt", "hi", "ja", "zh", "ar"];
const seen = new Set(),
  tokens = (text) => (text.match(/{{[^{}]+}}/g) || []).sort().join("|");
for (const row of rows) {
  if (seen.has(row[0])) throw Error("Duplicate source index " + row[0]);
  seen.add(row[0]);
  if (!queue[row[0]]) throw Error("Unknown source index " + row[0]);
  if (row.length !== 1 && row.length !== 9)
    throw Error("Expected eight translations for source " + row[0]);
  const expected = tokens(queue[row[0]][0])
    .replace(/(?:^|\|){{value1}}(?=\||$)/g, (match) =>
      [18, 19, 239].includes(row[0]) ? "" : match,
    )
    .replace(/^\||\|$/g, "");
  for (const value of row.slice(1))
    if (tokens(value) !== expected)
      throw Error("Interpolation mismatch at source " + row[0] + ": " + value);
}
const englishFile = path.join(folder, "en.json"),
  english = JSON.parse(fs.readFileSync(englishFile, "utf8"));
english.payrollCopy[queue[18][0]] = "Employees skipped (not in this run): {{value0}}";
english.payrollCopy[queue[19][0]] = "Employees subject to flat 20% TDS (no PAN): {{value0}}";
english.payrollCopy[queue[239][0]] = "Employees downloaded: {{value0}}";
fs.writeFileSync(englishFile, JSON.stringify(english, null, 2) + "\n");
for (const [index, code] of codes.entries()) {
  const file = path.join(folder, code + ".json"),
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const row of rows)
    for (const source of queue[row[0]]) {
      if (
        Object.hasOwn(english.payrollCopy, source) &&
        (!data.payrollCopy[source] || data.payrollCopy[source] === source)
      )
        data.payrollCopy[source] = row.length === 1 ? source : row[index + 1];
    }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}
const pending = queue
  .map((sources, index) => ({ index, sources }))
  .filter((item) => !seen.has(item.index));
fs.writeFileSync(
  path.join(root, "payroll-local-translation-remaining.json"),
  JSON.stringify(pending, null, 2),
);
console.log(
  `Applied ${seen.size}/${queue.length} locally authored translation groups across eight languages; ${pending.length} groups remain.`,
);
if (pending.length && !process.argv.includes("--partial")) process.exitCode = 1;
