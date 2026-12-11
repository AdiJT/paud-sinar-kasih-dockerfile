import { D1HttpDatabase } from './d1-http';

// The Node build aliases cloudflare:workers to this module. Worker builds keep
// using the native Cloudflare environment and D1 binding.
export const env = {
  ...process.env,
  DB: new D1HttpDatabase({
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    databaseId: process.env.CLOUDFLARE_D1_DATABASE_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
  }),
};
