// Agent Protocol - API rate limiting
export default async () => {};

export const config = {
  "path": [
    "/api",
    "/api/*",
    "/.netlify/functions/api",
    "/.netlify/functions/api/*"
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
