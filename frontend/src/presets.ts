import type { PresetAccount } from "./types";

export const PRESET_ACCOUNTS: Array<PresetAccount> = [
  // --- TWITTER PRESETS ---
  {
    id: "tw_bot",
    name: "Spam account",
    platform: "twitter",
    description: "2 days old, follows 4,500, has 12 followers, no bio",
    features: {
      platform: "twitter",
      username: "bot987654321",
      followers: 12,
      following: 4500,
      post_count: 5000,
      verified: 0,
      description_length: 0,
      account_age_days: 2,
    },
  },
  {
    id: "tw_genuine",
    name: "Real developer",
    platform: "twitter",
    description: "3 years old, verified, 850 followers, follows 320",
    features: {
      platform: "twitter",
      username: "alex_tech_dev",
      followers: 850,
      following: 320,
      post_count: 340,
      verified: 1,
      description_length: 65,
      account_age_days: 1200,
    },
  },
  {
    id: "tw_suspicious",
    name: "Crypto promoter",
    platform: "twitter",
    description: "60 days old, follows 1,900, only 25 posts",
    features: {
      platform: "twitter",
      username: "crypto_guy_99",
      followers: 210,
      following: 1900,
      post_count: 25,
      verified: 0,
      description_length: 14,
      account_age_days: 60,
    },
  },

  // --- META / INSTAGRAM & FACEBOOK PRESETS ---
  {
    id: "meta_fake",
    name: "Empty Instagram account",
    platform: "meta",
    description: "Follows 4,000, no followers, posts, picture or bio",
    features: {
      platform: "meta",
      followers: 0,
      following: 4000,
      post_count: 0,
      has_profile_pic: 0,
      bio_length: 0,
    },
  },
  {
    id: "meta_fb_fake",
    name: "Spam Facebook page",
    platform: "meta",
    description: "Follows 5,000, no followers, default picture",
    features: {
      platform: "meta",
      followers: 0,
      following: 5000,
      post_count: 1,
      has_profile_pic: 0,
      bio_length: 0,
    },
  },
  {
    id: "meta_genuine",
    name: "Active creator",
    platform: "meta",
    description: "1,250 followers, picture, full bio, regular posts",
    features: {
      platform: "meta",
      followers: 1250,
      following: 420,
      post_count: 180,
      has_profile_pic: 1,
      bio_length: 120,
    },
  },
];
