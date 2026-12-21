const { localDate } = require('./data');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const subtitle = r => [r.info, 'USD', 'UTC+7', 'Exported ' + localDate(new Date())].filter(Boolean).join('   •   ');
const sum = (rows, i) => rows.reduce((n, row) => n + Math.round(row[i] * 100), 0) / 100;

async function workbook(r) {
  const Excel = require('exceljs');
  const book = new Excel.Workbook();
  book.creator = 'FreshShoe';
  const sheet = book.addWorksheet(r.title, { views: [{ state: 'frozen', ySplit: 3, showGridLines: false }] });
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  r.widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  for (const [index, value] of ['FreshShoe   /   ' + r.title, subtitle(r)].entries()) {
    const row = sheet.addRow([value]);
    sheet.mergeCells(row.number, 1, row.number, r.headers.length);
    row.height = index ? 30 : 34;
    const cell = row.getCell(1);
    cell.fill = fill(index ? 'FFEDEAE3' : 'FF203C33');
    cell.font = { name: 'Calibri', size: index ? 10 : 16, bold: !index, color: { argb: index ? 'FF303830' : 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', indent: 1, wrapText: true };
  }
  const header = sheet.addRow(r.headers);
  header.height = 24;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill('FF333333');
    cell.alignment = { vertical: 'middle', indent: 1 };
  });
  function add(values, total = false) {
    const row = sheet.addRow(values);
    row.height = 22;
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const i = col - 1;
      const low = i === r.stock && values[i] <= 5;
      cell.fill = fill(low ? 'FFFFDAD4' : total ? 'FFD8EBDF' : row.number % 2 ? 'FFF4F3EF' : 'FFFFFFFF');
      cell.font = { name: 'Calibri', size: 11, bold: total || low };
      cell.alignment = { vertical: 'middle', wrapText: true };
      if (typeof values[i] === 'string') {
        row.height = Math.max(row.height, 16 * Math.ceil(values[i].length / (r.widths[i] - 3)));
      }
      if (r.money?.includes(i)) cell.numFmt = '"$"#,##0.00;[Red]("$"#,##0.00);"$0.00"';
      if (i === r.percent) cell.numFmt = '0.00%';
    });
  }
  for (const row of r.rows) add(row);
  const end = sheet.rowCount;
  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: end, column: r.headers.length } };
  if (r.totals && r.rows.length) add(r.headers.map((_, i) => {
    if (!i) return 'Total';
    const col = sheet.getColumn(i + 1).letter;
    return { formula: 'SUBTOTAL(109,' + col + '4:' + col + end + ')', result: sum(r.rows, i) };
  }), true);
  if (!r.rows.length) sheet.addRow(['No results']);
  return book.xlsx.writeBuffer();
}

function pdf(r) {
  const PDFDocument = require('pdfkit');
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: r.title, Author: 'FreshShoe' } });
  doc.registerFont('regular', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'));
  doc.registerFont('bold', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'));
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    doc.on('data', buffer => chunks.push(buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const x = 36;
  const width = doc.page.width - 2 * x;
  const bottom = doc.page.height - 52;
  const totalWidth = r.widths.reduce((a, b) => a + b);
  const widths = r.widths.map(w => w * width / totalWidth);
  let y, page = 0;
  function text(value, left, top, size, bold = false, color = '#222222', options = {}) {
    doc.font(bold ? 'bold' : 'regular').fontSize(size).fillColor(color)
      .text(String(value), left, top, { width, ...options });
  }
  function row(values, style) {
    const dark = style === 'header';
    const bold = dark || style === 'total';
    const size = dark ? 8 : 9;
    doc.font(bold ? 'bold' : 'regular').fontSize(size);
    const height = Math.max(26, ...values.map((v, i) =>
      doc.heightOfString(String(v), { width: widths[i] - 12 }) + 14));
    if (y + height > bottom) startPage();
    doc.rect(x, y, width, height).fill(dark ? '#203c33' : bold ? '#d9eadf' : style ? '#f2f1ec' : '#ffffff');
    let left = x;
    values.forEach((v, i) => {
      text(v, left + 6, y + 7, size, bold, dark ? '#ffffff' : '#222222',
        { width: widths[i] - 12, align: i ? 'right' : 'left' });
      left += widths[i];
    });
    y += height;
  }
  function startPage() {
    if (page++) doc.addPage();
    text('FreshShoe', x, 32, 14, true, '#203c33');
    text('Page ' + page, x, bottom + 18, 9, false, '#555555', { align: 'right' });
    text(r.title, x, 62, 19, true);
    text(subtitle(r), x, doc.y + 6, 9, false, '#555555');
    if (r.address && page === 1) text(r.address, x, doc.y + 12, 10);
    y = doc.y + 16;
    row(r.headers, 'header');
  }
  startPage();
  r.rows.forEach((values, n) => row(values.map((v, i) => r.money.includes(i) ? money.format(v) : v), n % 2));
  if (r.totals) row(r.headers.map((_, i) => !i ? 'Total' : i === 1 ? sum(r.rows, i) : money.format(sum(r.rows, i))), 'total');
  if (r.summary) {
    if (y + 130 > bottom) startPage();
    y += 16;
    for (const [label, value] of r.summary) {
      const bold = label === 'Total';
      text(label, x + width - 220, y, 11, bold, '#203c33', { width: 90 });
      text(money.format(value || 0), x, y, 11, bold, '#203c33', { align: 'right' });
      y += 24;
    }
  }
  doc.end();
  return result;
}

module.exports = { workbook, pdf };
