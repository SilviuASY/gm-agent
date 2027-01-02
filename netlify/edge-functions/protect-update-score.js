// Agent Protocol - API rate limiting
export default async () => {};

export const config = {
  "path": [
    "/.netlify/functions/update-score",
    "/.netlify/functions/update-score/*"
  ],
  "rateLimit": {
    "action": "rate_limit",
    "windowLimit": 30,
    "windowSize": 60,
    "aggregateBy": [
      "ip",
      "domain"
    ]
  }
};
