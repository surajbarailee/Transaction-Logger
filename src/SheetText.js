const FORMULA_START = /^[=+\-@]/;

function plainText(value) {
  return FORMULA_START.test(value) ? "'" + value : value;
}
