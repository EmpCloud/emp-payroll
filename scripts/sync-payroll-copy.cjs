const fs = require("node:fs"),
  path = require("node:path"),
  ts = require("../packages/client/node_modules/typescript");
const root = path.resolve(__dirname, "../packages/client/src"),
  used = new Set();
function files(folder) {
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .flatMap((x) =>
      x.isDirectory() ? files(path.join(folder, x.name)) : [path.join(folder, x.name)],
    );
}
for (const file of files(root).filter(
  (file) => /\.(tsx|ts)$/.test(file) && !/[.](test|spec)[.]/.test(file),
)) {
  const source = fs.readFileSync(file, "utf8"),
    tree = ts.createSourceFile(
      file,
      source,
      99,
      true,
      file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(tree) === "payrollText" &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      used.add(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (file.endsWith("payroll-copy.ts")) {
    const block = source.slice(
      source.indexOf("const ENUM_LABELS"),
      source.indexOf("/** Only application-owned"),
    );
    for (const match of block.matchAll(/:\s*"([^"]+)"/g)) used.add(match[1]);
  }
}
for (const label of [
  "No statutory pension",
  "GPSSA — existing regime",
  "GPSSA — new regime",
  "Abu Dhabi Pension Fund — existing regime",
  "Abu Dhabi Pension Fund — new regime",
  "Sharjah Social Security Fund",
  "GCC extension of protection",
])
  used.add(label);
for (const code of ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"]) {
  const file = path.join(root, "locales", code + ".json"),
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  data.payrollCopy = Object.fromEntries(
    [...used].sort().map((source) => [source, data.payrollCopy?.[source] || source]),
  );
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}
console.log(
  `Registered ${used.size} active Payroll copy keys; removed unused extraction fragments.`,
);
