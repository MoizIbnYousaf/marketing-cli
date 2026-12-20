'use strict';
// Keep planning pure so an inspection or --dry-run cannot write to Typefully.
const { isDeepStrictEqual } = require('node:util');
const supported = ['x', 'linkedin', 'threads', 'bluesky', 'mastodon'];
const enabled = (draft) => Object.keys(draft.platforms || {}).filter((key) => draft.platforms[key]?.enabled);
const profile = (url) => {
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' ||
    parsed.pathname === '/' ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw Error('Supply the full HTTPS profile URL from social-sets:get.');
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
};
const flags = {
  append: 'boolean',
  share: 'boolean',
  'use-default': 'boolean',
  'dry-run': 'boolean',
  'clear-media': 'boolean',
  'confirm-scheduled': 'boolean',
  unschedule: 'boolean',
};

function timing(args) {
  if ([args.schedule, args.plan, args.unschedule].filter((v) => v !== undefined).length > 1) {
    throw Error('Choose exactly one of --schedule, --plan or --unschedule.');
  }
  if (args.unschedule) return { publish_at: null };
  if (args.schedule === undefined && args.plan === undefined) return {};
  const time = args.plan ?? args.schedule;
  if (
    time !== 'next-free-slot' &&
    !(time === 'now' && args.schedule) &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(time) ||
      !Number.isFinite(Date.parse(time)) ||
      !Number.isFinite(Date.parse(time.slice(0, 10))) ||
      !new Date(time.slice(0, 10)).toISOString().startsWith(time.slice(0, 10)) ||
      Date.parse(time) <= Date.now())
  ) {
    throw Error('Use next-free-slot or a future ISO datetime with timezone. Only --schedule accepts now.');
  }
  return args.plan ? { plan_at: time } : { publish_at: time };
}

function assertProfile(set, setId, platforms, expected) {
  if (platforms.length !== 1) throw Error('--expect-profile requires exactly one target platform.');
  const actual = set.platforms?.[platforms[0]]?.profile_url;
  if (String(set.id) !== String(setId) || !actual || profile(actual) !== profile(expected)) {
    throw Error(
      'Connected profile mismatch. Review social-sets:get, including /company/ versus /in/ for LinkedIn.',
    );
  }
}

// GET returns nullable fields (including linkedin_reshare_urn) absent from the
// ordinary PATCH schema. Leave unset fields out and preserve explicit false.
function editablePost(post) {
  if (post.linkedin_reshare_urn)
    throw Error('Edit LinkedIn reshares directly in Typefully to preserve the original post.');
  return Object.fromEntries(Object.entries(post).filter(([, value]) => value != null));
}

function planEdit(existing, args, texts, media, tags) {
  if (!['draft', 'planned', 'scheduled'].includes(existing.status) || existing.publish_state === 'in_progress') {
    throw Error('Draft is not editable. Recheck the current publishing state.');
  }
  if (args['expected-updated-at'] !== undefined && existing.updated_at !== args['expected-updated-at']) {
    throw Error('Draft changed since review. Fetch it again before editing.');
  }
  if (existing.status === 'scheduled' && !args['dry-run'] && !args['confirm-scheduled']) {
    throw Error(
      'This draft will auto-publish. Preview using --dry-run, then pass --confirm-scheduled after approval.',
    );
  }
  const body = timing(args);
  const targets = args.platform === undefined ? enabled(existing) : args.platform.split(',').map((p) => p.trim());
  if (args.platform !== undefined && targets.some((p) => !supported.includes(p)))
    throw Error('Unsupported platform.');
  if (
    (args.unschedule || args.plan || args.schedule) &&
    args.platform !== undefined &&
    !isDeepStrictEqual([...targets].sort(), enabled(existing).sort())
  ) {
    throw Error('Timing applies to the entire draft. Review every enabled platform first.');
  }
  if (args['clear-media'] && (args.media !== undefined || args.append))
    throw Error('Use --clear-media alone to remove attachments.');
  if (args.media !== undefined && !media?.length)
    throw Error('Supply one or more media IDs or explicitly use --clear-media.');
  if (args.append && !texts?.length) throw Error('--append requires text.');
  if (texts || media?.length || args['clear-media']) {
    if (!targets.length || targets.some((p) => !supported.includes(p)))
      throw Error('Specify --platform for a supported post platform.');
    body.platforms = {};
    for (const p of targets) {
      const prior = existing.platforms?.[p];
      const previous = (prior?.posts || []).map(editablePost);
      if (!prior?.enabled && (!texts || existing.status === 'scheduled')) {
        throw Error('Refusing to enable an additional platform on a scheduled or media-only edit.');
      }
      if (texts && !texts.length) throw Error('Draft text cannot be empty.');
      if (
        !args.append &&
        texts &&
        texts.length < previous.length &&
        !args['clear-media'] &&
        previous.slice(texts.length).some((post) => post.media_ids?.length)
      ) {
        throw Error(
          'A shortened thread would lose attachments. Preserve each post or explicitly use --clear-media.',
        );
      }
      const entries = texts ?? previous.map((post) => post.text);
      const changed = entries.map((text, index) => {
        const post = { ...(args.append ? {} : previous[index]), text };
        if (args['clear-media']) post.media_ids = [];
        if (index === 0 && media?.length) post.media_ids = media;
        return post;
      });
      const posts = args.append ? previous.concat(changed) : changed;
      if (!posts.length) throw Error('Specify text before attaching media.');
      const markers = (list) => list.flatMap((post) => post.text?.match(/<\/?typ:comment-thread\b[^>]*>/g) || []);
      if (!isDeepStrictEqual(markers(previous), markers(posts))) {
        throw Error('Preserve the comment thread markers from drafts:get.');
      }
      body.platforms[p] = { enabled: true, posts };
      if (prior?.settings) body.platforms[p].settings = prior.settings;
    }
  }
  if (args.title !== undefined) body.draft_title = args.title;
  if (args.notes !== undefined) body.scratchpad_text = args.notes;
  if (args.share) body.share = true;
  if (tags !== undefined) body.tags = tags;
  if (!Object.keys(body).length) throw Error('Supply a content, metadata or timing change.');
  return { body, targets };
}

function verifyEdit(original, body, actual) {
  const failures = [];
  if (actual.id !== original.id || actual.social_set_id !== original.social_set_id) failures.push('identity');
  if (body.publish_at === null) {
    if (actual.status !== 'draft' || actual.scheduled_date != null || actual.publish_state === 'in_progress')
      failures.push('unschedule');
  } else if (!body.publish_at && !body.plan_at) {
    if (
      actual.status !== original.status ||
      actual.scheduled_date !== original.scheduled_date ||
      actual.publish_state === 'in_progress'
    )
      failures.push('schedule');
  } else if (body.plan_at || body.publish_at !== 'now') {
    const time = body.plan_at || body.publish_at;
    if (
      actual.status !== (body.plan_at ? 'planned' : 'scheduled') ||
      !actual.scheduled_date ||
      (time !== 'next-free-slot' && Date.parse(actual.scheduled_date) !== Date.parse(time))
    )
      failures.push('date');
  } else if (actual.publish_state !== 'in_progress' && !['publishing', 'published'].includes(actual.status))
    failures.push('publication');
  const desired = { ...original.platforms, ...body.platforms };
  if (!isDeepStrictEqual(enabled({ platforms: desired }).sort(), enabled(actual).sort()))
    failures.push('platforms');
  for (const key of enabled({ platforms: desired })) {
    const before = desired[key],
      after = actual.platforms?.[key];
    const posts = (entry) => (entry?.posts || []).map((post) => ({ text: post.text, media: post.media_ids || [] }));
    if (
      !isDeepStrictEqual(posts(before), posts(after)) ||
      !isDeepStrictEqual(before.settings ?? null, after?.settings ?? null)
    )
      failures.push(key);
  }
  for (const field of ['draft_title', 'scratchpad_text']) {
    if (Object.hasOwn(body, field) && body[field] !== actual[field]) failures.push(field);
  }
  if (body.share && !actual.share_url) failures.push('share_url');
  if (body.tags && !isDeepStrictEqual([...body.tags].sort(), (actual.tags || []).map((t) => t.slug ?? t).sort()))
    failures.push('tags');
  if (failures.length)
    throw Error(
      'PATCH accepted but verification differed for ' + failures.join(', ') + '. Check drafts:get before retrying.',
    );
}
module.exports = { flags, timing, assertProfile, planEdit, verifyEdit };
