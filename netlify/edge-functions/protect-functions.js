export default async () => {};

export const config = {
  path: "/.netlify/functions/*",
  rateLimit: {
    action: "rate_limit",
    windowLimit: 60,
    windowSize: 60,
    aggregateBy: ["ip", "domain"]
  }
};
