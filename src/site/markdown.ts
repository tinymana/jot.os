/** Minimal, safe Markdown → HTML for dev notes. HTML in the source is escaped, links are restricted to http(s)/relative. */

export interface Post { slug: string; title: string; date: string; tags: string[]; author: string; summary: string; html: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s: string): string {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const safe = /^(https?:\/\/|\.{0,2}\/|#)/.test(href) ? href : '#';
    return `<a href="${safe}" rel="noopener noreferrer">${text}</a>`;
  });
  return out;
}

export function renderMarkdown(src: string): string {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  let code: string[] | null = null;
  const flush = () => {
    if (para.length) { html.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
    if (list) { html.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`); list = null; }
  };
  for (const line of lines) {
    if (code) {
      if (line.startsWith('```')) { html.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; } else code.push(line);
      continue;
    }
    if (line.startsWith('```')) { flush(); code = []; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flush(); const lvl = Math.min(4, h[1].length + 1); html.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`); continue; }
    const li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (li) { if (para.length) flush(); (list ??= []).push(li[1]); continue; }
    if (!line.trim()) { flush(); continue; }
    if (list) flush();
    para.push(line.trim());
  }
  if (code) html.push(`<pre><code>${esc((code as string[]).join('\n'))}</code></pre>`);
  flush();
  return html.join('\n');
}

export function parsePost(path: string, raw: string): Post {
  const slug = path.split('/').pop()!.replace(/\.md$/, '');
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(raw.replace(/\r\n/g, '\n'));
  const meta: Record<string, string> = {};
  if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  const body = m ? raw.replace(/\r\n/g, '\n').slice(m[0].length) : raw;
  return {
    slug,
    title: meta.title ?? slug,
    date: meta.date ?? slug.slice(0, 10),
    tags: (meta.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    author: meta.author ?? 'Tiny Mana Studios',
    summary: meta.summary ?? '',
    html: renderMarkdown(body),
  };
}
