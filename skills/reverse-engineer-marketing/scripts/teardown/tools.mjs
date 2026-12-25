// Which tools a page runs or links to, by what its scripts, resources and links look like.

import { cmdDns } from './dns.mjs';
import { SCRIPT_STYLE } from './pages.mjs';
import { posInt } from './rows.mjs';
import { get, getPageOrArchive, readCaptures } from './web.mjs';

export const SIGNATURES = [
  { tool: 'Meta Pixel', group: 'ads', patterns: [/connect\.facebook\.net\/[^"']*fbevents\.js/, /\bfbq\(\s*['"]init/] },
  { tool: 'Google Ads', group: 'ads', patterns: [/googleadservices\.com\/pagead\/conversion/, /['"]AW-\d{6,}/] },
  { tool: 'Microsoft Ads (UET)', group: 'ads', patterns: [/bat\.bing\.com\/bat\.js/] },
  { tool: 'X Ads', group: 'ads', patterns: [/static\.ads-twitter\.com\/uwt\.js/, /\btwq\(\s*['"]/] },
  { tool: 'Reddit Ads', group: 'ads', patterns: [/redditstatic\.com\/ads\/pixel\.js/, /\brdt\(\s*['"]init/] },
  { tool: 'TikTok Pixel', group: 'ads', patterns: [/analytics\.tiktok\.com\/i18n\/pixel/, /\bttq\.load\(/] },
  { tool: 'LinkedIn Insight', group: 'ads', patterns: [/snap\.licdn\.com\/li\.lms-analytics/, /_linkedin_partner_id/] },
  { tool: 'Quora Pixel', group: 'ads', patterns: [/a\.quora\.com\/qevents\.js/] },
  { tool: 'Google Analytics', group: 'analytics', patterns: [/googletagmanager\.com\/gtag\/js\?id=G-/, /google-analytics\.com\/analytics\.js/] },
  { tool: 'Google Tag Manager', group: 'analytics', patterns: [/googletagmanager\.com\/gtm\.js/, /['"]GTM-[A-Z0-9]{4,}/] },
  { tool: 'Segment', group: 'analytics', patterns: [/cdn\.segment\.com\/analytics\.js/] },
  { tool: 'PostHog', group: 'analytics', patterns: [/i\.posthog\.com/, /app\.posthog\.com/, /posthog\.init\(/] },
  { tool: 'Mixpanel', group: 'analytics', patterns: [/cdn\.mxpnl\.com/, /mixpanel\.init\(/] },
  { tool: 'Amplitude', group: 'analytics', patterns: [/cdn\.amplitude\.com/] },
  { tool: 'Hotjar', group: 'analytics', patterns: [/static\.hotjar\.com/] },
  { tool: 'Microsoft Clarity', group: 'analytics', patterns: [/clarity\.ms\/tag/] },
  { tool: 'Optimizely', group: 'testing', patterns: [/cdn\.optimizely\.com/] },
  { tool: 'VWO', group: 'testing', patterns: [/visualwebsiteoptimizer\.com/] },
  { tool: 'Rewardful', group: 'referral', patterns: [/r\.wdfl\.co/] },
  { tool: 'PartnerStack', group: 'referral', patterns: [/partnerstack\.com\/[^"']*\.js/] },
  { tool: 'Tolt', group: 'referral', patterns: [/cdn\.tolt\.io/] },
  { tool: 'FirstPromoter', group: 'referral', patterns: [/cdn\.firstpromoter\.com/] },
  { tool: 'Dub', group: 'referral', patterns: [/dubcdn\.com\/analytics/] },
  { tool: 'Intercom', group: 'lifecycle', patterns: [/widget\.intercom\.io/, /js\.intercomcdn\.com/] },
  { tool: 'HubSpot', group: 'lifecycle', patterns: [/js\.hs-scripts\.com/, /js\.hsforms\.net/] },
  { tool: 'Customer.io', group: 'lifecycle', patterns: [/assets\.customer\.io/] },
  { tool: 'GrowthBook', group: 'testing', patterns: [/cdn\.growthbook\.io/, /growthbook/i] },
  { tool: 'Statsig', group: 'testing', patterns: [/statsig/i] },
  { tool: 'LaunchDarkly', group: 'testing', patterns: [/launchdarkly/i] },
  { tool: 'AB Tasty', group: 'testing', patterns: [/abtasty/i] },
  { tool: 'Convert', group: 'testing', patterns: [/convertexperiments\.com/] },
  { tool: 'Kameleoon', group: 'testing', patterns: [/kameleoon/i] },
  { tool: 'Shopify', group: 'ecommerce', patterns: [/cdn\.shopify\.com/, /Shopify\.theme/] },
  { tool: 'WooCommerce', group: 'ecommerce', patterns: [/woocommerce/i] },
  { tool: 'BigCommerce', group: 'ecommerce', patterns: [/bigcommerce\.com/] },
  { tool: 'Klaviyo', group: 'ecommerce', patterns: [/klaviyo\.com/] },
  { tool: 'Attentive', group: 'ecommerce', patterns: [/cdn\.attn\.tv/, /attentivemobile/i] },
  { tool: 'Postscript', group: 'ecommerce', patterns: [/postscript\.io/] },
  { tool: 'Yotpo', group: 'ecommerce', patterns: [/yotpo/i] },
  { tool: 'Okendo', group: 'ecommerce', patterns: [/okendo/i] },
  { tool: 'Judge.me', group: 'ecommerce', patterns: [/judge\.me/] },
  { tool: 'Loox', group: 'ecommerce', patterns: [/loox\.io/] },
  { tool: 'Rebuy', group: 'ecommerce', patterns: [/rebuyengine/i] },
  { tool: 'Recharge', group: 'ecommerce', patterns: [/rechargeapps|rechargepayments|rechargecdn/i] },
  { tool: 'Gorgias', group: 'ecommerce', patterns: [/gorgias/i] },
  { tool: 'Smile.io', group: 'ecommerce', patterns: [/smile\.io/] },
  { tool: 'Triple Whale', group: 'ecommerce', patterns: [/triplewhale|triple-whale/i] },
  { tool: 'Northbeam', group: 'ecommerce', patterns: [/northbeam/i] },
  { tool: 'Shop Pay', group: 'payments', patterns: [/shop\.app/] },
  { tool: 'Klarna', group: 'payments', patterns: [/klarna/i] },
  { tool: 'Afterpay', group: 'payments', patterns: [/afterpay/i] },
  { tool: 'Affirm', group: 'payments', patterns: [/affirm\.com\/js|cdn1\.affirm\.com/] },
  { tool: 'PriceSpider', group: 'retail', patterns: [/pricespider/i] },
  { tool: 'Destini', group: 'retail', patterns: [/destini\.co/] },
  { tool: 'CallRail', group: 'call-tracking', patterns: [/cdn\.callrail\.com/] },
  { tool: 'CallTrackingMetrics', group: 'call-tracking', patterns: [/tctm\.co/] },
  { tool: 'Invoca', group: 'call-tracking', patterns: [/invocacdn/i] },
  { tool: 'WhatConverts', group: 'call-tracking', patterns: [/whatconverts/i] },
  { tool: 'ServiceTitan', group: 'local', patterns: [/servicetitan/i] },
  { tool: 'Housecall Pro', group: 'local', patterns: [/housecallpro/i] },
  { tool: 'Jobber', group: 'local', patterns: [/getjobber\.com/] },
  { tool: 'Podium', group: 'local', patterns: [/podium\.com/] },
  { tool: 'Birdeye', group: 'local', patterns: [/birdeye/i] },
  { tool: 'Zocdoc', group: 'healthcare', patterns: [/zocdoc/i] },
  { tool: 'NexHealth', group: 'healthcare', patterns: [/nexhealth/i] },
  { tool: 'Lawmatics', group: 'legal', patterns: [/lawmatics/i] },
  { tool: 'Clio', group: 'legal', patterns: [/clio\.com|goclio/i] },
  { tool: 'IDX Broker', group: 'real-estate', patterns: [/idxbroker/i] },
  { tool: 'kvCORE', group: 'real-estate', patterns: [/kvcore/i] },
  { tool: 'Follow Up Boss', group: 'real-estate', patterns: [/followupboss/i] },
  { tool: 'Dealer.com', group: 'automotive', patterns: [/dealer\.com/] },
  { tool: 'DealerInspire', group: 'automotive', patterns: [/dealerinspire/i] },
  { tool: 'OpenTable', group: 'hospitality', patterns: [/opentable/i] },
  { tool: 'Resy', group: 'hospitality', patterns: [/resy\.com/] },
  { tool: 'SevenRooms', group: 'hospitality', patterns: [/sevenrooms/i] },
  { tool: 'Toast', group: 'hospitality', patterns: [/toasttab/i] },
  { tool: 'SynXis', group: 'hospitality', patterns: [/synxis/i] },
  { tool: 'Classy', group: 'nonprofit', patterns: [/classy\.org/] },
  { tool: 'Givebutter', group: 'nonprofit', patterns: [/givebutter/i] },
  { tool: 'Donorbox', group: 'nonprofit', patterns: [/donorbox/i] },
  { tool: 'Fundraise Up', group: 'nonprofit', patterns: [/fundraiseup/i] },
  { tool: 'Piano', group: 'media', patterns: [/piano\.io|tinypass/i] },
  { tool: 'Memberful', group: 'media', patterns: [/memberful/i] },
  { tool: 'WalletConnect', group: 'crypto', patterns: [/walletconnect/i] },
  { tool: 'Mindbody', group: 'fitness', patterns: [/mindbodyonline|healcode/i] },
  { tool: 'ClassPass', group: 'fitness', patterns: [/classpass/i] },
  { tool: 'Glofox', group: 'fitness', patterns: [/glofox/i] },
  { tool: 'Mariana Tek', group: 'fitness', patterns: [/marianatek/i] },
  { tool: 'Zen Planner', group: 'fitness', patterns: [/zenplanner/i] },
  { tool: 'BackerKit', group: 'hardware', patterns: [/backerkit\.com/i] },
  { tool: 'Eventbrite', group: 'events', patterns: [/eventbrite/i] },
  { tool: 'Ticketmaster', group: 'events', patterns: [/ticketmaster/i] },
  { tool: 'AXS', group: 'events', patterns: [/\baxs\.com/i] },
  { tool: 'DICE', group: 'events', patterns: [/dice\.fm/i] },
  { tool: 'Tixr', group: 'events', patterns: [/tixr\.com/i] },
  { tool: 'Steam', group: 'games', patterns: [/store\.steampowered\.com/i] },
  { tool: 'Kickstarter', group: 'hardware', patterns: [/kickstarter\.com/i] },
  { tool: 'Indiegogo', group: 'hardware', patterns: [/indiegogo\.com/i] },
];

// Only executable scripts and resource URLs are scanned, so a tool named in page copy, JSON-LD, or a plain link
// isn't mistaken for an installed one.
function scriptSurface(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>[\s\S]*?<\/script[^>]*>/gi)]
    .filter(m => !/\btype=["']?(?:application\/(?:ld\+)?json|text\/(?:template|html|x-template))/i.test(m[1]))
    .map(m => m[0]);
  const urls = [...html.matchAll(/<(?!a\b)[a-z][\w-]*\b[^>]*?\b(?:src|href|data-src|action)=["']([^"']+)["']/gi)].map(m => m[1]);
  return [...scripts, ...urls].join('\n');
}

function linkSurface(html) {
  return [...html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/gi)].map(m => m[1]).join('\n');
}

export function detectTools(html) {
  const surface = scriptSurface(html);
  return SIGNATURES.filter(s => s.patterns.some(p => p.test(surface))).map(s => s.tool);
}

// Tools reached only through ordinary links, such as a reservation or ticket button. A link is not an installation.
export function detectLinkedTools(html) {
  const installed = new Set(detectTools(html));
  const surface = linkSurface(html);
  return SIGNATURES.filter(s => !installed.has(s.tool) && s.patterns.some(p => p.test(surface))).map(s => s.tool);
}

export async function cmdStack(domain, opts) {
  const firstSeen = {};
  const lastSeen = {};
  let firstMonth = null;
  const read = await readCaptures(`${domain}/`, posInt(opts.months, 24, 'months'), (html, { month }) => {
    firstMonth ??= month;
    for (const tool of detectTools(html)) {
      firstSeen[tool] ??= month;
      lastSeen[tool] = month;
    }
  });
  let live = null;
  try { live = detectTools(await get(`https://${domain}/`)); } catch {}
  const tools = SIGNATURES.map(s => s.tool)
    .filter(t => firstSeen[t] || live?.includes(t))
    .map(tool => ({
      tool,
      group: SIGNATURES.find(s => s.tool === tool).group,
      first_seen: firstSeen[tool] || null,
      present_at_start: Boolean(firstSeen[tool]) && firstSeen[tool] === firstMonth,
      last_seen_archive: lastSeen[tool] || null,
      live_now: live && live.includes(tool),
    }));
  return {
    domain,
    pulled: new Date().toISOString().slice(0, 10),
    ...read,
    note: 'first_seen is the first monthly archive capture containing the script; the tool may predate it. present_at_start means it was already there at the start of the window. Scripts loaded only through a tag manager, or after consent, will not show, so live_now false is not proof of absence. live_now null means the live page could not be read.',
    tools,
  };
}

function schemaTypes(html) {
  const types = new Set();
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const t of m[1].matchAll(/"@type"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) {
      for (const v of t[1].matchAll(/"([^"]+)"/g)) types.add(v[1]);
    }
  }
  return [...types];
}

// Each rule adds weight to an industry pack when its pattern appears in the page, its scripts, or its schema types.
const INDUSTRY_RULES = [
  { pack: 'ecommerce-dtc', tools: ['Shopify', 'WooCommerce', 'BigCommerce', 'Klaviyo', 'Recharge', 'Yotpo', 'Okendo', 'Rebuy'], text: [/add to cart/i, /\/products\//, /free shipping/i], schema: [], weakSchema: ['Product', 'Offer'] },
  { pack: 'saas', tools: ['Segment', 'Intercom', 'PostHog', 'Mixpanel', 'Amplitude'], text: [/start (your )?free trial/i, /book a demo/i, /sign up free/i, /per (user|seat)/i], weakText: [/integrations/i], schema: ['SoftwareApplication', 'WebApplication'] },
  { pack: 'cpg-food-beverage', tools: ['PriceSpider', 'Destini'], text: [/where to buy/i, /find (us )?in stores/i, /nutrition facts/i, /ingredients/i], schema: [] },
  { pack: 'retail', tools: [], text: [/store locator/i, /find a store/i, /store hours/i, /pick ?up in store/i], schema: ['Store', 'ClothingStore', 'DepartmentStore'] },
  { pack: 'local-services', tools: ['CallRail', 'CallTrackingMetrics', 'ServiceTitan', 'Housecall Pro', 'Jobber', 'Podium', 'Birdeye'], text: [/free estimate/i, /service area/i, /licensed (and|&) insured/i, /24\/7 emergency/i, /financing available/i], schema: ['HomeAndConstructionBusiness', 'Plumber', 'HVACBusiness', 'RoofingContractor', 'Electrician', 'LocalBusiness'] },
  { pack: 'healthcare', tools: ['Zocdoc', 'NexHealth'], text: [/book an appointment/i, /insurance (we )?accept/i, /new patients/i, /telehealth/i], schema: ['MedicalClinic', 'Dentist', 'Physician', 'MedicalBusiness', 'MedicalOrganization'] },
  { pack: 'legal-professional-services', tools: ['Lawmatics', 'Clio'], text: [/free consultation/i, /attorney advertising/i, /practice areas/i, /\bCPA\b/], schema: ['LegalService', 'Attorney', 'AccountingService'] },
  { pack: 'real-estate', tools: ['IDX Broker', 'kvCORE', 'Follow Up Boss'], text: [/\bMLS\b/, /homes for sale/i, /what'?s my home worth/i, /listings/i], schema: ['RealEstateAgent', 'RealEstateListing'] },
  { pack: 'finance', tools: [], text: [/member FDIC/i, /\bNMLS\b/, /\bAPY\b/, /\bSIPC\b/, /credit score/i], schema: ['FinancialService', 'BankOrCreditUnion', 'InsuranceAgency'] },
  { pack: 'crypto-web3', tools: ['WalletConnect'], text: [/connect wallet/i, /tokenomics/i, /governance token/i, /on-?chain/i, /\bstaking\b/i], schema: [] },
  { pack: 'manufacturing-industrial', tools: [], text: [/request a quote/i, /\bRFQ\b/, /spec sheet/i, /\bCAD\b/, /ISO 9001/i, /find a distributor/i], schema: [] },
  { pack: 'automotive', tools: ['Dealer.com', 'DealerInspire'], text: [/new inventory/i, /used inventory/i, /\bVIN\b/, /schedule service/i, /trade-?in/i], schema: ['AutoDealer', 'AutoRepair', 'Car'] },
  { pack: 'agencies-b2b-services', tools: [], text: [/our work/i, /solutions partner/i, /get a proposal/i], weakText: [/case studies/i, /\bclients\b/i], schema: ['ProfessionalService'] },
  { pack: 'nonprofit', tools: ['Classy', 'Givebutter', 'Donorbox', 'Fundraise Up'], text: [/donate/i, /501\(c\)\(3\)/i, /tax-deductible/i], schema: ['NGO', 'NonprofitOrganization'] },
  { pack: 'marketplaces', tools: [], text: [/become a (seller|host|tasker|provider|driver)/i, /list your/i, /for (providers|sellers|hosts)/i], schema: [] },
  { pack: 'mobile-apps-games', tools: [], text: [], weakText: [/apps\.apple\.com/, /play\.google\.com\/store/, /download (on|the) (the )?app/i], schema: ['MobileApplication'] },
  { pack: 'education', tools: [], text: [/\benroll\b/i, /admissions/i, /\bcohort\b/i, /bootcamp/i, /tuition/i], schema: ['EducationalOrganization', 'CollegeOrUniversity', 'Course'] },
  { pack: 'hospitality-travel', tools: ['OpenTable', 'Resy', 'SevenRooms', 'Toast', 'SynXis'], text: [/book (a table|your stay)/i, /make a reservation/i, /check-?in date/i, /order online/i, /view (our )?menu/i], schema: ['Hotel', 'LodgingBusiness', 'Restaurant', 'TouristTrip'] },
  { pack: 'insurance', tools: [], text: [/underwritten by/i, /policyholders?/i, /file a claim/i, /find an agent/i, /compare (quotes|rates)/i, /Medicare Advantage/i], weakText: [/get a (free )?quote/i, /\bpremiums?\b/i], schema: ['InsuranceAgency'] },
  { pack: 'fitness-wellness', tools: ['Mindbody', 'ClassPass', 'Glofox', 'Mariana Tek', 'Zen Planner'], text: [/unlimited (classes|membership)/i, /first class free/i, /free (first )?class/i, /class schedule/i, /personal training/i, /intro offer/i, /find a studio/i, /book a class/i], weakText: [/\bworkouts?\b/i], schema: ['ExerciseGym', 'HealthClub', 'SportsActivityLocation'] },
  { pack: 'consumer-hardware', tools: ['Kickstarter', 'Indiegogo', 'BackerKit'], text: [/tech specs/i, /what'?s in the box/i, /backed on kickstarter/i, /warranty registration/i], weakText: [/pre-?order/i, /ships in/i], schema: [] },
  { pack: 'solar-home-energy', tools: [], text: [/solar (panels?|energy|installation|installer)/i, /\$0 down/i, /net metering/i, /battery (storage|backup)/i, /heat pumps?/i, /\bPPA\b/], weakText: [/tax credit/i, /\bkWh\b/], schema: [], weakSchema: ['HomeAndConstructionBusiness'] },
  { pack: 'care-services', tools: [], text: [/assisted living/i, /memory care/i, /home care/i, /in-home (care|assessment)/i, /senior living/i, /child ?care|daycare|preschool/i, /medicare-certified/i], weakText: [/schedule a tour/i], schema: ['ChildCare'], weakSchema: ['MedicalBusiness'] },
  { pack: 'franchising', tools: [], text: [/own a franchise/i, /franchise opportunit/i, /franchise fee/i, /\bFDD\b/, /territories available/i, /discovery day/i, /initial investment/i], weakText: [/independently owned and operated/i], schema: [] },
  { pack: 'logistics-transportation', tools: [], text: [/\bLTL\b/, /\bFTL\b/, /\b3PL\b/, /\bUSDOT\b/i, /\bMC[ #-]?\d{5,}/, /haul with us|drive for us|become a carrier/i, /track (a|your) shipment/i, /fulfillment center/i], weakText: [/freight/i, /\bCDL\b/], schema: [], weakSchema: ['MovingCompany'] },
  { pack: 'govtech-public-sector', tools: [], text: [/\bFedRAMP\b/, /\b(StateRAMP|GovRAMP|CJIS)\b/, /cooperative (purchasing|contract)/i, /\bGSA (schedule|MAS)\b/i, /Sourcewell|OMNIA Partners|NASPO|BuyBoard/i, /state and local government/i], weakText: [/public sector/i, /for government/i, /\bVPAT\b|Section 508/i, /school districts/i], schema: [], weakSchema: ['GovernmentOrganization'] },
  { pack: 'regulated-goods', tools: [], text: [/are you (21|18)( years of age)? or older/i, /contains nicotine/i, /\bdispensar(y|ies)\b/i, /dutchie|iheartjane|weedmaps|leafly/i, /\bFFL\b/, /ShipCompliant|Vinoshipper|Commerce7|WineDirect/i, /AgeChecker/i], weakText: [/must be 21/i, /age verification/i, /\bTHC\b/, /\bCBD\b/], schema: ['LiquorStore', 'Winery', 'Brewery', 'Distillery'] },
  { pack: 'gambling-betting', tools: [], text: [/sportsbook/i, /deposit match/i, /1-800-GAMBLER/i, /gambling problem/i, /no purchase necessary/i, /odds boost/i], weakText: [/promo code/i, /\bsweepstakes\b/i, /\b21\+/], schema: [] },
  { pack: 'games-pc-console', tools: ['Steam'], text: [/wishlist (it )?(on steam|now)/i, /store\.steampowered\.com\/app/, /\bplaytest\b/i], weakText: [/playstation|xbox|nintendo switch|eshop/i, /press kit/i, /discord\.gg/], schema: ['VideoGame', 'VideoGameSeries'] },
  { pack: 'events-entertainment', tools: ['Eventbrite', 'Ticketmaster', 'AXS', 'DICE', 'Tixr'], text: [/(buy|get) tickets/i, /buy passes/i, /\blineup\b/i, /presale/i, /on sale (now|date)/i, /early bird/i], weakText: [/\bspeakers\b/i], schema: ['MusicEvent', 'Festival', 'SportsEvent', 'TheaterEvent'], weakSchema: ['Event'] },
  { pack: 'media-creators', tools: ['Piano', 'Memberful'], text: [/become a (member|subscriber)/i, /\bepisodes?\b/i], weakText: [/subscribe to (our|the) newsletter/i, /\bpodcast\b/i], schema: ['NewsMediaOrganization', 'PodcastSeries'], weakSchema: ['NewsArticle'] },
];

export function detectIndustry({ html = '', tools = [], linked = [], cnames = [] }) {
  const types = schemaTypes(html);
  const text = html.replace(SCRIPT_STYLE, ' ');
  const scores = INDUSTRY_RULES.map(rule => {
    const reasons = [];
    for (const t of rule.tools) {
      if (tools.includes(t)) reasons.push(`script: ${t}`);
      else if (linked.includes(t)) reasons.push(`link: ${t}`);
    }
    const label = re => re.source.replace(/\\b|\\/g, '');
    for (const re of rule.text) if (re.test(text) || re.test(html)) reasons.push(`page: ${label(re)}`);
    for (const re of rule.weakText || []) if (re.test(text) || re.test(html)) reasons.push(`weak page: ${label(re)}`);
    for (const s of rule.schema) if (types.includes(s)) reasons.push(`schema: ${s}`);
    for (const s of rule.weakSchema || []) if (types.includes(s)) reasons.push(`weak schema: ${s}`);
    // Scripts and specific schema types count double; generic words and types count half.
    const weight = r => (r.startsWith('weak') ? 0.5 : r.startsWith('page') || r.startsWith('link') ? 1 : 2);
    const score = reasons.reduce((n, r) => n + weight(r), 0);
    return { pack: rule.pack, score, reasons };
  });
  if (cnames.some(c => /substack|beehiiv|ghost\.io/i.test(c))) {
    const media = scores.find(s => s.pack === 'media-creators');
    media.score += 2;
    media.reasons.push('dns: newsletter platform');
  }
  return scores.filter(s => s.score >= 1).sort((a, b) => b.score - a.score).slice(0, 3);
}

export async function cmdDetect(domain) {
  const { html, source } = await getPageOrArchive(`https://${domain}/`);
  const tools = detectTools(html);
  const linked = detectLinkedTools(html);
  const cnames = await cmdDns(domain).then(found => found.subdomains.map(s => s.cname), () => []);
  const packs = detectIndustry({ html, tools, linked, cnames });
  return {
    domain,
    pulled: new Date().toISOString().slice(0, 10),
    source,
    note: 'Heuristic. Confirm the industry with the user, then load references/industries-guide.md (<pack>). A company can fit two packs (a marketplace for local services).',
    packs,
    tools,
    linked_tools: linked,
    schema_types: schemaTypes(html),
  };
}
