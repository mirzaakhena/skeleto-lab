// Styles shared by every view: colour tokens (light and dark), page frame, table, and definition list.
export const baseCss = `
:root{--bg:#fafaf8;--fg:#1d2733;--muted:#68717d;--node:#fff;--line:#c8cdd4;--accent:#1f6feb;--timed:#b45309;--plan:#8a8f98}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ee;--muted:#98a1ad;--node:#1c2129;--line:#3a4250;--accent:#6aa2ff;--timed:#f0a85c;--plan:#7a828d}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 8px}p.sub{color:var(--muted);margin:0 0 20px}
.canvas{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--node)}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px}dt{font-weight:600}dd{margin:0;color:var(--muted)}.warn{color:var(--timed)}code{font-size:13px}
`;
