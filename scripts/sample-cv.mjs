// Builds a small, valid PDF with a selectable text layer: a fictitious CV for
// testing. No real person's data.

const escape = (text) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Latin-1 bytes, so accented Spanish text renders with the standard font. */
const latin1 = (text) => Buffer.from(text, 'latin1');

export function buildSamplePdf(lines) {
  const content = [
    'BT',
    '/F1 11 Tf',
    '14 TL',
    '56 790 Td',
    ...lines.map((line) => `(${escape(line)}) Tj T*`),
    'ET',
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${latin1(content).length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(latin1(pdf).length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = latin1(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return latin1(pdf);
}

/** A data / analytics profile, so most boards have something to match. */
export const SAMPLE_CV_LINES = [
  'Lucía Prueba Selenios',
  'Analista de datos - Buenos Aires, Argentina',
  'lucia.prueba@example.com | +54 9 11 5555 0000',
  '',
  'PERFIL',
  'Analista de datos con 5 años de experiencia en SQL, Python y Power BI.',
  'Experiencia en análisis de ventas, reportes financieros y tableros para',
  'áreas comerciales y de operaciones. Inglés avanzado.',
  '',
  'EXPERIENCIA',
  '2022 - actualidad  Analista de datos Sr. - Empresa de pagos (fintech)',
  '  Modelado de datos en BigQuery, dashboards en Looker y Power BI,',
  '  automatización de reportes con Python y Airflow.',
  '2019 - 2022  Analista de datos - Retail',
  '  Consultas SQL, análisis de cohortes y pronóstico de demanda.',
  '',
  'EDUCACIÓN',
  'Licenciatura en Economía - Universidad de Buenos Aires (2018)',
  '',
  'HABILIDADES',
  'SQL, Python, pandas, Power BI, Looker, BigQuery, Excel avanzado, Git.',
];
