import { readFile, writeFile, mkdir, cp, access, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createCV } from './pdf.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const icon = '<svg class="icon" aria-hidden="true"><use href="#icon-arrow"></use></svg>';
const external = 'target="_blank" rel="noopener noreferrer"';

function bibtex(publication) {
  const author = publication.authors.map(name => {
    if (name === 'et al.') return 'others';
    const words = name.split(' ');
    return `${words.pop()}, ${words.join(' ')}`;
  }).join(' and ');
  const fields = [
    ['title', publication.title], ['author', author],
    [publication.bibType === 'article' ? 'journal' : 'booktitle', publication.bibVenue],
    ['year', publication.year], ['url', publication.links[0].url]
  ];
  if (publication.doi) fields.push(['doi', publication.doi]);
  if (publication.arxiv) fields.push(['eprint', publication.arxiv], ['archivePrefix', 'arXiv']);
  return `@${publication.bibType}{${publication.id.replaceAll('-', '')}${publication.year},\n${fields.map(([key, value]) => `  ${key} = {${value}}`).join(',\n')}\n}\n`;
}

export async function build() {
  const json = async name => JSON.parse(await readFile(path.join(root, 'content', name + '.json'), 'utf8'));
  const [profile, publications, highlights, template] = await Promise.all([
    json('profile'), json('publications'), json('highlights'), readFile(path.join(root, 'templates/index.html'), 'utf8')
  ]);
  const site = new URL(profile.siteUrl || 'https://shinetzh.github.io/cv/');
  if (site.protocol !== 'https:' || site.search || site.hash) throw new Error('siteUrl must be an HTTPS website URL without a query or fragment');
  if (!site.pathname.endsWith('/')) site.pathname += '/';
  const siteUrl = site.href;
  const verificationFile = profile.googleSiteVerificationFile;
  if (verificationFile) {
    if (!/^google[a-f0-9]+\.html$/.test(verificationFile)) throw new Error('Invalid Google verification filename');
    await access(path.join(root, verificationFile));
  }
  const ids = new Set();
  for (const publication of publications) {
    if (!/^[a-z0-9-]+$/.test(publication.id) || ids.has(publication.id)) throw new Error('Invalid or duplicate publication ID: ' + publication.id);
    ids.add(publication.id);
    if (!publication.authors.includes(profile.name)) throw new Error('Profile author missing from: ' + publication.title);
    if (!Number.isInteger(publication.year)) throw new Error('Publication year must be an integer');
    for (const link of publication.links) if (!link.url.startsWith('https://')) throw new Error('Publication links must use HTTPS');
    if (publication.image) await access(path.join(root, publication.image));
  }
  for (const highlight of highlights) {
    if (!ids.has(highlight.publicationId)) throw new Error('Unknown publication for research media: ' + highlight.publicationId);
    await access(path.join(root, highlight.poster));
    if (highlight.type === 'video') await access(path.join(root, highlight.media));
    if (highlight.type === 'youtube' && !/^[a-zA-Z0-9_-]{11}$/.test(highlight.media)) throw new Error('Invalid YouTube video ID');
  }
  for (const item of profile.experience) {
    if (item.logo) await access(path.join(root, item.logo));
  }
  const portrait = 'assets/images/portrait.webp';
  await access(path.join(root, portrait));
  await mkdir(path.join(root, 'assets/citations'), { recursive: true });
  await mkdir(path.join(root, 'assets/cv'), { recursive: true });
  await Promise.all(publications.map(publication => writeFile(path.join(root, 'assets/citations', publication.id + '.bib'), bibtex(publication))));
  const cv = createCV(profile, publications);
  const cvVersion = createHash('sha256').update(cv).digest('hex').slice(0, 12);
  const cvUrl = 'assets/cv/Taizhang_Shang_CV.pdf?v=' + cvVersion;
  await writeFile(path.join(root, 'assets/cv/Taizhang_Shang_CV.pdf'), cv);

  const paperHTML = publications.map(publication => {
    const e = escapeHTML;
    const authors = publication.authors.map((name, index) => {
      const star = publication.equalContribution && index < 8 ? '*' : '';
      return name === profile.name ? `<span class="self">${e(name)}${star}</span>` : `${e(name)}${star}`;
    }).join(', ');
    const links = publication.links.map(link => `<a href="${e(link.url)}" ${external}>${e(link.label)}</a>`).join('');
    const demo = highlights.find(highlight => highlight.publicationId === publication.id);
    const videoLink = demo ? `<a href="${e(demo.source)}" ${external}>Video</a>` : '';
    const highlightPoints = demo?.points ? `<ul class="paper-highlights">${demo.points.map(point => `<li>${e(point)}</li>`).join('')}</ul>` : '';
    const preview = demo ? `<a class="paper-demo demo-trigger" href="${e(demo.source)}" ${external} data-title="${e(demo.title)}" data-type="${e(demo.type)}" data-media="${e(demo.media)}" aria-label="${e(demo.label)}: ${e(demo.title)}"><img src="${e(demo.poster)}" alt="${e(demo.title)} demonstration preview" loading="lazy" width="640" height="360"><span class="play-badge"><svg class="icon" aria-hidden="true"><use href="#icon-play"></use></svg>${e(demo.label)}</span></a><a class="paper-media-credit" href="${e(demo.project)}" ${external}>Author-published demo ${icon}</a>` : '';
    const visuals = publication.image ? `<div class="paper-visuals"><a class="paper-image" href="${e(publication.image)}" ${external} aria-label="View ${e(publication.id)} figure"><img src="${e(publication.image)}" alt="${e(publication.imageAlt)}" loading="lazy" width="640" height="380"></a>${preview}</div>` : '';
    return `<article class="paper${publication.featured ? ' featured' : ''}${!publication.image ? ' text-only' : ''}" id="paper-${e(publication.id)}" data-year="${publication.year}" data-search="${e([publication.title, ...publication.authors, publication.venue, publication.description].join(' ').toLocaleLowerCase())}">
      ${visuals}
      <div class="paper-content">
        <h3><a href="${e(publication.links[0].url)}" ${external}>${e(publication.title)}</a></h3>
        <p class="authors">${authors}</p>
        <div class="paper-meta"><span class="venue">${e(publication.venue)}</span>${publication.badge ? `<span class="paper-badge">${e(publication.badge)}</span>` : ''}</div>
        <div class="paper-links">${links}${videoLink}<a class="citation-link" href="assets/citations/${e(publication.id)}.bib" download>BibTeX</a></div>
        <p class="paper-description">${e(publication.description)}</p>${highlightPoints}
      </div>
    </article>`;
  }).join('\n');
  const siteName = profile.siteName || profile.name;
  const personId = siteUrl + '#person';
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': siteUrl + '#website', url: siteUrl, name: siteName,
        alternateName: [profile.name, profile.chineseName], publisher: { '@id': personId } },
      { '@type': 'ProfilePage', '@id': siteUrl + '#profile', url: siteUrl,
        isPartOf: { '@id': siteUrl + '#website' }, mainEntity: { '@id': personId } },
      { '@type': 'Person', '@id': personId, name: profile.name,
        alternateName: [profile.chineseName, siteName], email: profile.email,
        url: siteUrl, image: new URL(portrait, siteUrl).href,
        affiliation: { '@type': 'Organization', name: profile.affiliation },
        sameAs: [profile.scholar, profile.github], knowsAbout: profile.interests,
        alumniOf: profile.education.map(item => ({ '@type': 'CollegeOrUniversity', name: item.organization })) }
    ]
  };
  const variables = {
    NAME: profile.name, CHINESE_NAME: profile.chineseName, INTRO: profile.intro, BACKGROUND: profile.background,
    RESEARCH: profile.research, AFFILIATION: profile.affiliation, LOCATION: profile.location,
    EMAIL: profile.email, SCHOLAR: profile.scholar, GITHUB: profile.github,
    YEAR: new Date().getFullYear(), UPDATED: profile.updated, PORTRAIT: portrait,
    SITE_URL: siteUrl, SITE_NAME: siteName, PROFILE_IMAGE_URL: new URL(portrait, siteUrl).href,
    CV_URL: cvUrl
  };
  for (const key in variables) variables[key] = escapeHTML(variables[key]);
  Object.assign(variables, {
    SCHEMA: JSON.stringify(schema).replaceAll('<', '\\u003c'),
    GOOGLE_VERIFICATION: profile.googleSiteVerification ? `  <meta name="google-site-verification" content="${escapeHTML(profile.googleSiteVerification)}">` : '',
    INTERESTS: profile.interests.map(interest => `<span class="interest">${escapeHTML(interest)}</span>`).join(''),
    NEWS: profile.news.map(item => `<li class="news-item"><time>${escapeHTML(item.date)}</time>: ${escapeHTML(item.text)} <a href="${escapeHTML(item.link)}" ${item.link.startsWith('#') ? '' : external}>${escapeHTML(item.label)}</a></li>`).join('\n'),
    PUBLICATIONS: paperHTML,
    EXPERIENCE: profile.experience.map(item => {
      const [role, department] = item.role.split(' · ');
      const organization = item.organization + (department ? ' · ' + department : '');
      const outcomes = (item.outcomes || []).map(outcome => `<li class="experience-outcome"><strong>${escapeHTML(outcome.label)}:</strong> ${escapeHTML(outcome.text)}</li>`).join('');
      return `<article class="experience-entry"><div class="experience-mark"><a href="${escapeHTML(item.url)}" ${external}><img src="${escapeHTML(item.logo)}" alt="${escapeHTML(item.organization)}" width="160" height="60" loading="lazy"></a></div><div class="experience-details"><div class="entry-heading"><h3>${escapeHTML(role)}</h3><span class="entry-date">${escapeHTML(item.date)}</span></div><p class="experience-organization"><a href="${escapeHTML(item.url)}" ${external}>${escapeHTML(organization)}</a></p><ul class="experience-topics"><li>${escapeHTML(item.description)}</li>${outcomes}</ul></div></article>`;
    }).join('\n'),
    EDUCATION: profile.education.map(item => `<article class="education-entry"><h4>${escapeHTML(item.organization)}</h4><p>${escapeHTML(item.degree)}</p><span class="entry-date">${escapeHTML(item.date)}</span></article>`).join('\n'),
    HONORS: profile.honors.map(item => `<article class="honor"><h4>${escapeHTML(item.title)}</h4><p>${escapeHTML(item.description)}</p></article>`).join('\n')
  });
  const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!(key in variables)) throw new Error('Missing template value: ' + key);
    return variables[key];
  });
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1];
    if (value.startsWith('#')) {
      if (!htmlIds.has(value.slice(1))) throw new Error('Broken page anchor: ' + value);
    } else if (!/^(https?:|mailto:)/.test(value)) {
      await access(path.join(root, value.split(/[?#]/, 1)[0]));
    }
  }
  await writeFile(path.join(root, 'index.html'), html);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${escapeHTML(siteUrl)}</loc></url>\n</urlset>\n`;
  await writeFile(path.join(root, 'sitemap.xml'), sitemap);
  const dist = path.join(root, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  for (const item of ['index.html', 'sitemap.xml', 'styles.css', 'app.js', 'assets', '.nojekyll', ...(verificationFile ? [verificationFile] : [])]) {
    await cp(path.join(root, item), path.join(dist, item), { recursive: true });
  }
  return { publications: publications.length, highlights: highlights.length, dist };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await build();
  console.log(`Built ${result.publications} publications and ${result.highlights} research highlights in dist/.`);
}
