// Agent Protocol - API rate limiting
export default async () => {};

export const config = {
  "path": [
    "/.netlify/functions/genesis",
    "/.netlify/functions/genesis/*"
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
