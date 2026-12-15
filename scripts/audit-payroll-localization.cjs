const fs = require("node:fs");
const path = require("node:path");
const ts = require("../packages/client/node_modules/typescript");
const root = path.resolve(__dirname, "../packages/client/src");
const flatten = (data, prefix = "") =>
  Object.fromEntries(
    Object.entries(data).flatMap(([key, value]) =>
      value && typeof value === "object"
        ? Object.entries(flatten(value, prefix + key + "."))
        : [[prefix + key, value]],
    ),
  );
const locales = Object.fromEntries(
  ["en", "es", "de", "fr", "pt", "hi", "ja", "zh", "ar"].map((code) => [
    code,
    flatten(JSON.parse(fs.readFileSync(path.join(root, `locales/${code}.json`), "utf8"))),
  ]),
);
const findings = [],
  missing = [],
  interpolation = [];
const attrs = new Set([
  "title",
  "description",
  "label",
  "placeholder",
  "aria-label",
  "header",
  "heading",
  "emptyTitle",
  "emptyDescription",
  "hint",
  "message",
  "emptyMessage",
  "subtitle",
  "alt",
  "text",
]);
const human = (text) =>
  /[A-Za-z]{2}/.test(text) && !/^(?:[A-Z\d\W]+|EMP Payroll|EMP Cloud|&[a-z]+;)$/.test(text);
const pluralKey = (key) =>
  ["one", "other", "few", "many", "two", "zero"].some((form) =>
    Object.hasOwn(locales.en, key + "_" + form),
  );
function walk(folder) {
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)],
    );
}
for (const file of walk(root).filter(
  (file) => /\.(tsx|ts)$/.test(file) && !/\.(test|spec)\./.test(file),
)) {
  const source = fs.readFileSync(file, "utf8"),
    tree = ts.createSourceFile(
      file,
      source,
      99,
      true,
      file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  const relative = path.relative(root, file).replaceAll("\\", "/");
  function add(node, kind, text) {
    // These are stable metadata identifiers mapped to translated labels at render time.
    if (
      relative === "components/layout/Sidebar.tsx" ||
      relative === "components/ui/LanguageSwitcher.tsx"
    )
      return;
    // Default business descriptions in request payloads are persisted values, not UI labels.
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (
        ts.isCallExpression(parent) &&
        /^(apiPost|apiPut|api\.(post|put|patch))$/.test(parent.expression.getText(tree))
      )
        return;
    }
    if (human(text))
      findings.push({
        file: relative,
        line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
        kind,
        text,
      });
  }
  function hasCopyTranslation(node) {
    if (
      ts.isCallExpression(node) &&
      /^(payrollText|payrollEnum)$/.test(node.expression.getText(tree))
    )
      return true;
    return Boolean(ts.forEachChild(node, hasCopyTranslation));
  }
  function unsafeContract(node) {
    findings.push({
      file: relative,
      line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
      kind: "translated-control-or-request-contract",
      text: node.getText(tree),
    });
  }
  function renderedText(node) {
    if (!node) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      add(node, "rendered", node.text);
    else if (ts.isTemplateExpression(node))
      add(
        node,
        "rendered-template",
        [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" "),
      );
    else if (ts.isConditionalExpression(node)) {
      renderedText(node.whenTrue);
      renderedText(node.whenFalse);
    } else if (ts.isParenthesizedExpression(node)) renderedText(node.expression);
    else if (
      ts.isBinaryExpression(node) &&
      [
        ts.SyntaxKind.BarBarToken,
        ts.SyntaxKind.QuestionQuestionToken,
        ts.SyntaxKind.AmpersandAmpersandToken,
      ].includes(node.operatorToken.kind)
    )
      renderedText(node.right);
  }
  function visit(node) {
    if (
      ts.isJsxExpression(node) &&
      (!ts.isJsxAttribute(node.parent) || attrs.has(node.parent.name.getText(tree)))
    )
      renderedText(node.expression);
    if (
      ts.isArrayLiteralExpression(node) &&
      node.elements.length === 2 &&
      ts.isCallExpression(node.elements[0]) &&
      /^(payrollText|t)$/.test(node.elements[0].expression.getText(tree))
    )
      renderedText(node.elements[1]);
    if (
      ts.isJsxAttribute(node) &&
      node.initializer &&
      [
        "id",
        "name",
        "type",
        "value",
        "defaultValue",
        "variant",
        "pattern",
        "accept",
        "min",
        "max",
        "step",
        "required",
        "disabled",
        "checked",
        "defaultChecked",
      ].includes(node.name.getText(tree))
    ) {
      const owner = node.parent.parent.tagName?.getText(tree);
      if (
        [
          "Input",
          "SelectField",
          "SearchableSelect",
          "Badge",
          "input",
          "select",
          "textarea",
          "option",
        ].includes(owner) &&
        hasCopyTranslation(node.initializer)
      )
        unsafeContract(node);
    }
    if (
      ts.isCallExpression(node) &&
      /^(apiGet|apiPost|apiPut|apiPatch|apiDelete|api\.(get|post|put|patch|delete)|fetch)$/.test(
        node.expression.getText(tree),
      ) &&
      node.arguments.some(hasCopyTranslation)
    )
      unsafeContract(node);
    if (ts.isJsxText(node)) add(node, "text", node.getText(tree).replace(/\s+/g, " ").trim());
    if (
      ts.isJsxAttribute(node) &&
      attrs.has(node.name.getText(tree)) &&
      node.name.getText(tree) !== "name" &&
      node.initializer &&
      ts.isStringLiteral(node.initializer)
    )
      add(node, "attribute", node.initializer.text);
    if (
      ts.isPropertyAssignment(node) &&
      attrs.has(node.name.getText(tree).replaceAll('"', "")) &&
      ts.isStringLiteral(node.initializer) &&
      file.endsWith("tsx")
    )
      add(node, "property", node.initializer.text);
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(tree),
        arg = node.arguments[0];
      if (
        arg &&
        /^(toast(?:\.(success|error))?|confirm|window.confirm|setError|setSuccess)$/.test(callee)
      )
        renderedText(arg);
      if (
        arg &&
        ts.isStringLiteral(arg) &&
        /^(t|i18n.t)$/.test(callee) &&
        arg.text.includes(".") &&
        !Object.hasOwn(locales.en, arg.text) &&
        !pluralKey(arg.text)
      )
        missing.push({
          file: relative,
          line: tree.getLineAndCharacterOfPosition(arg.getStart(tree)).line + 1,
          key: arg.text,
        });
      if (
        callee === "payrollText" &&
        arg &&
        ts.isStringLiteral(arg) &&
        !Object.hasOwn(locales.en, "payrollCopy." + arg.text)
      )
        missing.push({ file: relative, key: "payrollCopy." + arg.text });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
for (const [code, resource] of Object.entries(locales))
  for (const [key, value] of Object.entries(locales.en)) {
    if (typeof value !== "string") continue;
    if (!Object.hasOwn(resource, key)) missing.push({ language: code, key });
    else if (
      !/_(one|two|zero)$/.test(key) &&
      (value.match(/{{[^{}]+}}/g) || []).sort().join("|") !==
        (String(resource[key]).match(/{{[^{}]+}}/g) || []).sort().join("|")
    )
      interpolation.push({ language: code, key });
  }
const report = { findings, missing, interpolation };
if (findings.length || missing.length || interpolation.length) process.exitCode = 1;
fs.writeFileSync(
  path.resolve(__dirname, "../payroll-localization-audit.json"),
  JSON.stringify(report, null, 2),
);
const counts = {};
for (const finding of findings) counts[finding.file] = (counts[finding.file] || 0) + 1;
console.log(
  JSON.stringify(
    {
      hardcoded: findings.length,
      missing: missing.length,
      interpolation: interpolation.length,
      files: Object.entries(counts).sort((a, b) => b[1] - a[1]),
    },
    null,
    2,
  ),
);
