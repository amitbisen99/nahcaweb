import { z } from "zod";

// Pages an event or webinar can also be listed on, picked in the admin form.
// Keep in step with apps/web/src/lib/meetingPages.ts.
export const meetingPagesSchema = z.array(z.enum(["sangha", "members-only"])).optional();
