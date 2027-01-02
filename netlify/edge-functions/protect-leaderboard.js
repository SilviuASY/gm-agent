// Agent Protocol - API rate limiting
export default async () => {};

export const config = {
  "path": [
    "/.netlify/functions/leaderboard",
    "/.netlify/functions/leaderboard/*"
  ],
  "rateLimit": {
    "action": "rate_limit",
    "windowLimit": 60,
    "windowSize": 60,
    "aggregateBy": [
      "ip",
      "domain"
    ]
  }
};
