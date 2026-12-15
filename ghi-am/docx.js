/* Tạo tệp Word (.docx) biên bản họp, không cần thư viện ngoài. */
(function (g) {
  'use strict';
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  // Zip "store" (không nén) — Word đọc được bình thường.
  function zip(files) {
    const parts = [], central = []; let off = 0;
    for (const [name, text] of files) {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    }
    const csize = central.reduce((s, a) => s + a.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const FONT = 'Times New Roman';

  // run: {t, b, i, u, sz, red}
  function run(r) {
    const p = [`<w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}" w:eastAsia="${FONT}"/>`];
    if (r.b) p.push('<w:b/>'); if (r.i) p.push('<w:i/>'); if (r.u) p.push('<w:u w:val="single"/>');
    if (r.red) p.push('<w:color w:val="FF0000"/>');
    const sz = (r.sz || 14) * 2; p.push(`<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`);
    return `<w:r><w:rPr>${p.join('')}</w:rPr><w:t xml:space="preserve">${esc(r.t)}</w:t></w:r>`;
  }
  // Văn bản có thể chứa {{do:…}} để bôi đỏ.
  function runs(text, base) {
    const out = []; const re = /\{\{do:(.*?)\}\}/g; let m, last = 0; text = String(text ?? '');
    while ((m = re.exec(text))) { if (m.index > last) out.push(run({ ...base, t: text.slice(last, m.index) })); out.push(run({ ...base, t: m[1], red: true })); last = re.lastIndex; }
    if (last < text.length) out.push(run({ ...base, t: text.slice(last) }));
    return out.join('');
  }
  // o: {align:'left'|'center'|'right'|'both', first(cm), before, after(pt), line(pt exact), b,i,u,sz, border}
  function para(text, o = {}) {
    const pp = [];
    if (o.border) pp.push('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>');
    pp.push(`<w:spacing w:before="${(o.before || 0) * 20}" w:after="${(o.after ?? 0) * 20}"${o.line ? ` w:line="${o.line * 20}" w:lineRule="exact"` : ''}/>`);
    if (o.first || o.left || o.right) pp.push(`<w:ind${o.left ? ` w:left="${Math.round(o.left * 567)}"` : ''}${o.right ? ` w:right="${Math.round(o.right * 567)}"` : ''}${o.first ? ` w:firstLine="${Math.round(o.first * 567)}"` : ''}/>`);
    pp.push(`<w:jc w:val="${o.align || 'left'}"/>`);
    return `<w:p><w:pPr>${pp.join('')}</w:pPr>${runs(text, o)}</w:p>`;
  }
  function cell(w, inner) { return `<w:tc><w:tcPr><w:tcW w:w="${Math.round(w * 567)}" w:type="dxa"/></w:tcPr>${inner || para('')}</w:tc>`; }
  function table(widths, cells) {
    const grid = widths.map(w => `<w:gridCol w:w="${Math.round(w * 567)}"/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${Math.round(widths.reduce((a, b) => a + b, 0) * 567)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
      `<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>` +
      `<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>` +
      `<w:tr>${cells.map((c, i) => cell(widths[i], c)).join('')}</w:tr></w:tbl>`;
  }

  const L = 8.0, R = 8.5; // cột trái/phải (cm), vùng chữ 16,5 cm
  const body = t => para(t, { align: 'both', first: 1, line: 18, after: 6 });
  const bold = t => para(t, { align: 'both', first: 1, line: 18, after: 6, b: true });
  const or = (v, d = '{{do:…}}') => (v && String(v).trim()) ? String(v).trim() : d;
  const dot = v => { const t = or(v); return /[.…!?:;]$/.test(t) || t.endsWith('}}') ? t : t + '.'; };

  function build(d) {
    const x = [];
    const left = para(or(d.capTren), { align: 'center' }) + para(or(d.coQuan), { align: 'center', b: true }) +
      para('*', { align: 'center' }) + para(`Số ${d.so ? d.so : '     '}-BB/ĐU`, { align: 'center' });
    const right = para('ĐẢNG CỘNG SẢN VIỆT NAM', { align: 'center', b: true, sz: 15, border: true, left: 0.6, right: 0.6 }) +
      para('', { align: 'center', sz: 6 }) +
      para(`${or(d.diaDanh)}, ngày ${or(d.ngayD, '    ')} tháng ${or(d.ngayM, '    ')} năm ${or(d.ngayY, '      ')}`, { align: 'center', i: true });
    x.push(table([L, R], [left, right]));
    x.push(para('', { after: 6 }));
    x.push(para('BIÊN BẢN', { align: 'center', b: true, sz: 15, before: 6 }));
    for (const line of String(or(d.tenHN)).split('\n')) x.push(para(line, { align: 'center', b: true }));
    x.push(para('-----', { align: 'center', after: 6 }));

    x.push(bold('I- THỜI GIAN, ĐỊA ĐIỂM'));
    x.push(body(`Thời gian: bắt đầu ${or(d.batDau)}, ngày ${dot(d.ngayFull)}`));
    x.push(body(`Địa điểm: ${dot(d.diaDiem)}`));
    x.push(bold('II- THÀNH PHẦN'));
    for (const line of String(or(d.thanhPhan)).split('\n')) x.push(body(line));
    x.push(body(`Chủ trì: ${dot(d.chuTri)}`));
    x.push(body(`Thư ký: ${dot(d.thuKy)}`));
    x.push(bold('III- NỘI DUNG'));
    for (const line of String(or(d.noiDung)).split('\n')) if (line.trim()) x.push(body(line.trim()));
    x.push(bold('IV- KẾT LUẬN CỦA CHỦ TRÌ'));
    for (const line of String(or(d.ketLuan)).split('\n')) if (line.trim()) x.push(body(line.trim()));
    if (d.bieuQuyet && d.bieuQuyet.trim()) {
      x.push(bold('V- BIỂU QUYẾT'));
      for (const line of d.bieuQuyet.split('\n')) if (line.trim()) x.push(body(line.trim()));
    }
    x.push(body(`Hội nghị kết thúc lúc ${or(d.ketThuc)} cùng ngày./.`));
    x.push(para('', { after: 6 }));
    const ky = (cv, ten) => para(cv, { align: 'center', b: true }) + [1, 2, 3, 4, 5].map(() => para('')).join('') + para(or(ten), { align: 'center', b: true });
    x.push(table([L, R], [ky('NGƯỜI GHI BIÊN BẢN', d.nguoiGhi), ky('CHỦ TRÌ HỘI NGHỊ', d.nguoiChuTri)]));

    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${x.join('')}` +
      `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}" w:eastAsia="${FONT}"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    const drels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
    return zip([['[Content_Types].xml', ct], ['_rels/.rels', rels], ['word/document.xml', doc], ['word/_rels/document.xml.rels', drels], ['word/styles.xml', styles]]);
  }
  g.BienBanDocx = { build };
})(typeof self !== 'undefined' ? self : globalThis);
