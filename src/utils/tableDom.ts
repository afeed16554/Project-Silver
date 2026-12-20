export interface ActiveTableContext {
  table: HTMLTableElement;
  cell: HTMLTableCellElement;
  row: HTMLTableRowElement;
  rowIndex: number;
  colIndex: number;
  rowCount: number;
  colCount: number;
  isHeaderRow: boolean;
}

export function findEnclosingTableCell(node: Node | null): ActiveTableContext | null {
  let curr: Node | null = node;
  let cell: HTMLTableCellElement | null = null;
  while (curr) {
    if (curr instanceof HTMLElement) {
      if (curr.tagName === 'TD' || curr.tagName === 'TH') {
        cell = curr as HTMLTableCellElement;
        break;
      }
      if (curr.classList.contains('editor-sheet')) break;
    }
    curr = curr.parentNode;
  }
  if (!cell) return null;
  const row = cell.closest('tr') as HTMLTableRowElement | null;
  const table = cell.closest('table') as HTMLTableElement | null;
  if (!row || !table) return null;
  const allRows = Array.from(table.rows);
  const rowIndex = allRows.indexOf(row);
  const colIndex = Array.from(row.cells).indexOf(cell);
  const colCount = Math.max(1, ...allRows.map((r) => r.cells.length));
  const isHeaderRow = row.parentElement?.tagName === 'THEAD' || cell.tagName === 'TH';
  return {
    table,
    cell,
    row,
    rowIndex,
    colIndex,
    rowCount: allRows.length,
    colCount,
    isHeaderRow,
  };
}

export function addTableRow(ctx: ActiveTableContext, position: 'above' | 'below'): HTMLTableRowElement {
  const { table, row, colCount } = ctx;
  const isInHead = row.parentElement?.tagName === 'THEAD';
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.innerHTML = '<br/>';
    newRow.appendChild(td);
  }
  if (isInHead && position === 'below') {
    const tbody = table.tBodies[0] ?? table.createTBody();
    tbody.insertBefore(newRow, tbody.firstChild);
  } else if (position === 'above') {
    row.parentElement?.insertBefore(newRow, row);
  } else {
    row.parentElement?.insertBefore(newRow, row.nextSibling);
  }
  return newRow;
}

export function deleteTableRow(ctx: ActiveTableContext): void {
  const { table, row } = ctx;
  if (table.rows.length <= 1) {
    table.remove();
    return;
  }
  row.remove();
}

export function addTableColumn(ctx: ActiveTableContext, position: 'left' | 'right'): void {
  const { table, colIndex } = ctx;
  const insertAt = position === 'left' ? colIndex : colIndex + 1;
  Array.from(table.rows).forEach((r) => {
    const isHeader = r.parentElement?.tagName === 'THEAD' || r.cells[0]?.tagName === 'TH';
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.innerHTML = isHeader ? `Col ${insertAt + 1}` : '<br/>';
    const refCell = r.cells[insertAt] ?? null;
    r.insertBefore(newCell, refCell);
  });
}

export function deleteTableColumn(ctx: ActiveTableContext): void {
  const { table, colIndex, colCount } = ctx;
  if (colCount <= 1) {
    table.remove();
    return;
  }
  Array.from(table.rows).forEach((r) => {
    const target = r.cells[colIndex];
    if (target) target.remove();
  });
}

export function toggleTableHeaderRow(ctx: ActiveTableContext): void {
  const { table } = ctx;
  const firstRow = table.rows[0];
  if (!firstRow) return;
  const hasHeader = table.tHead !== null && table.tHead.rows.length > 0;
  if (hasHeader) {
    const tbody = table.tBodies[0] ?? table.createTBody();
    const row = table.tHead!.rows[0];
    Array.from(row.cells).forEach((th) => {
      const td = document.createElement('td');
      td.innerHTML = th.innerHTML;
      th.replaceWith(td);
    });
    tbody.insertBefore(row, tbody.firstChild);
    if (table.tHead!.rows.length === 0) table.tHead!.remove();
  } else {
    const thead = table.createTHead();
    Array.from(firstRow.cells).forEach((td) => {
      const th = document.createElement('th');
      th.innerHTML = td.innerHTML;
      td.replaceWith(th);
    });
    thead.appendChild(firstRow);
  }
}

export function deleteTable(ctx: ActiveTableContext): void {
  ctx.table.remove();
}
