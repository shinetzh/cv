const emailDisclosure = document.querySelector('.email-disclosure');
const emailCopy = document.querySelector('.email-copy');
const emailCopyStatus = document.querySelector('#email-copy-status');
emailCopy.addEventListener('click', async () => {
  const address = document.querySelector('.email-address').textContent.trim();
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(address);
    emailCopyStatus.textContent = 'Email copied.';
  } catch {
    const field = document.createElement('textarea');
    field.value = address;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Manual copy remains available. */ }
    field.remove();
    emailCopy.focus();
    if (copied) emailCopyStatus.textContent = 'Email copied.';
    else {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.email-address'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      emailCopyStatus.textContent = 'Email selected. Press Ctrl+C or ⌘C to copy.';
    }
  }
});
emailDisclosure.addEventListener('toggle', () => {
  if (!emailDisclosure.open) emailCopyStatus.textContent = '';
});

const papers = [...document.querySelectorAll('.paper')];
const filters = [...document.querySelectorAll('.filter-button')];
const search = document.querySelector('#publication-search');
let activeYear = 'all';

function updatePublications() {
  const query = search.value.trim().toLocaleLowerCase();
  let count = 0;
  for (const paper of papers) {
    const yearMatches = activeYear === 'all' || (activeYear === 'earlier' ? Number(paper.dataset.year) < 2024 : paper.dataset.year === activeYear);
    const matches = yearMatches && paper.dataset.search.includes(query);
    paper.hidden = !matches;
    if (matches) count++;
  }
  document.querySelector('#empty-state').hidden = count > 0;
  document.querySelector('#filter-status').textContent = `${count} ${count === 1 ? 'publication' : 'publications'} shown`;
}
for (const filter of filters) {
  filter.addEventListener('click', () => {
    activeYear = filter.dataset.year;
    for (const button of filters) {
      const selected = button === filter;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    updatePublications();
  });
}
search.addEventListener('input', updatePublications);
document.querySelector('#reset-filters').addEventListener('click', () => {
  search.value = '';
  filters[0].click();
  search.focus();
});
document.querySelector('.publication-tools').hidden = false;

const citationDialog = document.querySelector('#citation-dialog');
let citationRequest = 0;
document.querySelectorAll('.citation-link').forEach(link => {
  link.addEventListener('click', async event => {
    if (!citationDialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const request = ++citationRequest;
    const content = document.querySelector('#citation-content');
    const copyButton = document.querySelector('#copy-citation');
    content.textContent = 'Loading citation…';
    copyButton.disabled = true;
    document.querySelector('#copy-status').textContent = '';
    document.querySelector('#citation-paper-title').textContent = link.closest('.paper').querySelector('h3').textContent;
    document.querySelector('#download-citation').href = link.href;
    citationDialog.showModal();
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error('Citation could not be loaded');
      const text = await response.text();
      if (request !== citationRequest) return;
      content.textContent = text;
      copyButton.disabled = false;
    } catch {
      if (request !== citationRequest) return;
      content.textContent = 'Use “Download .bib” to open this citation.';
    }
  });
});
document.querySelector('#close-citation').addEventListener('click', () => citationDialog.close());
citationDialog.addEventListener('close', () => { citationRequest++; });
document.querySelector('#copy-citation').addEventListener('click', async () => {
  const text = document.querySelector('#citation-content').textContent;
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(text);
    document.querySelector('#copy-status').textContent = 'Citation copied.';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('#citation-content'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.querySelector('#copy-status').textContent = 'Citation selected. Press Ctrl+C or ⌘C to copy.';
  }
});

const videoDialog = document.querySelector('#video-dialog');
const videoContent = document.querySelector('#video-content');
document.querySelectorAll('.demo-trigger').forEach(link => {
  link.addEventListener('click', event => {
    if (!videoDialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    document.querySelector('#video-title').textContent = `${link.dataset.title} · Research demo`;
    document.querySelector('#video-source-link').href = link.href;
    videoContent.replaceChildren();
    if (link.dataset.type === 'youtube') {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(link.dataset.media)}?autoplay=1&rel=0`;
      iframe.title = `${link.dataset.title} research video`;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      videoContent.append(iframe);
    } else {
      const video = document.createElement('video');
      video.src = link.dataset.media;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('aria-label', `${link.dataset.title} research demonstration`);
      video.append(document.createTextNode('Your browser does not support this video. Open the original video below.'));
      video.addEventListener('error', () => {
        const status = document.createElement('p');
        status.className = 'media-error';
        status.textContent = 'The video could not be loaded. Open the original video using the link below.';
        videoContent.replaceChildren(status);
      }, { once: true });
      videoContent.append(video);
      video.play().catch(() => {});
    }
    videoDialog.showModal();
  });
});
document.querySelector('#close-video').addEventListener('click', () => videoDialog.close());
videoDialog.addEventListener('close', () => {
  const video = videoContent.querySelector('video');
  if (video) video.pause();
  videoContent.replaceChildren();
});
for (const dialog of [citationDialog, videoDialog]) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
