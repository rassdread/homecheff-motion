import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";

const SCRIPT = `HomeCheff Studio TikTok app review recording script
Domain required: https://studio.homecheff.eu
Format: MP4 H.264, max 50 MB
Do not show secrets, tokens, passwords, or personal email addresses.
Do not present simulated TikTok responses as real API results.

1. Open HomeCheff Studio.
2. Open a project.
3. Select an original video.
4. Connect the TikTok account with Login Kit.
5. Show the linked account and profile photo.
6. Open trending commercial music.
7. Play a real music preview.
8. Select a track.
9. Watch the video preview.
10. Edit the caption.
11. Choose privacy and interaction settings.
12. Show commercial and AI disclosure.
13. Give explicit consent for the chosen action.
14. Demonstrate the Direct Post sandbox flow.
15. Demonstrate the draft upload.
16. Show the real status returned by TikTok.

Requested scopes to show: user.info.basic, video.publish, video.upload, discovery.cml.read
`;

export async function GET() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  return new NextResponse(SCRIPT, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": "attachment; filename=tiktok-review-demo-script.txt",
    },
  });
}
