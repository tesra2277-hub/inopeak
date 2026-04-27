export type ScoreInput = {
  keyword: string;
  channelName: string;
  description: string;
  subscriberCount: number;
  email: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
  latestActivityAt: string | null;
};

export type ScoreBreakdown = {
  email: number;
  subscribers: number;
  recentActivity: number;
  keywordRelevance: number;
  contactability: number;
  total: number;
};

export function calculateInfluencerScore(input: ScoreInput): ScoreBreakdown {
  const email = scoreEmail(input.email);
  const subscribers = scoreSubscribers(input.subscriberCount);
  const recentActivity = scoreRecentActivity(input.latestActivityAt);
  const keywordRelevance = scoreKeywordRelevance({
    keyword: input.keyword,
    channelName: input.channelName,
    description: input.description
  });
  const contactability = scoreContactability({
    email: input.email,
    instagramUrl: input.instagramUrl,
    websiteUrl: input.websiteUrl
  });

  return {
    email,
    subscribers,
    recentActivity,
    keywordRelevance,
    contactability,
    total: Math.min(100, email + subscribers + recentActivity + keywordRelevance + contactability)
  };
}

function scoreEmail(email: string | null) {
  return email && email !== "미확인" ? 20 : 0;
}

function scoreSubscribers(subscriberCount: number) {
  if (subscriberCount >= 100000) return 25;
  if (subscriberCount >= 50000) return 22;
  if (subscriberCount >= 10000) return 18;
  if (subscriberCount >= 1000) return 12;
  if (subscriberCount > 0) return 6;
  return 0;
}

function scoreRecentActivity(latestActivityAt: string | null) {
  if (!latestActivityAt) return 0;

  const latest = new Date(latestActivityAt).getTime();
  const now = Date.now();
  const days = Math.floor((now - latest) / (1000 * 60 * 60 * 24));

  if (days <= 30) return 20;
  if (days <= 90) return 15;
  if (days <= 180) return 10;
  if (days <= 365) return 5;
  return 0;
}

function scoreKeywordRelevance({
  keyword,
  channelName,
  description
}: {
  keyword: string;
  channelName: string;
  description: string;
}) {
  const terms = keyword
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);
  const haystack = `${channelName} ${description}`.toLowerCase();

  if (terms.length === 0) return 0;

  const matches = terms.filter((term) => haystack.includes(term)).length;
  const ratio = matches / terms.length;

  if (ratio >= 1) return 20;
  if (ratio >= 0.5) return 14;
  if (matches >= 1) return 8;
  return 0;
}

function scoreContactability({
  email,
  instagramUrl,
  websiteUrl
}: {
  email: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
}) {
  let score = 0;
  if (email && email !== "미확인") score += 8;
  if (instagramUrl) score += 4;
  if (websiteUrl) score += 3;
  return Math.min(15, score);
}
