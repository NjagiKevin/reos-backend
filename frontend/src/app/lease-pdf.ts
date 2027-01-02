import type { Row } from '../lib/lease-register';
export async function agreementPdf(lease: Row, fields: Record<string, string>) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const details = JSON.parse(String(lease.details));
  let y = 0;
  const header = () => {
    doc.setFont('helvetica', 'bold').setTextColor('#16584d').setFontSize(10);
    doc.text(String(details.manager).slice(0, 58), 46, 42);
    doc.text('LEASE  /  ' + lease.id.slice(0, 8).toUpperCase(), 548, 42, { align: 'right' });
    doc.setDrawColor('#abc5bc').line(46, 53, 548, 53);
    y = 84;
  };
  function room(space: number) {
    if (y + space > 780) {
      doc.addPage();
      header();
    }
  }
  header();
  doc.setFont('times', 'bold').setFontSize(28).text('Lease agreement', 46, y);
  y += 34;
  for (const [key, value] of Object.entries(fields)) {
    const lines = doc.setFont('helvetica', 'normal').setFontSize(11).splitTextToSize(value, 360);
    room(lines.length * 15 + 10);
    doc.setTextColor('#477669').text(key, 46, y);
    doc.setTextColor('#152c26').text(lines, 182, y, { lineHeightFactor: 1.36 });
    y += lines.length * 15 + 9;
  }
  room(60);
  doc.setDrawColor('#abc5bc').line(46, y, 548, y);
  y += 25;
  const lines: string[] = doc
    .setFont('times', 'normal')
    .setFontSize(12)
    .splitTextToSize(String(lease.terms), 502);
  for (const line of lines) {
    room(18);
    doc.setFont('times', 'normal').setFontSize(12).setTextColor('#152c26').text(line, 46, y);
    y += 17;
  }
  room(96);
  y += 60;
  doc.line(46, y, 265, y).line(316, y, 548, y);
  doc
    .setFont('helvetica', 'normal')
    .setFontSize(10)
    .text('Tenant signature and date', 46, y + 15)
    .text('Landlord or representative and date', 316, y + 15);
  const count = doc.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    doc.setPage(i);
    doc.setFontSize(9).text(i + ' / ' + count, 548, 810, { align: 'right' });
  }
  doc.save('Lease-' + lease.id.slice(0, 8) + '.pdf');
}
