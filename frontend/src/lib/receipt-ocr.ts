export type Scan = { kind: string; data: string; ocr: string; confidence?: number };
export type Fields = Record<string, string>;

function readDate(value: string) {
  const m = value.match(/\b(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (!m) return '';
  const [year, month, day] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const date = [
    year.length === 2 ? '20' + year : year,
    month.padStart(2, '0'),
    day.padStart(2, '0'),
  ].join('-');
  return !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date)
    ? date
    : '';
}
export function readFields(text: string, cheque: boolean): Fields {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const field = (re: RegExp) =>
    lines
      .find((l) => re.test(l))
      ?.replace(re, '')
      .replace(/^[\s:#.-]+/, '')
      .trim() || '';
  const number = (s: string) => s.match(/[A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*/i)?.[0] || '';
  const amount = (
    field(/^(?:amount(?!\s+in\s+words)|total|sum paid|usd|ksh|kes|\$)/i).match(
      /\d[\d,]*(?:\.\d{1,2})?/,
    )?.[0] || ''
  ).replaceAll(',', '');
  const date = readDate(field(/^(?:cheque\s+)?date/i) || text);
  if (cheque)
    return {
      number:
        number(field(/^(?:cheque|check|chq)(?:\s*(?:number|no\.?))?/i)) ||
        lines.find((l) => /^\d{6,8}$/.test(l)) ||
        '',
      bank: field(/^bank(?: name)?\b/i) || lines.find((l) => /\bbank\b/i.test(l)) || '',
      branch: field(/^branch\b/i),
      account: number(field(/^(?:account|a\/c|acct)(?:\s*(?:no\.?|number))?/i)),
      drawer: field(/^(?:drawer|account holder|from)\b/i),
      payee: field(/^(?:payee|pay(?: to(?: the order of)?)?)\b/i),
      words: field(/^(?:amount in words|in words|the sum of|words)\b/i),
      amount,
      date,
    };
  const method = /cheque|check\b/i.test(text)
    ? 'Cheque'
    : /mobile money|m-?pesa/i.test(text)
      ? 'Mobile money'
      : /bank transfer/i.test(text)
        ? 'Bank transfer'
        : /\bcash\b/i.test(text)
          ? 'Cash'
          : '';
  return {
    receipt: number(field(/^(?:receipt|rcpt|serial)(?:\s*(?:number|no\.?))?/i) || field(/^no\.?/i)),
    tenant: field(/^(?:received from|tenant|resident|payer|name)\b/i),
    unit: field(/^(?:unit|house|apartment|flat)(?:\s*no\.?)?\b/i),
    reference: field(/^(?:payment reference|reference|ref)\b/i),
    date,
    amount,
    method,
  };
}

export function wordsAmount(words: string) {
  const numbers =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
      ' ',
    );
  const tens = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  let total = 0,
    part = 0,
    seen = false;
  for (const token of words.toLowerCase().split(/[\s,-]+/)) {
    if (!token || ['and', 'only', 'usd', 'kes', 'shillings', 'dollars'].includes(token)) continue;
    if (numbers.includes(token)) part += numbers.indexOf(token);
    else if (tens.includes(token)) part += tens.indexOf(token) * 10;
    else if (token === 'hundred') part *= 100;
    else if (token === 'thousand' || token === 'million') {
      total += part * (token === 'million' ? 1e6 : 1000);
      part = 0;
    } else if (/^\d{1,2}\/100$/.test(token)) part += Number(token.split('/')[0]) / 100;
    else return null;
    seen = true;
  }
  return seen ? total + part : null;
}

export async function readPhoto(file: File, kind: string): Promise<Scan> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Choose a JPEG, PNG or WebP photo.');
  if (file.size > 2775000) throw Error('This photo exceeds 2.7 MB. Choose a smaller copy.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('Could not read the photo'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
  if (data.length > 3700000) throw Error('This photo exceeds 2.7 MB. Choose a smaller copy.');
  const result: Scan = { kind, data, ocr: '' };
  if (!['Receipt', 'Cheque'].includes(kind)) return result;
  const base = location.origin + '/ocr';
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      workerPath: base + '/worker.min.js',
      corePath: base,
      langPath: base,
      workerBlobURL: false,
      cacheMethod: 'none',
    });
    try {
      const { data } = await worker.recognize(canvas);
      result.ocr = data.text.slice(0, 6000);
      result.confidence = Math.round(data.confidence);
    } finally {
      await worker.terminate();
    }
  } catch {
    /* Keep the original available for manual verification. */
  }
  return result;
}
