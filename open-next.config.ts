import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache binding: RoleRadar renders dynamically and keeps no ISR pages.
export default defineCloudflareConfig({});
