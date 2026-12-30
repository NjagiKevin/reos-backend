type Row = { id: string; [key: string]: string | number };
type Cell = string | number;
type Sheet = {
  name: string;
  headers: string[];
  rows: Cell[][];
  amounts: number[];
  total?: boolean;
};
export type Statement = {
  property: string;
  organization: string;
  period: string;
  start: string;
  end: string;
  rate: number;
  income: number;
  expenses: number;
  fee: number;
  net: number;
  months: Cell[][];
  payments: Row[];
  costs: Row[];
  vouchers: Row[];
  invoices: Row[];
  history: Row[];
  units: Row[];
  tenants: Row[];
  jobs: Row[];
};
function schedules(p: Statement): Sheet[] {
  const resident = (id: Cell) => p.tenants.find((t) => t.id === id);
  const unit = (id?: Cell) => p.units.find((u) => u.id === id)?.name || '';
  const dollars = (n: Cell) => Number(n) / 100;
  const summary = (rows: Row[], key: string) =>
    Array.from(new Set(rows.map((r) => r[key]))).map((value) => {
      const group = rows.filter((r) => r[key] === value);
      return [value, group.length, group.reduce((s, r) => s + Number(r.amount), 0) / 100];
    });
  const invoices = p.invoices
    .filter((i) => String(i.due).slice(0, 7) <= p.end)
    .map((i) => {
      const tenant = resident(i.tenant_id);
      const paid = p.history
        .filter((r) => r.invoice_id === i.id && String(r.date).slice(0, 7) <= p.end)
        .reduce((s, r) => s + Number(r.amount), 0);
      const due = Number(i.amount) - paid;
      return [
        i.id,
        unit(tenant?.unit_id),
        tenant?.name || '',
        i.due,
        i.description,
        dollars(i.amount),
        paid / 100,
        due / 100,
        due === 0 ? 'Paid' : paid ? 'Partial' : 'Open',
      ];
    });
  return [
    {
      name: 'Owner statement',
      headers: ['Cash basis · USD', 'Amount', 'Basis'],
      amounts: [1],
      rows: [
        ['Rent received', p.income / 100, 'Payments dated in period'],
        ['Operating expenses', -p.expenses / 100, 'Recorded costs'],
        ['Management fee', -p.fee / 100, p.rate / 100 + '% of receipts at current rate'],
        ['Net owner income', p.net / 100, 'Receipts less expenses and fee'],
      ],
    },
    {
      name: 'Monthly results',
      headers: ['Month', 'Receipts', 'Expenses', 'Fee', 'Owner income'],
      amounts: [1, 2, 3, 4],
      rows: p.months,
      total: true,
    },
    {
      name: 'Receipts',
      headers: ['Date', 'Reference', 'Unit', 'Resident', 'Invoice', 'Method', 'Amount'],
      amounts: [6],
      total: true,
      rows: p.payments.map((r) => {
        const t = resident(p.invoices.find((i) => i.id === r.invoice_id)?.tenant_id || '');
        return [
          r.date,
          r.reference,
          unit(t?.unit_id),
          t?.name || '',
          r.invoice_id,
          r.method,
          dollars(r.amount),
        ];
      }),
    },
    {
      name: 'Payment methods',
      headers: ['Method', 'Receipts', 'Amount'],
      amounts: [2],
      rows: summary(p.payments, 'method'),
      total: true,
    },
    {
      name: 'Expenses',
      headers: [
        'Date',
        'Category',
        'Description',
        'Amount',
        'Voucher',
        'Payee',
        'Method',
        'Reference',
        'Expense type',
      ],
      amounts: [3],
      total: true,
      rows: p.costs.map((r) => [
        r.date,
        r.category,
        r.description,
        dollars(r.amount),
        r.voucher,
        r.payee,
        r.method,
        r.reference,
        r.expense_type || '',
      ]),
    },
    {
      name: 'Expense categories',
      headers: ['Category', 'Entries', 'Amount'],
      amounts: [2],
      total: true,
      rows: summary(p.costs, 'category'),
    },
    {
      name: 'Invoices due in period',
      headers: [
        'Invoice',
        'Unit',
        'Resident',
        'Due',
        'Description',
        'Billed',
        'Paid by end',
        'Balance',
        'Status',
      ],
      amounts: [5, 6, 7],
      total: true,
      rows: invoices.filter((i) => String(i[3]).slice(0, 7) >= p.start),
    },
    {
      name: 'Open at period end',
      headers: [
        'Invoice',
        'Unit',
        'Resident',
        'Due',
        'Description',
        'Billed',
        'Paid by end',
        'Balance',
        'Status',
      ],
      amounts: [5, 6, 7],
      total: true,
      rows: invoices.filter((i) => Number(i[7]) > 0),
    },
    {
      name: 'Payment vouchers',
      headers: [
        'Voucher',
        'Issued',
        'Payee',
        'Category',
        'Purpose',
        'Face value',
        'Status',
        'Paid on',
        'Method',
        'Reference',
        'Prepared by',
        'Closed by',
        'Decision',
        'Reviewer',
        'Reviewed at',
        'Review note',
        'Expense type',
        'Signed by',
        'Signed at',
      ],
      amounts: [5],
      rows: p.vouchers.map((v) => [
        v.id,
        v.date,
        v.payee,
        v.category,
        v.description,
        dollars(v.amount),
        v.status,
        v.paid_on || '',
        v.method || '',
        v.reference || '',
        v.prepared_by,
        v.closed_by || '',
        v.decision || '',
        v.reviewer || '',
        v.reviewed_at || '',
        v.note || '',
        v.expense_type || '',
        v.signer || '',
        v.signed_at || '',
      ]),
    },
    {
      name: 'Current rent roll',
      headers: [
        'Unit',
        'Type',
        'Status now',
        'Monthly rent',
        'Resident',
        'Lease start',
        'Lease end',
      ],
      amounts: [3],
      rows: p.units.map((u) => {
        const t = p.tenants.find((t) => t.unit_id === u.id);
        return [
          u.name,
          u.type,
          u.status,
          dollars(u.rent),
          t?.name || '',
          t?.start || '',
          t?.end || '',
        ];
      }),
    },
    {
      name: 'Maintenance',
      headers: ['Logged', 'Unit', 'Issue', 'Priority', 'Status now'],
      amounts: [],
      rows: p.jobs.map((j) => [j.date, unit(j.unit_id), j.title, j.priority, j.status]),
    },
  ];
}
const green = 'FF184638',
  mint = 'FFE8F3E9';
const format = '"$"#,##0.00;[Red]("$"#,##0.00);"$0.00"';
function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function download(p: Statement, kind: 'xlsx' | 'pdf') {
  const name = 'Lanai-' + p.property.replace(/[^a-z0-9_-]/gi, '_') + '-' + p.start + '-' + p.end;
  const sheets = schedules(p);
  if (kind === 'xlsx') {
    const Excel = await import('exceljs');
    const book = new Excel.Workbook();
    book.creator = p.organization;
    for (const s of sheets) {
      const tab = book.addWorksheet(s.name, {
        views: [{ state: 'frozen', ySplit: 4 }],
        pageSetup: {
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          printTitlesRow: '1:4',
        },
      });
      tab.addRow([p.organization + '  /  ' + p.property]);
      tab.addRow([s.name + '   |   ' + p.period + '   |   USD']);
      tab.addRow([
        'Generated ' +
          new Date().toISOString().slice(0, 10) +
          '   •   Current fee rate ' +
          p.rate / 100 +
          '%',
      ]);
      tab.addRow(s.headers);
      tab.addRows(s.rows);
      for (let i = 1; i <= 3; i++) tab.mergeCells(i, 1, i, s.headers.length);
      tab.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4 + s.rows.length, column: s.headers.length },
      };
      if (s.total && s.rows.length) {
        const row = tab.addRow(['Total']);
        for (const j of s.amounts) {
          const col = tab.getColumn(j + 1).letter;
          row.getCell(j + 1).value = {
            formula: 'SUBTOTAL(9,' + col + '5:' + col + (row.number - 1) + ')',
            result: s.rows.reduce((v, r) => v + Number(r[j]), 0),
          };
        }
      }
      if (s.name === 'Owner statement')
        tab.getCell('B8').value = { formula: 'SUM(B5:B7)', result: p.net / 100 };
      s.headers.forEach((h, j) => {
        const col = tab.getColumn(j + 1);
        col.width = s.rows.reduce(
          (w, r) => Math.max(w, Math.min(54, String(r[j]).length + 4)),
          Math.max(s.headers.length === 3 ? 26 : 17, h.length + 5),
        );
        if (s.amounts.includes(j)) col.numFmt = format;
      });
      tab.eachRow((row, i) => {
        const head = i === 1 || i === 4,
          final = i > 4 && i === tab.rowCount && (s.total || s.name === 'Owner statement');
        row.height =
          i === 1
            ? 34
            : i <= 4
              ? 25
              : Math.max(
                  25,
                  ...(s.rows[i - 5] || []).map(
                    (v, j) => 16 * Math.ceil(String(v).length / (tab.getColumn(j + 1).width! - 3)),
                  ),
                );
        row.eachCell({ includeEmpty: true }, (cell, j) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: head ? green : final ? 'FFD5EAB9' : i % 2 ? 'FFF7FAF7' : mint },
          };
          cell.font = {
            name: 'Calibri',
            size: i === 1 ? 16 : 11,
            bold: i <= 2 || head || final,
            color: { argb: head ? 'FFFFFFFF' : green },
          };
          cell.alignment = {
            vertical: 'middle',
            horizontal: i >= 4 && s.amounts.includes(j - 1) ? 'right' : 'left',
            wrapText: true,
            indent: 1,
          };
        });
      });
    }
    const bytes = await book.xlsx.writeBuffer();
    save(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      name + '.xlsx',
    );
    return;
  }
  await pdf(p.organization, p.property + '  /  ' + p.period, sheets.slice(0, 8), name);
}
async function pdf(org: string, subtitle: string, sheets: Sheet[], name: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = 80;
  for (const s of sheets) {
    if (y > 80 && y + 52 + Math.min(16, Math.max(1, s.rows.length)) * 25 > 540) {
      doc.addPage();
      y = 80;
    }
    doc.setTextColor(24, 70, 56).setFontSize(15).text(s.name, 38, y);
    const values = s.rows.map((r) =>
      r.map((v, i) =>
        s.amounts.includes(i)
          ? Number(v).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
          : String(v),
      ),
    );
    autoTable(doc, {
      startY: y + 10,
      margin: { top: 75, bottom: 43, left: 38, right: 38 },
      head: [s.headers],
      body: values.length ? values : [['No records']],
      styles: { fontSize: 9, cellPadding: 7 },
      headStyles: { fillColor: [24, 70, 56] },
      alternateRowStyles: { fillColor: [241, 247, 241] },
      rowPageBreak: 'avoid',
      columnStyles: Object.fromEntries(s.amounts.map((i) => [i, { halign: 'right' }])),
    });
    y = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 34;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFillColor(24, 70, 56).rect(0, 0, 842, 55, 'F');
    doc
      .setTextColor(255, 255, 255)
      .setFontSize(org.length > 70 ? 10 : 15)
      .text(org, 38, 23, { maxWidth: 750 });
    doc.setFontSize(10).text(subtitle, 38, 42, { maxWidth: 750 });
    doc
      .setTextColor(24, 70, 56)
      .text('Lanai   /   USD     ' + new Date().toISOString().slice(0, 10), 38, 572);
    doc.text(i + ' / ' + n, 803, 572, { align: 'right' });
  }
  doc.save(name + '.pdf');
}
export function invoicePdf(org: string, property: string, row: Row) {
  return pdf(
    org,
    property + ' / Invoice ' + row.id,
    [
      {
        name: String(row.tenant),
        headers: ['Description', 'Due', 'Amount', 'Paid', 'Balance'],
        amounts: [2, 3, 4],
        rows: [
          [
            row.description,
            row.due,
            Number(row.amount) / 100,
            Number(row.paid) / 100,
            Number(row.balance) / 100,
          ],
        ],
      },
    ],
    row.id,
  );
}

export async function voucherPdf(org: string, property: string, v: Row) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ format: 'a4', unit: 'pt' });
  doc.setFillColor(24, 70, 56).rect(0, 0, 596, 120, 'F');
  doc.setTextColor(255, 255, 255).setFontSize(12).text('Lanai    /    PAYMENT VOUCHER', 40, 40);
  doc.setFontSize(25).text(v.id, 40, 85);
  doc.setFontSize(16).text(String(v.status).toUpperCase(), 554, 84, { align: 'right' });
  doc
    .setTextColor(24, 70, 56)
    .setFontSize(24)
    .text(
      (Number(v.amount) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) +
        ' USD',
      40,
      170,
    );
  let y = 210;
  const fields = [
    ['Organization', org],
    ['Property', property],
    ['Issued', v.date],
    ['Payee', v.payee],
    ['Category', v.category],
    ['Expense type', v.expense_type || '-'],
    ['Purpose', v.description],
    ['Prepared by', v.prepared_by],
  ];
  if (v.reviewer)
    fields.push(
      [String(v.decision) + ' by', v.reviewer],
      ['Reviewed', v.reviewed_at],
      ['Review note', v.note || '-'],
    );
  if (v.status === 'Paid')
    fields.push(
      ['Payment date', v.paid_on],
      ['Method', v.method],
      ['Reference', v.reference],
      ['Recorded by', v.closed_by],
    );
  if (v.status === 'Cancelled')
    fields.push(['Cancelled by', v.closed_by], ['Cancelled on', String(v.closed_at).slice(0, 10)]);
  function next() {
    doc.addPage();
    doc.setFontSize(14).text(v.id + '   /   ' + v.status, 40, 42);
    y = 85;
  }
  for (const [label, value] of fields) {
    doc.setFontSize(11);
    const lines = doc.splitTextToSize(String(value), 348);
    const h = 15 + lines.length * 14;
    if (y + h > 785) next();
    doc.setDrawColor(205, 222, 212).line(40, y - 16, 553, y - 16);
    doc.setTextColor(76, 101, 88).text(String(label), 40, y);
    doc.setTextColor(22, 59, 45).text(lines, 190, y);
    y += h;
  }
  if (v.signer || !['Rejected', 'Cancelled'].includes(String(v.status))) {
    if (y > 683) next();
    if (v.signer) {
      const strokes: [number, number][][] = JSON.parse(String(v.ink || '[]'));
      doc.setDrawColor(24, 70, 56).setLineWidth(1.25);
      for (const stroke of strokes) {
        for (let i = 1; i < stroke.length; i++) {
          const [x1, y1] = stroke[i - 1],
            [x2, y2] = stroke[i];
          doc.line(42 + x1 * 0.4, y + y1 * 0.4, 42 + x2 * 0.4, y + y2 * 0.4);
        }
      }
      if (!strokes.length) {
        doc.setFont('times', 'italic').setFontSize(20);
        const name = String(v.signer);
        doc
          .setFontSize(Math.min(20, (20 * 218) / Math.max(1, doc.getTextWidth(name))))
          .text(name, 41, y + 34);
        doc.setFont('helvetica', 'normal');
      }
      doc
        .setFontSize(9)
        .text('Signed electronically by ' + v.signer, 40, y + 81, { maxWidth: 500 });
      doc.setDrawColor(205, 222, 212).setLineWidth(0.5);
    }
    doc.line(40, y + 48, 265, y + 48).line(315, y + 48, 553, y + 48);
    doc
      .setFontSize(10)
      .text(
        v.signer
          ? 'Owner signature / ' + String(v.signed_at).slice(0, 19).replace('T', ' ') + ' UTC'
          : 'Authorized by / date',
        40,
        y + 66,
      )
      .text('Received by / date', 315, y + 66);
  }
  doc
    .setFontSize(10)
    .text(
      v.status === 'Paid'
        ? 'Expense recorded. Retain the supplier receipt with this voucher.'
        : 'No expense recorded. This voucher is not proof of payment.',
      40,
      802,
    );
  doc.save(v.id + '.pdf');
}
