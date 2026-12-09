// A small, dependency-free writer for a text-only public academic CV.
// Standard PDF fonts keep the exported document portable and searchable.
export function createCV(profile, publications) {
  const pages = [];
  let lines = [];
  let pageLinks = [];
  let cursor = 788;
  const clean = text => text.replace(/[—–]/g, '-').replace(/·/g, '|').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e]/g, '');
  const escape = text => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const escapePattern = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function newPage() {
    if (lines.length) pages.push({ stream: lines.join('\n'), links: pageLinks });
    lines = [];
    pageLinks = [];
    cursor = 788;
  }
  function wrap(text, size, emphasis = '') {
    text = clean(text);
    const max = Math.floor(490 / (size * .51));
    const rows = [];
    let row = '';
    const words = emphasis
      ? text.match(new RegExp(escapePattern(clean(emphasis)) + '\\*?|\\S+', 'g')) || []
      : text.split(/\s+/);
    for (const word of words) {
      if ((row + ' ' + word).length > max && row) { rows.push(row); row = word; }
      else row += (row ? ' ' : '') + word;
    }
    if (row) rows.push(row);
    return rows;
  }
  function write(text, size = 10, bold = false, color = '0.22 0.27 0.34', emphasis = '') {
    const name = clean(emphasis);
    for (const row of wrap(text, size, name)) {
      if (cursor < 58) newPage();
      const parts = name ? row.split(new RegExp('(' + escapePattern(name) + '\\*?)', 'g')) : [row];
      const runs = parts.filter(Boolean).map(part => {
        const font = bold || part === name || part === name + '*' ? 'F2' : 'F1';
        return `/${font} ${size} Tf (${escape(part)}) Tj`;
      }).join(' ');
      lines.push(`BT ${color} rg 50 ${cursor} Td ${runs} ET`);
      cursor -= size * 1.55;
    }
  }
  function space(amount = 9) { cursor -= amount; }
  function writeLink(text, url, size = 9) {
    for (const row of wrap(text, size)) {
      if (cursor < 58) newPage();
      const baseline = cursor;
      write(row, size, false, '0.14 0.36 0.70');
      pageLinks.push({ url, rect: [50, baseline - 3, 540, baseline + size + 2] });
    }
  }
  function heading(text) { space(13); write(text, 13, true, '0.14 0.36 0.70'); space(7); }
  function writeBlock(entries, spacing = 12) {
    const height = entries.reduce((total, entry) => total + wrap(entry.text, entry.size, entry.emphasis).length * entry.size * 1.55 + (entry.gap || 0), 0) + spacing;
    if (cursor - height < 58) newPage();
    for (const entry of entries) {
      space(entry.gap || 0);
      write(entry.text, entry.size, entry.bold || false, entry.color || '0.22 0.27 0.34', entry.emphasis || '');
    }
    space(spacing);
  }
  write(profile.name, 25, true);
  write('Academic CV | ' + profile.updated, 10);
  space();
  write('Affiliation: ' + profile.affiliation + ' | Location: ' + profile.location, 11, true);
  write('Email: ' + profile.email, 10);
  const websiteUrl = new URL(profile.siteUrl || 'https://shinetzh.github.io/cv/').href;
  writeLink('Personal Website: ' + websiteUrl, websiteUrl);
  writeLink('Google Scholar: ' + profile.scholar, profile.scholar);
  writeLink('GitHub: ' + profile.github, profile.github);
  heading('Research interests');
  write(profile.intro, 10);
  write(profile.interests.join(' | '), 10);
  heading('Experience');
  for (const item of profile.experience) {
    const entries = [
      { text: `${item.organization} | ${item.date}`, size: 11, bold: true },
      { text: item.role, size: 10 },
      { text: item.description, size: 9 },
      ...(item.outcomes || []).map(outcome => ({
        text: `${outcome.label}: ${outcome.text}`, size: 8.5, emphasis: outcome.label, gap: 3
      }))
    ];
    writeBlock(entries, 8);
  }
  heading('Education');
  for (const item of profile.education) {
    write(`${item.organization} | ${item.date}`, 10, true);
    write(item.degree, 10);
    space(6);
  }
  newPage();
  const priority = profile.cvFeaturedPublications || ['lightshift', 'pandora3d', 'blockfusion', 'rfb-esrgan'];
  const byId = new Map(publications.map(publication => [publication.id, publication]));
  const featured = priority.map(id => {
    const publication = byId.get(id);
    if (!publication) throw new Error('Unknown featured CV publication: ' + id);
    return publication;
  });
  const featuredIds = new Set(priority);
  for (const publication of publications) {
    if (publication.authors[0] === profile.name && !featuredIds.has(publication.id)) {
      featured.push(publication);
      featuredIds.add(publication.id);
    }
  }
  const additional = publications.filter(publication => !featuredIds.has(publication.id));
  const authors = publication => publication.authors.map((name, index) => name + (publication.equalContribution && index < 8 ? '*' : '')).join(', ');
  write(profile.name + ' | Selected Publications', 19, true);
  space(7);
  write('* Equal contribution.', 8);
  space(13);
  for (const publication of featured) {
    const entries = [
      { text: publication.title, size: 11, bold: true },
      { text: authors(publication), size: 8, emphasis: profile.name },
      { text: publication.venue, size: 9, color: '0.14 0.36 0.70' },
      { text: publication.description, size: 9, gap: 4 }
    ];
    if (publication.badge) entries.push({ text: publication.badge, size: 8, bold: true });
    for (const link of publication.links.filter(link => ['Paper', 'Project', 'Code'].includes(link.label))) {
      entries.push({ text: link.label + ': ' + link.url, size: 8 });
    }
    writeBlock(entries, 14);
  }
  if (additional.length) {
    newPage();
    write(profile.name + ' | Additional Publications', 19, true);
    space(18);
    for (const publication of additional) {
      writeBlock([
        { text: publication.title, size: 10, bold: true },
        { text: authors(publication), size: 8, emphasis: profile.name },
        { text: publication.venue, size: 8.5, color: '0.14 0.36 0.70' }
      ], 12);
    }
  }
  space(12);
  write('Work history and education: supplied CV and author updates. Publication records: Google Scholar and original research pages, checked December 2026.', 8);
  newPage();

  const objects = [null, '<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const pageIds = [];
  for (const { stream, links } of pages) {
    const pageId = objects.length;
    const streamId = pageId + 1;
    const annotationIds = links.map((_, index) => streamId + 1 + index);
    const annotations = annotationIds.length ? ` /Annots [${annotationIds.map(id => `${id} 0 R`).join(' ')}]` : '';
    pageIds.push(pageId);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R${annotations} >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
    for (const link of links) {
      objects.push(`<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${escape(link.url)}) >> >>`);
    }
  }
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets.push(Buffer.byteLength(document));
    document += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  document += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(document);
}
