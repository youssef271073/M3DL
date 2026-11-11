// Apply early theme initialization to a production/staging directory.
//
// WHY INLINE (not <script src="js/theme-early.js">):
// The old external tag sat right after <body>, so the browser had to fetch it
// over the network. Stylesheets in <head> load in parallel and un-block
// rendering as soon as THEY finish - if theme.css won the race, Chrome painted
// the page with the default (light) canvas before the script arrived, then the
// script flipped it to dark. That white->dark repaint on EVERY navigation is
// the "night mode flash". An inline script executes during parsing with no
// round trip, so the canvas is already dark at first paint.
//
// Two snippets are injected:
//   <head>  -> paints the canvas dark before <body> even exists (document.body
//              is null there, so it targets <html> only).
//   <body>  -> copies the class onto <body> (all theme CSS is body.dark-mode
//              scoped) and keeps <html> in sync via a MutationObserver, so
//              later toggles from navigation.js / dark-mode-global.js /
//              theme-engine.js all propagate to the canvas.
//
// Idempotent: skips any page that already carries the marker attribute.
// Safe to run against the working tree and against the staging directory.
const fs = require('fs');
const path = require('path');

const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root, 'www', 'js', 'api-config.js'))) {
  throw new Error('Expected a staged production directory');
}
const www = path.join(root, 'www');

const MARKER = 'data-m3dl-theme-early';
const HEAD_SNIPPET =
  '<script ' + MARKER + '="head">(function(){try{var m=localStorage.getItem("m3dl_theme_mode"),d;' +
  'if(m==="dark"){d=true;}else if(m==="light"){d=false;}' +
  'else if(m==="system"){d=!!(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);}' +
  'else{d=localStorage.getItem("darkMode")==="true"||localStorage.getItem("m3dl_theme")==="dark";}' +
  'var h=document.documentElement;' +
  'if(d){h.classList.add("dark-mode");h.setAttribute("data-theme","dark");' +
  'h.style.backgroundColor="#0F1115";h.style.colorScheme="dark";}' +
  'else{h.setAttribute("data-theme","light");}}catch(e){}}());</script>';

// Dark-mode icon visibility (black monochrome icons vanish on #0F1115).
// Loaded AFTER the page's own stylesheets so its flip rule wins ties.
const ICONS_LINK = '<link rel="stylesheet" href="css/dark-icons.css">';

const BODY_SNIPPET =
  '<script ' + MARKER + '="body">(function(){try{var h=document.documentElement,b=document.body;' +
  'if(!b)return;' +
  'if(h.classList.contains("dark-mode")&&!b.classList.contains("dark-mode")){b.classList.add("dark-mode");}' +
  'var sync=function(){var d=b.classList.contains("dark-mode");' +
  'if(d){h.classList.add("dark-mode");h.setAttribute("data-theme","dark");' +
  'h.style.backgroundColor="#0F1115";h.style.colorScheme="dark";}' +
  'else{h.classList.remove("dark-mode");h.setAttribute("data-theme","light");' +
  'h.style.backgroundColor="";h.style.colorScheme="";}};' +
  'sync();' +
  'if(window.MutationObserver){new MutationObserver(sync).observe(b,{attributes:true,attributeFilter:["class"]});}}' +
  'catch(e){}}());</script>';

// Fail fast: both snippets must parse as JavaScript, otherwise a single typo
// would break every page (this happened once - a missing } before catch).
for (const [label, snippet] of [['head', HEAD_SNIPPET], ['body', BODY_SNIPPET]]) {
  const js = snippet.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '');
  try {
    new Function(js);
  } catch (e) {
    throw new Error('Invalid ' + label + ' snippet: ' + e.message);
  }
}

let injected = 0;
let skipped = 0;
for (const name of fs.readdirSync(www)) {
  if (!name.endsWith('.html')) continue;
  const file = path.join(www, name);
  let html = fs.readFileSync(file, 'utf8');
  const original = html;
  if (!/<body\b[^>]*>/i.test(html)) throw new Error('Missing body: ' + name);
  const hadMarker = html.indexOf(MARKER) !== -1;

  // Head snippet: must be the FIRST thing in <head>, before any <link>, so the
  // canvas is already dark when the stylesheets un-block rendering. Placing it
  // after the links leaves a window where a cached theme.css can paint first.
  html = html.replace(
    new RegExp('<script\\s+' + MARKER + '="head">[\\s\\S]*?</script>', 'i'),
    ''
  );
  // Drop any previous copy of the icon link so re-runs don't stack duplicates.
  html = html.replace(
    new RegExp('\\s*<link[^>]*dark-icons\\.css[^>]*>', 'gi'),
    ''
  );
  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(
      /<head\b[^>]*>/i,
      '$&\n  ' + HEAD_SNIPPET + '\n  ' + ICONS_LINK
    );
  } else if (/<body\b[^>]*>/i.test(html)) {
    html = html.replace(/<body\b[^>]*>/i, HEAD_SNIPPET + '\n  ' + ICONS_LINK + '$&');
  }

  // Body snippet: first thing inside <body>, before any content is parsed.
  // Remove any previous copy first so re-runs upgrade older (possibly broken)
  // snippets instead of leaving them in place.
  html = html.replace(
    new RegExp('<script\\s+' + MARKER + '="body">[\\s\\S]*?</script>', 'i'),
    ''
  );
  html = html.replace(/<body\b[^>]*>/i, '$&\n  ' + BODY_SNIPPET);

  if (html !== original) fs.writeFileSync(file, html);
  if (hadMarker) skipped++; else injected++;
}

fs.copyFileSync(path.join(__dirname, '..', 'www', 'js', 'theme-early.js'), path.join(www, 'js', 'theme-early.js'));
fs.copyFileSync(path.join(__dirname, '..', 'www', 'js', 'api-config.js'), path.join(www, 'js', 'api-config.js'));
console.log(`Injected inline theme bootstrap into ${injected} pages (${skipped} already done)`);
