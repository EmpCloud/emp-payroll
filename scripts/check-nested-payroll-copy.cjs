const fs = require("fs"),
  path = require("path"),
  ts = require("../packages/client/node_modules/typescript");
function files(d) {
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
}
for (const f of files("packages/client/src").filter(
  (f) => /\.(ts|tsx)$/.test(f) && !f.includes(".test."),
)) {
  const tree = ts.createSourceFile(
    f,
    fs.readFileSync(f, "utf8"),
    99,
    true,
    f.endsWith("tsx") ? 4 : 3,
  );
  function visit(n) {
    if (ts.isCallExpression(n) && n.expression.getText(tree) === "payrollText" && n.arguments[1]) {
      function inner(x) {
        if (ts.isCallExpression(x) && x.expression.getText(tree) === "payrollText") return;
        if (
          (ts.isStringLiteral(x) ||
            ts.isTemplateExpression(x) ||
            ts.isNoSubstitutionTemplateLiteral(x)) &&
          /[A-Za-z]{2}/.test(x.text || x.getText(tree))
        )
          console.log(
            f +
              ":" +
              (tree.getLineAndCharacterOfPosition(x.getStart(tree)).line + 1) +
              " " +
              x.getText(tree).slice(0, 200),
          );
        ts.forEachChild(x, inner);
      }
      inner(n.arguments[1]);
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
}
