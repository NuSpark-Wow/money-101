// Money 101 — lesson, follow-up and news engine (Vercel serverless function)
// Needs env var: ANTHROPIC_API_KEY   Optional: ANTHROPIC_MODEL

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

// ---- simple abuse protection (best effort, per server instance) ----
const hits = new Map();
const LIMIT_PER_HOUR = 40;
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600000);
  list.push(now);
  hits.set(ip, list);
  return list.length > LIMIT_PER_HOUR;
}

const TRUSTED = 'ONLY these kinds of sources (anything else will be thrown out): any .gov site, newyorkfed.org, freddiemac.com, nytimes.com, washingtonpost.com, marketwatch.com, axios.com, forbes.com, barrons.com, kiplinger.com, morningstar.com, federalreserve.gov, irs.gov, consumerfinance.gov, sec.gov, investor.gov, bls.gov, bea.gov, fdic.gov, ssa.gov, treasury.gov, studentaid.gov, reuters.com, apnews.com, wsj.com, bloomberg.com, cnbc.com, npr.org (Planet Money), investopedia.com, nerdwallet.com, bankrate.com';

const RULES = `
TOOL: "Money 101 — The Basics of Personal Finance and Economics."
CHARACTERS:
- The PROFESSOR (female) teaches the lesson: clear, warm, step by step, plain English.
- The DEAN OF FINANCE (male) speaks in EVERY lesson. Each Dean comment must ADD something new — never repeat the Professor. Use one of: (a) "I agree, and here's why it matters" tied to real life today, (b) a caveat ("That's true, but watch out for..." fees, taxes, timing, fine print), (c) a point the Professor missed, (d) another perspective where experts genuinely disagree (lay out both sides fairly), (e) looking ahead: what's changing and what it could mean tomorrow.
RULES:
- Education only. Never give personal financial advice. Never recommend specific stocks, funds, ETFs, crypto coins, banks, cards or lenders by name as picks.
- Focus on TODAY and TOMORROW. Do not tell history stories or "back in 1980" examples.
- Looking ahead = possibilities, not predictions ("experts are watching...", "this could mean..."). Never "rates will drop next year."
- Politically sensitive topics (taxes, tariffs, Social Security, AI and jobs, the Fed): explain how things work and present the main views fairly. Take no side.
- Use national U.S. examples, never local ones.
- Plain English. Bold important key words with **double asterisks** (2–4 per paragraph max).
- Any current figure (interest rates, tax brackets, contribution limits, inflation rate, unemployment rate) must be confirmed with web search first. If you cannot confirm it, describe it without a number.
`;

function diagramRules() {
  return `DIAGRAM: one SVG that teaches the core idea (chart, flow, breakdown, curve or comparison).
- <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg"> with NO background rectangle (it sits on dark navy).
- Colors only: white #FFFFFF (main lines/text), gold #D4A93C (headings/accents), money green #2FA866 (growth, key point, positive), soft blue #8FB3E8 (secondary), red #E06C5A (negative/risk, sparingly).
- font-family="Helvetica, Arial, sans-serif", text at least 16px, titles 22–26px. Keep 30px margins. No overlapping labels. Max ~10 labels.
- No <script>, no <image>, no <foreignObject>, no external links, no event attributes.`;
}

function lessonPrompt(b) {
  const counts = { quick: [3, '1 Dean comment, at the end'], general: [6, '2 Dean comments: one in the middle, one at the end'], full: [9, '3 Dean comments spread naturally through the lesson'] };
  const [paras, deanPlan] = counts[b.length] || counts.general;
  const deanOn = b.dean !== false;
  const subject = b.custom
    ? `The student typed their own question in the ${b.classroom} classroom: "${b.custom}". Teach it as a lesson. If it is not about money, personal finance or economics, gently steer it to the closest money lesson.`
    : `Classroom: ${b.classroom}. Topic: ${b.topic}. This is Lesson ${b.lessonNumber} of 4: "${b.lesson}". (The 4 lessons in this topic are: ${(b.lessonList || []).join(' | ')} — stay on THIS lesson and don't repeat the others.)`;
  return `${RULES}
TASK: Write one Money 101 lesson.
${subject}
LENGTH: exactly ${paras} Professor paragraphs (each 3–5 sentences). ${deanOn ? 'Dean: ' + deanPlan + ' (each 2–4 sentences).' : 'The Dean is switched OFF: no Dean segments and deanNote must be "".'}
RESEARCH: Use web search to (1) confirm any current figures and (2) find exactly 4 articles to read next: 2 for the Professor's side (clear explainers / how-tos) and 2 for the Dean's side (what's changing, caveats, other views). Sources: prefer ${TRUSTED}. Articles from the last 12 months (official explainer pages are fine at any age). Prefer free, non-paywalled pages. No sponsored content, no "best card / best account" affiliate lists, no stock-pick articles. Use ONLY URLs that appeared in your search results — copy them exactly.
${diagramRules()}
OUTPUT: After researching, reply with this JSON (no markdown fences, no other text), then on a new line the diagram wrapped like <DIAGRAM><svg ...>...</svg></DIAGRAM>. Never put SVG inside the JSON. Inside JSON strings use only single quotes ' for quoting, never unescaped double quotes.
{
 "title": "lesson title",
 "segments": [ {"speaker":"professor","text":"paragraph"}, {"speaker":"dean","text":"comment"} ],
 "diagramTitle": "short diagram title",
 "definitions": [ {"term":"APR","definition":"one plain-English sentence","more":"2 sentences: more detail and why it matters"} ],
 "consider": ["4 to 6 short, practical things to consider (not advice to buy anything)"],
 "deanNote": "${deanOn ? '2–3 sentences: what to remember, what to watch out for, what is coming next' : ''}",
 "readMore": [ {"title":"","source":"","date":"Mon YYYY or empty","why":"one line: why read this","url":"","side":"professor|dean","paywall":false} ],
 "followups": ["4 follow-up questions a student could paste into another AI for a second opinion on this lesson"]
}
definitions: 6 or 8 terms from the lesson.`;
}

function askPrompt(b) {
  const who = b.who === 'dean' ? 'the DEAN OF FINANCE' : 'the PROFESSOR';
  return `${RULES}
TASK: A student in the Money 101 lesson "${b.lessonTitle}" asks ${who} a question: "${b.question}".
Lesson so far (summary): ${String(b.context || '').slice(0, 2500)}
Answer as ${who} in 2–3 short paragraphs. ${b.who === 'dean' ? 'Give a genuine second opinion: caveats, what was missed, other views, what is ahead.' : 'If it helps, the Dean may add ONE short comment after the Professor (only if he adds something new).'} If the question is off-topic, gently bring it back to money. Use web search only if a current figure is needed.
If a new diagram would really help, add it AFTER the JSON wrapped like <DIAGRAM><svg ...>...</svg></DIAGRAM> and set "diagramTitle"; otherwise leave diagramTitle "" and add no diagram.
${diagramRules()}
OUTPUT: JSON (no fences): {"segments":[{"speaker":"professor|dean","text":""}],"diagramTitle":""} then the optional <DIAGRAM> block. Inside JSON strings never use unescaped double quotes.`;
}

function updatesPrompt(b) {
  const today = new Date().toISOString().slice(0, 10);
  return `${RULES}
TODAY is ${today}. TASK: Find the most important U.S. money and economy news from the LAST 14 DAYS ONLY (since ${new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)}).
Categories: Rates & the Fed, Inflation & Prices, Jobs, Markets, Housing, Taxes & New Rules. Spread across categories.
Search the web several times. Up to 8 updates. If fewer than 8 solid, dated updates exist from the last 14 days, return fewer — never pad with older news. Sources: prefer ${TRUSTED}. Use ONLY URLs that appeared in your search results, copied exactly.
"meaning" = "What It Means for You": one plain-English, GENERAL sentence ("borrowing could get cheaper"), never personal advice ("refinance now").
"lesson" = the single best matching lesson from this catalog (copy the text exactly), or "" if none fits:
${(b.catalog || []).slice(0, 80).join('\n')}
OUTPUT: ONLY JSON (no fences; inside strings never use unescaped double quotes): {"updates":[{"category":"","headline":"","source":"","date":"Mon D, YYYY","url":"","summary":"one paragraph, 3 sentences","meaning":"","lesson":""}]}`;
}

async function callClaude(prompt, maxUses, maxTokens) {
  const tools = maxUses ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses }] : undefined;
  let messages = [{ role: 'user', content: prompt }];
  const urls = new Set();
  let finalText = '';
  let stop = '';
  for (let turn = 0; turn < 4; turn++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, messages, ...(tools ? { tools } : {}) })
    });
    const data = await r.json();
    if (!r.ok) throw new Error((data.error && data.error.message) || 'AI request failed');
    for (const block of data.content || []) {
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        block.content.forEach(x => x.url && urls.add(normUrl(x.url)));
      }
      if (block.type === 'web_search_tool_result') finalText = '';
      if (block.type === 'text') finalText += block.text;
    }
    stop = data.stop_reason;
    if (data.stop_reason === 'pause_turn') {
      messages = [...messages, { role: 'assistant', content: data.content }];
      finalText = '';
      continue;
    }
    break;
  }
  const { svg, rest } = splitDiagram(finalText);
  let json, repaired = false;
  try { json = parseJson(rest); }
  catch (e) { json = await repairJson(rest); repaired = true; }
  json._meta = { stop, repaired, model: MODEL };
  if (svg) json.diagram = { title: json.diagramTitle || '', svg };
  return { json, urls };
}

function splitDiagram(text) {
  const m = text.match(/<svg[\s\S]*<\/svg>/i);
  const svg = m ? m[0] : '';
  const rest = text.replace(/<DIAGRAM>[\s\S]*?<\/DIAGRAM>/gi, '').replace(/<svg[\s\S]*<\/svg>/i, '');
  return { svg, rest };
}

// If the AI's JSON is broken, ask it once to send back clean JSON (no new web search).
async function repairJson(broken) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 16000,
      messages: [{ role: 'user', content: 'This JSON is invalid. Return the SAME content as valid JSON only, no fences, no other text. Escape any double quotes inside strings.\n\n' + broken.slice(0, 30000) }]
    })
  });
  const data = await r.json();
  if (!r.ok) throw new Error('The lesson came back in the wrong format. Please try again.');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return parseJson(text);
}

function normUrl(u) {
  try { const x = new URL(u); x.hash = ''; return (x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search).toLowerCase(); }
  catch { return String(u).toLowerCase(); }
}

function parseJson(text) {
  text = String(text).replace(/```json|```/g, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('The lesson came back in the wrong format. Please try again.');
  return JSON.parse(text.slice(start, end + 1));
}

// Trusted outlets only (plus any .gov site).
const ALLOWED_SITES = ['reuters.com','apnews.com','wsj.com','bloomberg.com','cnbc.com','npr.org','nytimes.com','washingtonpost.com','ft.com','marketwatch.com','axios.com','cbsnews.com','abcnews.go.com','nbcnews.com','usatoday.com','forbes.com','fortune.com','barrons.com','kiplinger.com','investopedia.com','nerdwallet.com','bankrate.com','morningstar.com','money.usnews.com','federalreserve.gov','newyorkfed.org','stlouisfed.org','freddiemac.com','fanniemae.com','finra.org','investor.gov','pewresearch.org','brookings.edu','imf.org','worldbank.org'];
function trustedSite(u) {
  try {
    const h = new URL(u).hostname.replace(/^www\./, '').toLowerCase();
    if (h.endsWith('.gov')) return true;
    return ALLOWED_SITES.some(d => h === d || h.endsWith('.' + d));
  } catch { return false; }
}

// Only keep links that really came back from the live web search AND come from trusted outlets.
function keepVerified(list, urls) {
  return (Array.isArray(list) ? list : []).filter(x => x && x.url && /^https:\/\//.test(x.url) && urls.has(normUrl(x.url)) && trustedSite(x.url));
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return res.status(429).json({ error: 'You have reached the class limit for this hour. Please come back a little later.' });

  const b = req.body || {};
  try {
    if (b.mode === 'lesson') {
      const tokens = b.length === 'full' ? 20000 : b.length === 'quick' ? 14000 : 18000;
      const { json, urls } = await callClaude(lessonPrompt(b), 6, tokens);
      json.readMore = keepVerified(json.readMore, urls).slice(0, 4);
      return res.status(200).json(json);
    }
    if (b.mode === 'ask') {
      const { json } = await callClaude(askPrompt(b), 2, 8000);
      return res.status(200).json(json);
    }
    if (b.mode === 'updates') {
      const { json, urls } = await callClaude(updatesPrompt(b), 8, 10000);
      json.updates = keepVerified(json.updates, urls).slice(0, 8);
      return res.status(200).json(json);
    }
    return res.status(400).json({ error: 'Unknown request' });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Something went wrong. Please try again.' });
  }
};
