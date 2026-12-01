import{r as h,j as e,P as w,n as v,o as f,e as x,I as j,c as k}from"./Icons-DuliePja.js";const S=`---
title: Meet the Spenn (Ꞩ)
date: 2026-11-30
tags: economy, art
author: Tiny Mana Studios
summary: The Republic has a new currency name. Penn is now the Spenn — still fictional, now with a stroke of style.
---

The Treasury has spoken: the Republic's currency is now the **Spenn**, written **Ꞩ** — an S with a bold diagonal stroke.

- Every price, balance and statement now reads like **Ꞩ1,000,000**.
- Your Citizen ID emblem and the app icon carry the new stroked S.
- A few luxury brands rebranded overnight: Spenn-Sign Cufflinks, Eau de Spenn and Spenn Punch are on the shelves.
- Penn Street — the Republic's famous trading district — keeps its historic name.

Nobody's balance changed; only the name on the notes. As always, Spenn is entirely fictional and has no real-world value.
`,T=`---
title: Rounds go monthly — and the All-Time BallerJottonians
date: 2026-11-30
tags: milestone, rounds, leaderboard
author: Tiny Mana Studios
summary: One round per month, 12 a year, with automatic wipe notices and a Top 100 All-Time board.
---

Jottonia now runs on **monthly rounds**. At midnight on the 1st (Los Angeles time) every portfolio is valued, honours are handed out and everyone restarts with the same Ꞩ1,000,000. That's 12 rounds a year.

**No surprise wipes.** The Treasury posts a notice in the Jottonia Times a week, three days, a day and an hour before each wipe, and you get a notification 24 hours out.

**Top 100 All-Time BallerJottonians.** Every Ꞩ you gain or lose in a round is added to your all-time score — so one lucky month won't carry you forever, but a consistent trader climbs steadily. Find it under Rich List → All-Time.

The round that's running now has been extended to the end of December and becomes the first monthly round.
`,N=`---
title: Phase 0 & the first playable slice
date: 2026-11-30
tags: milestone, economy, ui
author: Tiny Mana Studios
summary: The Republic has a constitution (BIBLE.md), a stock market, a newspaper and a gold chain shop. You can play the whole loop locally today.
---

Welcome to the first JotOS dev note.

## What shipped

- **The phone is the game.** JotOS boots from a splash screen into a home screen with widgets, a dock, a notification center, an app switcher and back/home navigation. Apps keep their state when you switch away.
- **Robin U** — a fictional brokerage with portfolio, watchlist, movers, search, stock pages with charts, and market orders with a transparent preview (bid/ask, slippage, fee).
- **Jottonia Times** — news generated from the *same* timeline that moves prices. Rumors are labelled, and later confirmed or denied.
- **Jotazon** — 20 ridiculous luxuries, from a souvenir tee to a deed to the Moon. Buying fame costs you on the leaderboard.
- **Bank of Jottonia** — a statement backed by a double-entry ledger that audits itself.
- **Rich List** — weekly rankings against simulated demo rivals, records, achievements and a season archive.

## Under the hood

The market is a deterministic, seeded simulation: market mood, sector moves, company events, bounded noise and bounded trading pressure. Every Penn is an integer and every movement is a balanced ledger entry. 54 automated tests cover determinism, order math, idempotency, the Sunday reset across daylight-saving changes, and a check that you can't pump a stock for profit.

## What's next

Phase 2 connects real accounts and a server so two citizens can trade in the same market. Before that, a few big numbers need sign-off: starting capital, reset time, tick speed and the fame formula. See \`DECISIONS.md\`.
`,R=`---
title: The Republic goes online
date: 2026-11-30
tags: milestone, multiplayer, server
author: Tiny Mana Studios
summary: Sign in with your email and trade in one shared market with real citizens. The market now runs on the Republic's servers every minute, even while everyone is asleep.
---

Phase 2 is here: **JotOS is multiplayer.**

## What's new

- **Sign in with your email.** Tap *Become a Citizen*, enter your email and open the link we send you. No password.
- **One shared market.** Every citizen sees the same prices, the same news and the same Sunday deadline.
- **The market never sleeps.** A server worker advances the Jot-12 every minute, publishes the news and pays dividends, whether or not anyone is online.
- **Real Rich List.** This week's ranking is real citizens, all of whom started with the same P1,000,000.
- **Sunday reset, for real.** At midnight Los Angeles time the week is archived, trophies are awarded and everyone starts again.

## Fair play

Every trade, purchase and dividend is checked and recorded on the server in a double-entry ledger. Prices come from the server, never from your phone. Repeating a request can never double-charge you. Hidden market internals (like whether a rumor is true) never leave the server.

## Still here

The **offline demo** with simulated rivals is still on the title screen if you'd rather play solo.

## Next

Friend leagues with invite codes, more companies and luxuries, and a balance pass on the economy.
`,J=`---
title: Leagues, alerts and twelve new companies
date: 2026-11-30
tags: milestone, multiplayer, economy
author: Tiny Mana Studios
summary: Start a private league with your friends, set price alerts, and meet twelve new companies that just listed on the Jottonia Exchange.
---

Phase 3 has begun.

## Friend leagues

Open the **Rich List → Friends** tab, start a league and tap **Share invite**. Friends who open the link land straight on the join screen (even if they still need to sign in first). League standings use this week's net worth — everyone still starts each Sunday with the same P1,000,000.

## Price alerts

On any stock page in Robin U, tap the bell and choose *Rises to* or *Falls to*. You'll get one notification when the price crosses your level.

## Twelve new listings

Hivemind Robotics, Fizzion Power, Marina Yachtworks, Goldrush Mining and eight more joined the Jottonia Exchange today. They listed at their IPO price — their charts start from the opening bell, because the Republic doesn't invent history.

## Twenty new luxuries

From the JotWatch Ultra to a Mountain Castle, a Personal Submarine and a Solid Gold Toilet.

## A fairer market

The market used to drift upward about 3% a week no matter what you did. Company news is now balanced and the Senate occasionally passes a surprise Luxury Tax, so picking well actually matters.

## Coming up

More companies and goods, and polish from playtesting feedback.
`,E=`---
title: Robin U gets the modern broker look
date: 2026-11-30
tags: robin-u, design
author: Tiny Mana Studios
summary: Black screen, one big number, a line you can drag, and swipe up to buy. The pun is complete.
---

Robin U was always a joke about modern commission-free trading apps, so now it looks the part. Your balance is one big number on a black screen. Drag your finger along the chart and the number follows. On a good day the whole app glows green; on a bad day it turns orange-red.

Buying is a full-screen ticket: pick your shares, check the estimated cost, tap **Review order**, then **swipe up to submit**. Keyboard players can press Enter.

It's a parody with our own robin-in-a-mortarboard mark. It has no connection to any real brokerage, and Spenn is still worth exactly nothing in the real world.
`,P=`---
title: A thousand companies on the Jottonia Exchange
date: 2026-11-30
tags: milestone, economy, robin-u
author: Tiny Mana Studios
summary: Eleven sectors, fifty industries, mega caps to penny stocks — and a screener to find them.
---

The Jottonia Exchange just got a lot bigger. **1,000 companies** now trade in the online Republic, spread across **eleven sectors** modelled on how real stock exchanges are organised: tech, health care, financials, consumer brands, staples, communication, industrials, energy, materials, utilities and real estate.

**Size matters.** Mega caps are deep and steady and report earnings every week. Penny stocks are thin and jumpy — a big order moves the price against you, and a single headline can double (or halve) them. They report once every four weeks.

**Fundamentals.** Every stock now shows its P/E, earnings per share, revenue, margin and debt. Earnings reports update EPS, so a cheap stock can get cheaper — or suddenly look like a bargain.

**Finding things.** Robin U has a new **Markets** screen: filter by sector, size and industry, then sort by market cap, today's gainers and losers, P/E or dividend. The Jottonia Times has a new **Wire** section so small-company news doesn't bury the big stories.

Every company is fictional and generated from original word lists, and every price comes from the live simulation, so no history is invented.
`,_=`# Dev notes

Every \`*.md\` file in this folder (except this README) becomes a post on the JotOS website's
**Dev Notes** section, newest first. Start each file with a small front-matter block:

\`\`\`
---
title: Your headline
date: 2026-11-30
tags: economy, ui
author: Tiny Mana Studios
summary: One-sentence teaser shown on the card.
---

Body in simple Markdown: paragraphs, ## headings, - bullet lists, **bold**, *italic*, \`code\` and [links](https://example.com).
\`\`\`

Name files \`YYYY-MM-DD-short-slug.md\`. Raw HTML is not rendered (it is escaped) so posts are safe to paste.
`,O=[{title:"The phone is the game",body:"JotOS is a complete fictional smartphone — home screen, widgets, notifications, app switching — built for portrait play on any device.",icon:"id",status:"live"},{title:"Robin U trading",body:"Research 12 satirical companies, read the chart, preview your order and trade on a living market that keeps moving while you are away.",icon:"chart",status:"live"},{title:"News that moves markets",body:"The Jottonia Times reports earnings, scandals, launches and rumors from the same timeline that drives prices.",icon:"news",status:"live"},{title:"Buy ridiculous things",body:"Gold chains, superyachts, private islands and a deed to the Moon. Fame or fortune — you rarely get both.",icon:"bag",status:"live"},{title:"Monthly rounds",body:"At midnight on the 1st (Los Angeles time) the round is archived, honours are awarded and everyone starts equal again. The Jottonia Times announces every wipe 7 days, 3 days, 24 hours and 1 hour ahead.",icon:"calendar",status:"live"},{title:"Rich List & Hall of Fame",body:"Rank by net worth, return and fame. Lifetime achievements and titles persist forever.",icon:"trophy",status:"live"},{title:"Online multiplayer",body:"Real citizens in one shared market. Sign in with your email; every trade runs on the Republic’s servers.",icon:"globe",status:"live"},{title:"VIP Lists",body:"Start your own VIP List, send VIP passes to your friends and see who really runs Jottonia.",icon:"people",status:"live"},{title:"Jotheby's, Jot Motors, Jotbnb",body:"Auctions, cars and real estate — once the core economy is proven stable.",icon:"crown",status:"idea"}],A=[{phase:"Phase 0",title:"Foundations",status:"live",items:["Game bible & design docs","Economy model & assumptions","Architecture & schema proposal"]},{phase:"Phase 1",title:"Local vertical slice",status:"live",items:["JotOS shell","Robin U, Bank, Times, Jotazon, Rich List, Citizen ID","Seeded market & ledger","Round reset"]},{phase:"Phase 2",title:"Online Republic",status:"live",items:["Email sign-in","Authoritative server ledger","Market ticks every minute","Real citizens, one market"]},{phase:"Phase 3",title:"Balance & polish",status:"building",items:["24 companies & 40 goods (more coming)","VIP Lists ✓","Price alerts ✓","Balance pass ✓","Hardening"]},{phase:"Phase 4",title:"The wider Republic",status:"idea",items:["Auctions","Property & vehicles","Moderated social apps"]}],M=[{q:"Is this real money?",a:"No. Spenn (Ꞩ) is entirely fictional. There is no cash-out, no real-money purchase of currency and no wagering. Nothing in JotOS is investment advice."},{q:"Can I play right now?",a:"Yes. Tap Become a Citizen and sign in with your email to join the online season with real citizens. There is also an offline demo with simulated rivals that keeps everything on your device."},{q:"When does the round reset?",a:"Once a month — midnight on the 1st, America/Los_Angeles (12 rounds a year). The game shows the exact countdown, and the Times posts notices ahead of every wipe."},{q:"What carries over between rounds?",a:"Trophies, titles, achievements and your All-Time score (Spenn gained or lost across every round). Spenn, shares and possessions reset."},{q:"Do I have to stay online to earn?",a:"No. Markets and news keep moving while you are away; a two-minute check-in is a perfectly good way to play."},{q:"Who makes JotOS?",a:"Tiny Mana Studios. All names and branding are provisional."}],y=t=>t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function g(t){let a=y(t);return a=a.replace(/`([^`]+)`/g,"<code>$1</code>"),a=a.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>"),a=a.replace(/(^|[^*])\*([^*]+)\*/g,"$1<em>$2</em>"),a=a.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(i,r,s)=>`<a href="${/^(https?:\/\/|\.{0,2}\/|#)/.test(s)?s:"#"}" rel="noopener noreferrer">${r}</a>`),a}function L(t){const a=t.replace(/\r\n/g,`
`).split(`
`),i=[];let r=[],s=null,c=null;const l=()=>{r.length&&(i.push(`<p>${g(r.join(" "))}</p>`),r=[]),s&&(i.push(`<ul>${s.map(o=>`<li>${g(o)}</li>`).join("")}</ul>`),s=null)};for(const o of a){if(c){o.startsWith("```")?(i.push(`<pre><code>${y(c.join(`
`))}</code></pre>`),c=null):c.push(o);continue}if(o.startsWith("```")){l(),c=[];continue}const m=/^(#{1,4})\s+(.*)$/.exec(o);if(m){l();const d=Math.min(4,m[1].length+1);i.push(`<h${d}>${g(m[2])}</h${d}>`);continue}const n=/^\s*[-*]\s+(.*)$/.exec(o);if(n){r.length&&l(),(s??(s=[])).push(n[1]);continue}if(!o.trim()){l();continue}s&&l(),r.push(o.trim())}return c&&i.push(`<pre><code>${y(c.join(`
`))}</code></pre>`),l(),i.join(`
`)}function B(t,a){const i=t.split("/").pop().replace(/\.md$/,""),r=/^---\n([\s\S]*?)\n---\n?/.exec(a.replace(/\r\n/g,`
`)),s={};if(r)for(const l of r[1].split(`
`)){const o=l.indexOf(":");o>0&&(s[l.slice(0,o).trim()]=l.slice(o+1).trim())}const c=r?a.replace(/\r\n/g,`
`).slice(r[0].length):a;return{slug:i,title:s.title??i,date:s.date??i.slice(0,10),tags:(s.tags??"").split(",").map(l=>l.trim()).filter(Boolean),author:s.author??"Tiny Mana Studios",summary:s.summary??"",html:L(c)}}const I=Object.assign({"../../devlog/2026-11-30-meet-the-spenn.md":S,"../../devlog/2026-11-30-monthly-rounds.md":T,"../../devlog/2026-11-30-phase-0-and-1.md":N,"../../devlog/2026-11-30-phase-2-online.md":R,"../../devlog/2026-11-30-phase-3-leagues.md":J,"../../devlog/2026-11-30-robin-u-redesign.md":E,"../../devlog/2026-11-30-thousand-companies.md":P,"../../devlog/README.md":_}),p=Object.entries(I).filter(([t])=>!t.endsWith("README.md")).map(([t,a])=>B(t,a)).sort((t,a)=>a.date.localeCompare(t.date)||a.slug.localeCompare(t.slug)),b={live:"Playable now",building:"In development",planned:"Planned",idea:"Future idea"},u=[{src:"art/jottonia-panorama.webp",alt:"Jottonia key art: marble columns frame a sunset harbour with a capitol dome, skyline, superyacht and airship; a lion statue in sunglasses rests on gold bars.",caption:"Jottonia key art"},{src:v,alt:"JotOS start screen: glowing laurel P app icon (original currency mark), JotOS wordmark, Invest, Bank, Lifestyle and Jottonia icons, and a Press Enter to Begin button.",caption:"Start screen · Neon"},{src:f,alt:"JotOS splash: gold JotOS wordmark above a glowing sunrise over the night side of a planet.",caption:"Boot splash · Orbit"},{src:x,alt:"JotOS splash: gold JotOS wordmark and laurel P emblem (original currency mark) on deep emerald.",caption:"Boot splash · Emerald"},{src:"art/concept-title.webp",alt:"Title screen concept: Jottonia harbour at sunset with gold JotOS title and Become a Citizen button.",caption:"Title screen concept"}];function z(){const[t,a]=h.useState(()=>window.location.hash);return h.useEffect(()=>{const i=()=>a(window.location.hash);return window.addEventListener("hashchange",i),()=>window.removeEventListener("hashchange",i)},[]),t}function $({post:t}){return h.useEffect(()=>{window.scrollTo({top:0}),document.title=`${t.title} · JotOS Dev Notes`},[t]),e.jsxs("main",{className:"wrap post",children:[e.jsx("a",{className:"link",href:"#notes",children:"← All dev notes"}),e.jsxs("p",{className:"eyebrow",children:[new Date(`${t.date}T12:00:00Z`).toLocaleDateString(void 0,{year:"numeric",month:"long",day:"numeric"})," · ",t.author]}),e.jsx("h1",{children:t.title}),e.jsx("div",{className:"tags",children:t.tags.map(a=>e.jsx("span",{className:"tag",children:a},a))}),e.jsx("article",{className:"prose",dangerouslySetInnerHTML:{__html:t.html}}),e.jsx("a",{className:"btn-gold",href:"play/",children:"Play JotOS"})]})}function F(){var m;const t=z(),[a,i]=h.useState(null),[r,s]=h.useState(null),c=h.useMemo(()=>[...new Set(p.flatMap(n=>n.tags))].sort(),[]),l=(m=/^#\/notes\/(.+)$/.exec(t))==null?void 0:m[1],o=l?p.find(n=>n.slug===decodeURIComponent(l)):void 0;return h.useEffect(()=>{o||(document.title="JotOS · The Investor’s Republic")},[o]),e.jsxs(e.Fragment,{children:[e.jsxs("header",{className:"topbar",children:[e.jsxs("a",{className:"brand",href:"#top","aria-label":"JotOS home",children:[e.jsx(w,{size:30}),e.jsx("span",{children:"JotOS"})]}),e.jsxs("nav",{"aria-label":"Site",children:[e.jsx("a",{href:"#features",children:"Features"}),e.jsx("a",{href:"#roadmap",children:"Roadmap"}),e.jsx("a",{href:"#notes",children:"Dev Notes"}),e.jsx("a",{href:"#faq",children:"FAQ"})]}),e.jsx("a",{className:"btn-gold small",href:"play/",children:"Play"})]}),o?e.jsx($,{post:o}):e.jsxs("main",{id:"top",children:[e.jsxs("section",{className:"hero",children:[e.jsx("img",{src:"art/jottonia-panorama.webp",alt:u[0].alt,width:1672,height:941}),e.jsxs("div",{className:"hero-copy wrap",children:[e.jsx("p",{className:"eyebrow",children:"A Tiny Mana Studios game · Friends Beta"}),e.jsx("h1",{children:"Become somebody in the Investor’s Republic."}),e.jsx("p",{className:"lede",children:"JotOS is the phone of Jottonia — a fictional nation where you read the news, trade satirical stocks, buy absurd luxuries and race your friends up the monthly Rich List. On the 1st of every month everyone starts equal again — and every round counts toward the Top 100 All-Time BallerJottonians."}),e.jsxs("div",{className:"cta",children:[e.jsx("a",{className:"btn-gold",href:"play/",children:"Play the demo"}),e.jsx("a",{className:"btn-ghost",href:"#notes",children:"Read the dev notes"})]}),e.jsx("p",{className:"fine",children:"Online season now open · sign in or play as a guest · Spenn is fictional and has no real-world value."})]})]}),e.jsxs("section",{id:"features",className:"wrap",children:[e.jsx("h2",{children:"Inside JotOS"}),e.jsx("p",{className:"sub",children:"Built to be enjoyable in a two-minute check-in or a long trading session."}),e.jsx("div",{className:"cards",children:O.map(n=>e.jsxs("article",{className:"feature",children:[e.jsx("span",{className:"ico",children:e.jsx(j,{name:n.icon,size:26})}),e.jsx("span",{className:`status s-${n.status}`,children:b[n.status]}),e.jsx("h3",{children:n.title}),e.jsx("p",{children:n.body})]},n.title))})]}),e.jsxs("section",{className:"wrap loop",children:[e.jsx("h2",{children:"The loop"}),e.jsx("ol",{children:["Receive your Ꞩ1,000,000 citizen grant","Read the Jottonia Times","Make an investment on Robin U","Buy something ridiculous on Jotazon","Watch your net worth and fame move","Climb the Rich List before the round ends"].map((n,d)=>e.jsxs("li",{children:[e.jsx("span",{className:"n",children:d+1}),n]},n))})]}),e.jsxs("section",{id:"roadmap",className:"wrap",children:[e.jsx("h2",{children:"Roadmap"}),e.jsx("div",{className:"roadmap",children:A.map(n=>e.jsxs("article",{className:`phase s-${n.status}`,children:[e.jsx("p",{className:"eyebrow",children:n.phase}),e.jsx("h3",{children:n.title}),e.jsx("span",{className:`status s-${n.status}`,children:b[n.status]}),e.jsx("ul",{children:n.items.map(d=>e.jsx("li",{children:d},d))})]},n.phase))})]}),e.jsxs("section",{id:"notes",className:"wrap",children:[e.jsx("h2",{children:"Dev Notes"}),e.jsx("p",{className:"sub",children:"Progress reports from the Ministry of Game Development."}),c.length>1&&e.jsxs("div",{className:"tagbar",role:"group","aria-label":"Filter by tag",children:[e.jsx("button",{"aria-pressed":a===null,onClick:()=>i(null),children:"All"}),c.map(n=>e.jsx("button",{"aria-pressed":a===n,onClick:()=>i(n),children:n},n))]}),e.jsxs("div",{className:"notes",children:[p.filter(n=>!a||n.tags.includes(a)).map(n=>e.jsxs("a",{className:"note-card",href:`#/notes/${n.slug}`,children:[e.jsx("p",{className:"eyebrow",children:n.date}),e.jsx("h3",{children:n.title}),e.jsx("p",{children:n.summary}),e.jsx("div",{className:"tags",children:n.tags.map(d=>e.jsx("span",{className:"tag",children:d},d))})]},n.slug)),p.length===0&&e.jsx("p",{className:"sub",children:"No notes yet."})]})]}),e.jsxs("section",{className:"wrap",children:[e.jsx("h2",{children:"Gallery"}),e.jsx("p",{className:"sub",children:"Concept art and splash screens (provisional, pending rights review)."}),e.jsx("div",{className:"gallery",children:u.map((n,d)=>e.jsxs("button",{onClick:()=>s(d),"aria-label":`View ${n.caption}`,children:[e.jsx("img",{src:n.src,alt:n.alt,loading:"lazy"}),e.jsx("span",{children:n.caption})]},n.src))})]}),e.jsxs("section",{id:"faq",className:"wrap",children:[e.jsx("h2",{children:"FAQ"}),M.map(n=>e.jsxs("details",{className:"faq",children:[e.jsx("summary",{children:n.q}),e.jsx("p",{children:n.a})]},n.q))]}),e.jsxs("section",{className:"wrap final",children:[e.jsx(w,{size:56}),e.jsx("p",{className:"motto",children:"In Gold We Trust"}),e.jsx("a",{className:"btn-gold",href:"play/",children:"Become a Citizen"})]})]}),e.jsxs("footer",{className:"wrap footer",children:[e.jsx("span",{children:"© Tiny Mana Studios · JotOS, Jottonia and all names are provisional working titles."}),e.jsx("span",{children:"A game with fictional currency only. No real-money trading, wagering or cash-out."}),e.jsx("span",{children:"In honour of Jahn Otto Andersen, creator of the original Jottonia."})]}),r!==null&&e.jsxs("div",{className:"lightbox",role:"dialog","aria-modal":"true","aria-label":u[r].caption,onClick:()=>s(null),onKeyDown:n=>n.key==="Escape"&&s(null),children:[e.jsx("img",{src:u[r].src,alt:u[r].alt}),e.jsx("button",{autoFocus:!0,onClick:()=>s(null),children:"Close"})]})]})}k(document.getElementById("root")).render(e.jsx(h.StrictMode,{children:e.jsx(F,{})}));
