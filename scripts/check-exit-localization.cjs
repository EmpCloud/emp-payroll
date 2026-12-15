const fs = require("node:fs"),
  path = require("node:path");
const ts = require("../packages/client/node_modules/typescript");
const root = path.resolve(__dirname, "../packages/client/src");
const codes = ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"];
const read = (code) => JSON.parse(fs.readFileSync(path.join(root, `locales/${code}.json`), "utf8"));
const flatten = (data, pre = "") =>
  Object.fromEntries(
    Object.entries(data).flatMap(([key, value]) =>
      value && typeof value === "object"
        ? Object.entries(flatten(value, pre + key + "."))
        : [[pre + key, value]],
    ),
  );
const en = flatten(read("en").exitManagement),
  errors = [];
const tokens = (value) => (String(value).match(/{{[^{}]+}}/g) || []).sort().join("|");
for (const code of codes) {
  const resource = read(code),
    flat = flatten(resource.exitManagement || {});
  for (const [key, value] of Object.entries(en)) {
    if (!flat[key] || typeof flat[key] !== "string") errors.push(`${code}: missing ${key}`);
    else if (tokens(value) !== tokens(flat[key]))
      errors.push(`${code}: interpolation mismatch ${key}`);
  }
  if (!resource.sidebar.items.exitManagement)
    errors.push(`${code}: missing Exit Management navigation`);
  if (!resource.common.close) errors.push(`${code}: missing close action`);
}
const attrs = new Set([
  "title",
  "description",
  "label",
  "placeholder",
  "aria-label",
  "error",
  "hint",
]);
for (const file of [
  "pages/exits/ExitManagementPage.tsx",
  "components/uae/UaeExitSettlement.tsx",
  "components/uae/UaePeriodForm.tsx",
  "components/uae/UaeFields.tsx",
]) {
  const source = fs.readFileSync(path.join(root, file), "utf8"),
    tree = ts.createSourceFile(file, source, 99, true, ts.ScriptKind.TSX);
  function visit(node) {
    const text = ts.isJsxText(node)
      ? node.getText(tree).trim()
      : ts.isJsxAttribute(node) &&
          attrs.has(node.name.getText(tree)) &&
          node.initializer &&
          ts.isStringLiteral(node.initializer)
        ? node.initializer.text
        : "";
    if (/[A-Za-z]{2}/.test(text)) errors.push(`${file}: hardcoded interface text ${text}`);
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(tree) === "t" &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const key = node.arguments[0].text;
      if (key.startsWith("exitManagement.") && !Object.hasOwn(en, key.slice(15)))
        errors.push(`${file}: unknown resource ${key}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `Exit localization passed: ${Object.keys(en).length} keys, ${codes.length} locales, main page and settlement controls scanned.`,
  );
