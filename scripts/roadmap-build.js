'use strict';

// Builds roadmap.json (the Projets tab of /roadmap) from handoffs/*.md: one project per handoff, with the
// share of its `## Plan` checkboxes that are ticked. Run by stamp-build.js.

const fs = require('fs');
const path = require('path');

/** `YYYY-MM-DD-HHMM-agent-slug.md` -> { date, time }, or null for TEMPLATE, MEMORY, OPEN, LOG and old names. */
function nameParts(file) {
  const m = /^(\d{4}-\d{2}-\d{2})-(\d{4})-/.exec(file);
  return m ? { date: m[1], time: m[2].slice(0, 2) + ':' + m[2].slice(2) } : null;
}

/** One handoff -> { id, title, date, summary, done, total, percent }, or null when it has no Plan checkboxes. */
function parseHandoff(file, text) {
  const parts = nameParts(file);
  if (!parts) return null;
  const lines = String(text || '').split(/\r?\n/);
  const heading = lines.find((l) => /^#\s+/.test(l));
  const title = heading ? heading.replace(/^#\s+/, '').trim() : file.replace(/\.md$/, '');
  let section = '';
  let done = 0;
  let total = 0;
  let summary = '';
  for (const line of lines) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      section = h[1].toLowerCase();
      continue;
    }
    if (section === 'asked' && !summary && line.trim()) summary = line.trim();
    if (section === 'plan') {
      const box = /^\s*-\s+\[([ xX])\]/.exec(line);
      if (box) {
        total += 1;
        if (box[1] !== ' ') done += 1;
      }
    }
  }
  if (!total) return null;
  return { id: file.replace(/\.md$/, ''), title, date: parts.date, summary: summary.slice(0, 240), done, total, percent: Math.round((done / total) * 100) };
}

/** Newest first; ongoing projects (under 100%) come before finished ones. */
function buildRoadmap(dir, limit = 40) {
  if (!fs.existsSync(dir)) return [];
  const projects = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => parseHandoff(f, fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter(Boolean);
  projects.sort((a, b) => (a.percent === 100) - (b.percent === 100) || (a.id < b.id ? 1 : -1));
  return projects.slice(0, limit);
}

module.exports = { parseHandoff, buildRoadmap };
