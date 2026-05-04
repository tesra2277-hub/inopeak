export type ContactStatus = "discovered" | "waiting" | "contacted" | "replied" | "excluded";

export type BoardStatus = "discovered" | "waiting" | "excluded";

export type Keyword = {
  id: string;
  user_id: string | null;
  name: string;
  platform: string;
  created_at: string;
};

export type Campaign = {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  created_at: string;
};

export type Influencer = {
  id: string;
  user_id: string | null;
  keyword_id: string | null;
  platform: string;
  handle: string | null;
  channel_name: string;
  thumbnail_url: string | null;
  is_favorite: boolean | null;
  profile_url: string;
  subscriber_count: number;
  avg_video_views: number;
  email: string | null;
  instagram_url: string | null;
  website_url: string | null;
  latest_activity_at: string | null;
  contact_status: ContactStatus;
  score: number;
  notes: string | null;
  created_at: string;
};

export type InfluencerWithKeyword = Influencer & {
  keywords: Pick<Keyword, "id" | "name"> | null;
};

export type OutreachLog = {
  id: string;
  user_id: string | null;
  influencer_id: string;
  campaign_id: string | null;
  status: "draft" | "sent" | "failed" | "reply_received" | "follow_up";
  sent_at: string | null;
  subject: string | null;
  message: string | null;
  created_at: string;
};
