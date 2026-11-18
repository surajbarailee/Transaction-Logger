function firstAppendRow(sheet, rowCount) {
  const firstRow = sheet.getLastRow() + 1;
  const missingRows = firstRow + rowCount - 1 - sheet.getMaxRows();
  if (missingRows > 0) {
    sheet.insertRowsAfter(sheet.getMaxRows(), missingRows);
  }
  return firstRow;
}

function textsBelowHeader(sheet, column) {
  const rowCount = Math.max(sheet.getLastRow() - 1, 0);
  if (rowCount === 0) {
    return [];
  }
  return sheet.getRange(2, column, rowCount, 1).getValues().map(([value]) => String(value));
}
