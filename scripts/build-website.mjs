#!/usr/bin/env node
/**
 * Builds the Gymo website into website/dist: the English page at /, Burmese at /my/.
 *
 *   npm run website              build
 *   npm run website:screens      retake the app screenshots first (needs the demo running, see below)
 *
 * Plain HTML and CSS, no JavaScript: fast on slow mobile data and easy for search engines.
 * Words: website/content.mjs. Links, phone and prices: website/site.config.mjs.
 * Publish website/dist on any static host (docs/PRODUCTION.md → "Website").
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import config from '../website/site.config.mjs';
import content from '../website/content.mjs';

const OUT = 'website/dist';
const SCREENS = ['home', 'members', 'report', 'today', 'community'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (s, vars = {}) =>
  esc(s).replace(/\{(\w+)\}/g, (_, k) => esc(vars[k] ?? { trial: config.trialDays, grace: config.graceDays }[k] ?? `{${k}}`));
const ks = (n) => n.toLocaleString('en-US');
const phoneDigits = (p) => p.replace(/\D/g, '').replace(/^0/, '95');

/** Line icons, 24×24, drawn like the app's (src/lib/icons.ts). */
const ICONS = {
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h4.5M14 13.5h3"/>',
  bell: '<path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.5 6 2 6.5H4c.5-.5 2-2 2-6.5Z"/><path d="M10 19.5a2 2 0 0 0 4 0M12 4V2.8"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9.6 8v8M15 8l-5.4 4L15 16"/>',
  qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3h-3zM17.5 17.5h3v3M20.5 13.5v1"/>',
  dumbbell: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
  chart: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 16v-3M11 16V9M15 16v-5M19 16V8"/>',
  desk: '<path d="M3 11h18v3H3zM5 14v6M19 14v6M9 7.5a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3Z"/>',
  check: '<path d="M5 12.5l4.7 4.7L19.5 7"/>',
  call: '<path d="M5 3.5h3.3L10 8 7.8 9.6a12 12 0 0 0 6.6 6.6L16 14l4.5 1.7V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.1A1.5 1.5 0 0 1 5 3.5Z"/>',
  chat: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2 2 0 0 1 4 14Z"/>',
  arrow: '<path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5"/>',
};
const icon = (name, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/** A phone frame around an app screenshot. The first one loads at once; the rest when scrolled to. */
const phone = (lang, name, alt, eager = false) => `
  <div class="phone">
    <img src="${lang === 'my' ? '../' : ''}assets/screens/${lang}-${name}.jpg" width="390" height="844" alt="${esc(alt)}"
      ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
  </div>`;

function page(lang) {
  const c = content[lang];
  const up = lang === 'my' ? '../' : '';
  const other = lang === 'my' ? '../' : 'my/';
  const startUrl = `${config.appUrl}/welcome?mode=create`;
  const contact = config.supportPhone
    ? `<p class="contact">${fill(c.contact)}</p>
       <div class="contact-buttons">
         <a class="btn btn-ghost" href="tel:${esc(config.supportPhone.replace(/\s/g, ''))}">${icon('call')}${fill(c.call)}</a>
         <a class="btn btn-ghost" href="viber://chat?number=%2B${phoneDigits(config.supportPhone)}">${icon('chat')}${fill(c.viber)}</a>
       </div>`
    : '';
  const play = config.playStoreUrl
    ? `<a class="btn btn-ghost" href="${esc(config.playStoreUrl)}">${fill(c.getApp)}</a>`
    : '';

  return `<!doctype html>
<html lang="${c.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${fill(c.title)}</title>
<meta name="description" content="${fill(c.description)}">
<meta name="theme-color" content="#1F262D">
<link rel="canonical" href="${config.siteUrl}/${lang === 'my' ? 'my/' : ''}">
<link rel="alternate" hreflang="en" href="${config.siteUrl}/">
<link rel="alternate" hreflang="my" href="${config.siteUrl}/my/">
<link rel="alternate" hreflang="x-default" href="${config.siteUrl}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${fill(c.title)}">
<meta property="og:description" content="${fill(c.description)}">
<meta property="og:url" content="${config.siteUrl}/${lang === 'my' ? 'my/' : ''}">
<meta property="og:image" content="${config.siteUrl}/assets/og-${lang}.jpg">
<meta property="og:locale" content="${lang === 'my' ? 'my_MM' : 'en_US'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Myanmar:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="${up}styles.css">
</head>
<body class="lang-${lang}">
<a class="skip" href="#main">${lang === 'my' ? 'အကြောင်းအရာသို့' : 'Skip to content'}</a>

<header class="top">
  <div class="wrap top-inner">
    <a class="brand" href="${up || './'}" aria-label="Gymo">
      <img src="${up}assets/logo.webp" width="320" height="360" alt=""><span>Gymo</span>
    </a>
    <nav class="top-nav" aria-label="${lang === 'my' ? 'စာမျက်နှာ' : 'Page'}">
      <a href="#features">${fill(c.nav.features)}</a>
      <a href="#pricing">${fill(c.nav.pricing)}</a>
      <a href="#faq">${fill(c.nav.faq)}</a>
    </nav>
    <a class="lang-switch" href="${other}" hreflang="${lang === 'my' ? 'en' : 'my'}" lang="${lang === 'my' ? 'en' : 'my'}">${fill(c.nav.other)}</a>
    <a class="btn btn-small btn-ghost" href="${esc(config.appUrl)}/welcome">${fill(c.nav.open)}</a>
  </div>
</header>

<main id="main">
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-text">
      <p class="kicker">${fill(c.hero.kicker)}</p>
      <h1>${fill(c.hero.title)}</h1>
      <p class="lead">${fill(c.hero.text)}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${esc(startUrl)}">${fill(c.hero.start)}${icon('arrow')}</a>
        <a class="btn btn-ghost" href="#features">${fill(c.hero.see)}</a>
      </div>
      <p class="note">${fill(c.hero.note)}</p>
    </div>
    <div class="hero-visual">
      ${phone(lang, 'home', c.screens.home, true)}
      <img class="bear bear-hero" src="${up}assets/bear/wave.webp" width="402" height="480" alt="">
    </div>
  </div>
</section>

<section class="screens" aria-labelledby="screens-title">
  <div class="wrap">
    <h2 id="screens-title">${fill(c.screensTitle)}</h2>
  </div>
  <ul class="screen-row" tabindex="0" aria-label="${fill(c.screensTitle)}">
    ${SCREENS.map((s) => `<li><figure>${phone(lang, s, c.screens[s])}<figcaption>${fill(c.screens[s])}</figcaption></figure></li>`).join('')}
  </ul>
</section>

<section id="features" class="features">
  <div class="wrap">
    <h2>${fill(c.ownersTitle)}</h2>
    <ul class="feature-grid">
      ${c.owners.map((f) => `<li class="feature"><span class="feature-icon">${icon(f.icon)}</span><h3>${fill(f.h)}</h3><p>${fill(f.p)}</p></li>`).join('')}
    </ul>
  </div>
</section>

<section class="members">
  <div class="wrap members-grid">
    <div>
      <h2>${fill(c.membersTitle)}</h2>
      <p class="lead">${fill(c.membersText)}</p>
    </div>
    <div class="members-visual">
      ${phone(lang, 'today', c.screens.today)}
      <img class="bear bear-members" src="${up}assets/bear/checkin.webp" width="366" height="480" alt="" loading="lazy">
    </div>
  </div>
</section>

<section class="steps">
  <div class="wrap">
    <h2>${fill(c.stepsTitle)}</h2>
    <ol class="step-list">
      ${c.steps.map((s) => `<li><h3>${fill(s.h)}</h3><p>${fill(s.p)}</p></li>`).join('')}
    </ol>
  </div>
</section>

<section id="pricing" class="pricing">
  <div class="wrap">
    <h2>${fill(c.pricingTitle)}</h2>
    <p class="section-lead">${fill(c.pricingText)}</p>
    <ul class="plan-grid">
      ${config.plans.map((p) => {
        const t = c.plans[p.id];
        return `<li class="plan${p.popular ? ' popular' : ''}">
          ${p.popular ? `<span class="badge">${fill(t.popular)}</span>` : ''}
          <h3>${fill(t.name)}</h3>
          <p class="plan-fit">${fill(t.fit)}</p>
          <p class="price"><strong>${ks(p.price)}</strong> <span>${fill(c.perMonth)}</span></p>
          <p class="plan-members">${p.members ? fill(c.upTo, { members: ks(p.members) }) : fill(c.noLimit)}</p>
          <ul class="ticks">${c.everything.map((e) => `<li>${icon('check')}${fill(e)}</li>`).join('')}</ul>
          <a class="btn ${p.popular ? 'btn-primary' : 'btn-outline'}" href="${esc(startUrl)}">${fill(c.choose)}</a>
        </li>`;
      }).join('')}
    </ul>
    <p class="trial-note">${fill(c.trialNote)}</p>
  </div>
</section>

<section id="faq" class="faq">
  <div class="wrap narrow">
    <h2>${fill(c.faqTitle)}</h2>
    ${c.faq.map((f) => `<details><summary>${fill(f.q)}</summary><p>${fill(f.a)}</p></details>`).join('')}
  </div>
</section>

<section class="cta">
  <div class="wrap cta-inner">
    <img class="bear" src="${up}assets/bear/lift.webp" width="495" height="480" alt="" loading="lazy">
    <div>
      <h2>${fill(c.ctaTitle)}</h2>
      <p class="lead">${fill(c.ctaText)}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${esc(startUrl)}">${fill(c.hero.start)}${icon('arrow')}</a>
        ${play}
      </div>
      ${contact}
    </div>
  </div>
</section>
</main>

<footer class="foot">
  <div class="wrap foot-inner">
    <p><strong>Gymo</strong> · ${fill(c.hero.kicker)} · ${fill(c.footer.made)}</p>
    <nav aria-label="${lang === 'my' ? 'ဥပဒေ' : 'Legal'}">
      <a href="${esc(config.appUrl)}/privacy">${fill(c.footer.privacy)}</a>
      <a href="${esc(config.appUrl)}/terms">${fill(c.footer.terms)}</a>
      <a href="${esc(config.appUrl)}/delete-account">${fill(c.footer.delete)}</a>
      ${config.facebookUrl ? `<a href="${esc(config.facebookUrl)}">Facebook</a>` : ''}
    </nav>
    <p class="copy">© ${new Date().getFullYear()} Gymo</p>
  </div>
</footer>
</body>
</html>
`;
}

// Build.
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'my'), { recursive: true });
mkdirSync(join(OUT, 'assets', 'bear'), { recursive: true });
writeFileSync(join(OUT, 'index.html'), page('en'));
writeFileSync(join(OUT, 'my', 'index.html'), page('my'));
copyFileSync('website/styles.css', join(OUT, 'styles.css'));
cpSync('website/assets', join(OUT, 'assets'), { recursive: true });
copyFileSync('public/favicon.svg', join(OUT, 'favicon.svg'));
copyFileSync('public/icons/apple-touch-icon.png', join(OUT, 'assets', 'apple-touch-icon.png'));
copyFileSync('public/brand/logo.webp', join(OUT, 'assets', 'logo.webp'));
for (const pose of ['wave', 'checkin', 'lift']) copyFileSync(`public/brand/bear/${pose}.webp`, join(OUT, 'assets', 'bear', `${pose}.webp`));
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${config.siteUrl}/sitemap.xml\n`);
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${config.siteUrl}/</loc></url>
  <url><loc>${config.siteUrl}/my/</loc></url>
</urlset>
`);

const screens = existsSync('website/assets/screens') ? readdirSync('website/assets/screens') : [];
const missing = ['en', 'my'].flatMap((l) => SCREENS.map((s) => `${l}-${s}.jpg`)).filter((f) => !screens.includes(f));
if (missing.length) console.warn(`! Missing screenshots (npm run website:screens): ${missing.join(', ')}`);
if (!config.supportPhone) console.warn('! No supportPhone in website/site.config.mjs: the page has no Call / Viber buttons.');
console.log(`✓ Website built in ${OUT}: open ${OUT}/index.html, or npx vite preview --outDir ${OUT}`);
