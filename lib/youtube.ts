import { calculateInfluencerScore } from "@/lib/scoring";

type SearchItem = {
  id?: {
    channelId?: string;
    videoId?: string;
  };
  snippet?: {
    channelId?: string;
    title?: string;
    description?: string;
    publishedAt?: string;
  };
};

type ChannelItem = {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    customUrl?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
  };
  contentDetails?: {
    relatedPlaylists?: {
      uploads?: string;
    };
  };
};

export type YoutubeCandidate = {
  platform: string;
  handle: string | null;
  channel_name: string;
  thumbnail_url: string | null;
  profile_url: string;
  subscriber_count: number;
  avg_video_views: number;
  email: string;
  instagram_url: string | null;
  website_url: string | null;
  latest_activity_at: string | null;
  score: number;
  notes: string;
};

export async function searchYoutubeCandidates({
  apiKey,
  keyword,
  maxResults = 10,
  filters
}: {
  apiKey: string;
  keyword: string;
  maxResults?: number;
  filters?: {
    subscriberMin?: number;
    subscriberMax?: number;
    recentActivity?: string;
  };
}) {
  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "channel,video");
  searchUrl.searchParams.set("q", keyword);
  searchUrl.searchParams.set("maxResults", String(Math.min(maxResults, 25)));
  searchUrl.searchParams.set("key", apiKey);

  const searchResponse = await fetch(searchUrl, { next: { revalidate: 0 } });
  const searchData = await searchResponse.json();

  if (!searchResponse.ok) {
    throw new Error(searchData?.error?.message ?? "YouTube 검색에 실패했습니다.");
  }

  const latestActivityByChannel = new Map<string, string>();
  const channelIds = [
    ...new Set(
      ((searchData.items ?? []) as SearchItem[])
        .map((item) => {
          const channelId = item.id?.channelId ?? item.snippet?.channelId;
          const publishedAt = item.snippet?.publishedAt;

          if (channelId && publishedAt) {
            const current = latestActivityByChannel.get(channelId);
            if (!current || new Date(publishedAt) > new Date(current)) {
              latestActivityByChannel.set(channelId, publishedAt);
            }
          }

          return channelId;
        })
        .filter(Boolean) as string[]
    )
  ];

  if (channelIds.length === 0) {
    return [];
  }

  const channelUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
  channelUrl.searchParams.set("part", "snippet,statistics,contentDetails");
  channelUrl.searchParams.set("id", channelIds.join(","));
  channelUrl.searchParams.set("key", apiKey);

  const channelResponse = await fetch(channelUrl, { next: { revalidate: 0 } });
  const channelData = await channelResponse.json();

  if (!channelResponse.ok) {
    throw new Error(channelData?.error?.message ?? "YouTube 채널 정보를 불러오지 못했습니다.");
  }

  const channels = ((channelData.items ?? []) as ChannelItem[]);
  const avgViewsByChannel = await getAverageViewsByChannel({ apiKey, channels });

  return channels
    .map((channel) => {
    const hiddenSubscribers = channel.statistics?.hiddenSubscriberCount;
    const description = channel.snippet?.description ?? "";
    const email = extractEmail(description);
    const instagramUrl = extractInstagramUrl(description);
    const websiteUrl = extractWebsiteUrl(description);
    const latestActivityAt = latestActivityByChannel.get(channel.id) ?? null;
    const subscriberCount = hiddenSubscribers ? 0 : Number(channel.statistics?.subscriberCount ?? 0);
    const avgVideoViews = avgViewsByChannel.get(channel.id) ?? 0;
    const score = calculateInfluencerScore({
      keyword,
      channelName: channel.snippet?.title ?? "",
      description,
      subscriberCount,
      email,
      instagramUrl,
      websiteUrl,
      latestActivityAt
    }).total;

    return {
      platform: "YouTube",
      handle: channel.snippet?.customUrl ?? null,
      channel_name: channel.snippet?.title ?? "이름 없는 채널",
      thumbnail_url:
        channel.snippet?.thumbnails?.high?.url ??
        channel.snippet?.thumbnails?.medium?.url ??
        channel.snippet?.thumbnails?.default?.url ??
        null,
      profile_url: `https://www.youtube.com/channel/${channel.id}`,
      subscriber_count: subscriberCount,
      avg_video_views: avgVideoViews,
      email: email ?? "미확인",
      instagram_url: instagramUrl,
      website_url: websiteUrl,
      latest_activity_at: latestActivityAt,
      score,
      notes: description.slice(0, 500)
    };
    })
    .filter((item) => {
      const subscriberMin = filters?.subscriberMin ?? 0;
      const subscriberMax = filters?.subscriberMax ?? Number.MAX_SAFE_INTEGER;
      const matchesRecentActivity = matchesRecentActivityFilter(
        item.latest_activity_at,
        filters?.recentActivity ?? "all"
      );

      return (
        item.subscriber_count >= subscriberMin &&
        item.subscriber_count <= subscriberMax &&
        matchesRecentActivity
      );
    });
}

async function getAverageViewsByChannel({
  apiKey,
  channels
}: {
  apiKey: string;
  channels: ChannelItem[];
}) {
  const averages = new Map<string, number>();

  await Promise.all(
    channels.map(async (channel) => {
      const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;

      if (!uploadsPlaylistId) {
        averages.set(channel.id, 0);
        return;
      }

      const playlistUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
      playlistUrl.searchParams.set("part", "contentDetails");
      playlistUrl.searchParams.set("playlistId", uploadsPlaylistId);
      playlistUrl.searchParams.set("maxResults", "5");
      playlistUrl.searchParams.set("key", apiKey);

      const playlistResponse = await fetch(playlistUrl, { next: { revalidate: 0 } });
      const playlistData = await playlistResponse.json();

      if (!playlistResponse.ok) {
        averages.set(channel.id, 0);
        return;
      }

      const videoIds = ((playlistData.items ?? []) as Array<{
        contentDetails?: { videoId?: string };
      }>)
        .map((item) => item.contentDetails?.videoId)
        .filter(Boolean) as string[];

      if (videoIds.length === 0) {
        averages.set(channel.id, 0);
        return;
      }

      const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      videosUrl.searchParams.set("part", "statistics");
      videosUrl.searchParams.set("id", videoIds.join(","));
      videosUrl.searchParams.set("key", apiKey);

      const videosResponse = await fetch(videosUrl, { next: { revalidate: 0 } });
      const videosData = await videosResponse.json();

      if (!videosResponse.ok) {
        averages.set(channel.id, 0);
        return;
      }

      const viewCounts = ((videosData.items ?? []) as Array<{
        statistics?: { viewCount?: string };
      }>)
        .map((item) => Number(item.statistics?.viewCount ?? 0))
        .filter((value) => Number.isFinite(value));

      if (viewCounts.length === 0) {
        averages.set(channel.id, 0);
        return;
      }

      const average = Math.round(
        viewCounts.reduce((sum, value) => sum + value, 0) / viewCounts.length
      );
      averages.set(channel.id, average);
    })
  );

  return averages;
}

function extractEmail(text: string) {
  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return emailMatch?.[0] ?? null;
}

function extractUrls(text: string) {
  const matches = text.match(/https?:\/\/[^\s)>\]]+/gi) ?? [];
  return matches.map((url) => url.replace(/[.,;!?]+$/, ""));
}

function extractInstagramUrl(text: string) {
  const urls = extractUrls(text);
  const instagramUrl = urls.find((url) => /instagram\.com/i.test(url));

  if (instagramUrl) return instagramUrl;

  const handleMatch = text.match(/(?:instagram|insta|ig)\s*[:：]?\s*@([a-zA-Z0-9._]+)/i);
  return handleMatch ? `https://www.instagram.com/${handleMatch[1]}` : null;
}

function extractWebsiteUrl(text: string) {
  const urls = extractUrls(text);
  return urls.find((url) => !/youtube\.com|youtu\.be|instagram\.com/i.test(url)) ?? null;
}

function matchesRecentActivityFilter(
  latestActivityAt: string | null,
  recentActivity: string
) {
  if (recentActivity === "all") return true;
  if (!latestActivityAt) return false;

  const now = Date.now();
  const latest = new Date(latestActivityAt).getTime();
  const days = (now - latest) / (1000 * 60 * 60 * 24);

  switch (recentActivity) {
    case "over_1y":
      return days > 365;
    case "under_1y":
      return days <= 365;
    case "under_6m":
      return days <= 183;
    case "under_3m":
      return days <= 92;
    case "under_1m":
      return days <= 31;
    case "under_1w":
      return days <= 7;
    default:
      return true;
  }
}
