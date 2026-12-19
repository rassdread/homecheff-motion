import assert from "node:assert/strict";
import test from "node:test";
import { encryptSecret, decryptSecret, userEncryptionKey } from "@/lib/tiktok/crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { extraGenresForSearch, filterTracksByQuery, filterTracksByStyle, formatTrackDuration, mergeUniqueTracks } from "@/lib/tiktok/music-search";
import { mergeInternationalCountryLists, TIKTOK_INTERNATIONAL_SOURCE_COUNTRIES } from "@/lib/tiktok/catalog";
import { TIKTOK_CML_GENRES, encodeTikTokGenre, isSupportedGenre } from "@/lib/tiktok/genres";
import { christmasChipVisible, activeTikTokSeasons } from "@/lib/tiktok/seasons";
import { tiktokTransferMethod, isPublicHttpsMediaUrl } from "@/lib/tiktok/transfer";
import { tiktokInternalTesterAllowed } from "@/lib/tiktok/internal-access";
import { tiktokEncryptionKey } from "@/lib/tiktok/config";
import { authorizeUrl, createOAuthState, readOAuthState } from "@/lib/tiktok/oauth-state";
import { parseTrendingTracks, fastestRisers, tracksFittingVideo } from "@/lib/tiktok/cml";
import { readTikTokMusicIntent, recommendTikTokTracks } from "@/lib/tiktok/music-intent";
import { defaultDirectPostDraft, validateDirectPost, declarationText, brandedContentBlocksPrivate, captionWithHashtags } from "@/lib/tiktok/publish-rules";
import { customerMayDownloadTikTokExport, tiktokExportPolicy } from "@/lib/tiktok/export-policy";
import { fileUploadChunks } from "@/lib/tiktok/api";
import { sanitizeTikTokError, REGISTERED_TIKTOK_REDIRECT_URI } from "@/lib/tiktok/config";

const scenarios = ["bakkerij", "restaurant", "kapsalon", "creatief", "presentatie"] as const;

test("oauth state is bound to the customer and rejects tampering", () => {
  const created = createOAuthState({ userId: "user-a", environment: "sandbox", secret: "test-secret-at-least-16" });
  const parsed = readOAuthState(created.state, "test-secret-at-least-16");
  assert.equal(parsed?.userId, "user-a");
  assert.equal(readOAuthState(created.state + "x", "test-secret-at-least-16"), null);
  assert.equal(readOAuthState(created.state, "other-secret-at-least-16"), null);
  const other = createOAuthState({ userId: "user-b", environment: "sandbox", secret: "test-secret-at-least-16" });
  assert.notEqual(other.record.userId, parsed?.userId);
});

test("authorize url uses the registered callback and requested user scopes", () => {
  const url = authorizeUrl({
    clientKey: "sandbox-key",
    redirectUri: REGISTERED_TIKTOK_REDIRECT_URI,
    state: "abc",
  });
  assert.match(url, /https:\/\/www\.tiktok\.com\/v2\/auth\/authorize\//);
  assert.match(url, /user\.info\.basic/);
  assert.match(url, /video\.publish/);
  assert.match(url, /video\.upload/);
  assert.match(url, /studio\.homecheff\.eu%2Fapi%2Fauth%2Ftiktok%2Fcallback/);
});

test("tokens encrypt and decrypt without storing plaintext markers", () => {
  const encrypted = encryptSecret("secret-token-value", "unit-test-encryption-key-32chars!");
  assert.equal(encrypted.includes("secret-token-value"), false);
  assert.equal(decryptSecret(encrypted, "unit-test-encryption-key-32chars!"), "secret-token-value");
  assert.throws(() => encryptSecret("secret-token-value", "short"));
  const userA = userEncryptionKey("unit-test-encryption-key-32chars!", "user-a", "sandbox");
  const userB = userEncryptionKey("unit-test-encryption-key-32chars!", "user-b", "sandbox");
  assert.notEqual(userA, userB);
  const isolated = encryptSecret("token-a", userA);
  assert.throws(() => decryptSecret(isolated, userB));
});

test("invalid clip ids are excluded and rank change can be calculated", () => {
  const tracks = parseTrendingTracks([
    {
      commercial_music_id: "1",
      commercial_music_name: "Real title",
      artist: "Real artist",
      duration: 90,
      rank_position: "2",
      preview_url: "https://example.tiktokcdn.com/preview",
      trending_history: [
        { date: "2026-12-18", rank_position_daily: "5" },
        { date: "2026-12-17", rank_position_daily: "8" },
      ],
      trending_song_clip: { song_clip_id: "99", preview_url: "https://example.tiktokcdn.com/clip", duration: 15 },
      full_duration_song_clip: { song_clip_id: "-1", preview_url: "https://example.tiktokcdn.com/full", duration: 90 },
    },
    {
      commercial_music_id: "2",
      commercial_music_name: "Invalid",
      artist: "Nobody",
      rank_position: "3",
      trending_song_clip: { song_clip_id: "-1" },
      full_duration_song_clip: { song_clip_id: "-1" },
    },
  ]);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0]?.fullDurationSongClip, null);
  assert.equal(tracks[0]?.rankChange, 6);
  assert.equal(fastestRisers(tracks).length, 1);
});

test("studio chat understands trending music requests without a paid model", () => {
  const intent = readTikTokMusicIntent("Welke muziek is deze week populair in Nederland?");
  assert.equal(intent.matched, true);
  assert.equal(intent.countryCode, "NL");
  assert.equal(intent.dateRange, "7DAY");
  const bakery = readTikTokMusicIntent("Geef mij drie populaire nummers voor mijn bakkerij.");
  assert.equal(bakery.business, "bakkerij");
  const suggestions = recommendTikTokTracks({
    intent: bakery,
    tracks: parseTrendingTracks([
      {
        commercial_music_id: "1",
        commercial_music_name: "A",
        artist: "B",
        rank_position: "1",
        genres: ["POP"],
        trending_song_clip: { song_clip_id: "11", duration: 12, preview_url: "https://cdn.example/a" },
      },
    ]),
  });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.measured, true);
});

test("direct post never auto-selects privacy and keeps interactions off", () => {
  const draft = defaultDirectPostDraft();
  assert.equal(draft.privacyLevel, "");
  assert.equal(draft.allowComment, false);
  assert.equal(draft.allowDuet, false);
  assert.equal(draft.allowStitch, false);
  const result = validateDirectPost({
    draft: { ...draft, confirmed: true },
    creator: {
      nickname: "Creator",
      username: null,
      avatarUrl: null,
      privacyLevelOptions: ["SELF_ONLY"],
      commentDisabled: false,
      duetDisabled: true,
      stitchDisabled: true,
      maxVideoPostDurationSec: 60,
      canPost: true,
      blockReason: null,
    },
    videoDurationSec: 20,
  });
  assert.equal(result.ok, false);
  assert.equal(result.errors.includes("privacy_required"), true);
});

test("branded content cannot be private and declarations follow the guidelines", () => {
  assert.equal(brandedContentBlocksPrivate("branded_content", "SELF_ONLY"), true);
  assert.match(declarationText("none"), /Music Usage Confirmation/);
  assert.match(declarationText("branded_content"), /Branded Content Policy/);
});

test("tiktok export policy blocks watermark, discount and clean download", () => {
  const policy = tiktokExportPolicy();
  assert.equal(policy.addStudioWatermark, false);
  assert.equal(policy.brandingDiscountApplies, false);
  assert.equal(policy.bakeCommercialMusicIntoDownload, false);
  assert.equal(customerMayDownloadTikTokExport(), false);
});

test("file upload chunking follows the official size rules", () => {
  assert.deepEqual(fileUploadChunks(4_194_304), { chunkSize: 4_194_304, totalChunkCount: 1 });
  assert.equal(fileUploadChunks(50_000_123).totalChunkCount, 5);
});

test("tracks that fit the video duration stay ahead of shorter clips", () => {
  const tracks = parseTrendingTracks([
    { commercial_music_id: "short", commercial_music_name: "Short", artist: "A", rank_position: "1", trending_song_clip: { song_clip_id: "1", duration: 8 } },
    { commercial_music_id: "long", commercial_music_name: "Long", artist: "B", rank_position: "4", trending_song_clip: { song_clip_id: "2", duration: 50 } },
  ]);
  assert.equal(tracksFittingVideo(tracks, 46)[0]?.title, "Long");
  assert.equal(captionWithHashtags("Verse oogst", "#lokaal"), "Verse oogst #lokaal");
});

test("five customer scenarios can use studio without tiktok and keep isolation rules", () => {
  for (const scenario of scenarios) {
    const intent = readTikTokMusicIntent(`Maak een video voor mijn ${scenario}`);
    assert.equal(intent.wantsTrending, false);
    const isolated = createOAuthState({ userId: scenario, environment: "sandbox", secret: "test-secret-at-least-16" });
    assert.equal(readOAuthState(isolated.state, "test-secret-at-least-16")?.userId, scenario);
  }
});

test("error sanitizing never returns raw secret-looking payloads", () => {
  const sanitized = sanitizeTikTokError({ code: "scope_not_authorized", message: "secret", status: 401 });
  assert.equal(sanitized.code, "scope_not_authorized");
  assert.equal(JSON.stringify(sanitized).includes("secret"), false);
});

test("tiktok config never falls back to AUTH_SECRET for token encryption", () => {
  const source = readFileSync(path.join(process.cwd(), "src/lib/tiktok/config.ts"), "utf8");
  assert.equal(source.includes("AUTH_SECRET"), false);
  assert.equal(source.includes("TIKTOK_TOKEN_ENCRYPTION_KEY"), true);
  assert.equal(typeof tiktokEncryptionKey(), "string");
});

test("international catalog composes unique tracks from supported countries", () => {
  assert.deepEqual([...TIKTOK_INTERNATIONAL_SOURCE_COUNTRIES], ["NL", "BE", "DE", "FR", "GB", "US", "ES", "IT"]);
  const composed = mergeInternationalCountryLists([
    { countryCode: "NL", tracks: [
      { commercialMusicId: "1", title: "Alpha", artist: "A", duration: 12, thumbnailUrl: null, previewUrl: null, genres: ["POP"], rankPosition: 1, rankChange: null, rankChangeDays: null, isNewEntry: false, trendingHistory: [], fullDurationSongClip: null, trendingSongClip: null },
    ] },
    { countryCode: "BE", tracks: [
      { commercialMusicId: "1", title: "Alpha", artist: "A", duration: 12, thumbnailUrl: null, previewUrl: null, genres: ["POP"], rankPosition: 4, rankChange: null, rankChangeDays: null, isNewEntry: false, trendingHistory: [], fullDurationSongClip: null, trendingSongClip: null },
      { commercialMusicId: "2", title: "Beta", artist: "B", duration: 15, thumbnailUrl: null, previewUrl: null, genres: ["POP"], rankPosition: 2, rankChange: null, rankChangeDays: null, isNewEntry: false, trendingHistory: [], fullDurationSongClip: null, trendingSongClip: null },
    ] },
    { countryCode: "DE", tracks: [] },
  ]);
  assert.deepEqual(composed.sourceCountries, ["NL", "BE"]);
  assert.equal(composed.tracks.length, 2);
  assert.equal(composed.tracks[0]?.commercialMusicId, "1");
  assert.equal(composed.tracks[1]?.commercialMusicId, "2");
  assert.equal(composed.tracks[1]?.rankPosition, 2);
  assert.equal(mergeUniqueTracks(composed.tracks, composed.tracks).length, 2);
});

test("music search filters the fetched catalog without inventing tracks", () => {
  const tracks = [
    { commercialMusicId: "1", title: "A Very Reggae Christmas", artist: "BCD Studio", genres: ["HOLIDAY_MUSIC"], rankPosition: 2 },
    { commercialMusicId: "2", title: "Night Drive", artist: "Other", genres: ["POP"], rankPosition: 1 },
  ];
  const found = filterTracksByQuery(tracks, "reggae christmas");
  assert.equal(found.length, 1);
  assert.equal(found[0]?.rankPosition, 2);
  assert.equal(filterTracksByStyle(tracks, "reggae")[0]?.title, "A Very Reggae Christmas");
  assert.equal(filterTracksByQuery(tracks, "xyz-not-real").length, 0);
  assert.equal(filterTracksByQuery(tracks, "A Very Reggae Christmas").length, 1);
  assert.equal(filterTracksByQuery(tracks, "A Verry Reggae Christmas").length, 1);
  assert.equal(filterTracksByQuery(tracks, "Reggae Christmas")[0]?.artist, "BCD Studio");
  assert.equal(filterTracksByQuery(tracks, "BCD Studio")[0]?.title, "A Very Reggae Christmas");
  assert.equal(filterTracksByQuery(tracks, "Christmas").length, 1);
  assert.equal(filterTracksByQuery(tracks, "Kerst").length, 1);
});

test("official genre library includes reggae and encodes reserved characters", () => {
  assert.equal(TIKTOK_CML_GENRES.includes("REGGAE"), true);
  assert.equal(TIKTOK_CML_GENRES.includes("HOUSE"), true);
  assert.equal(TIKTOK_CML_GENRES.includes("HOLIDAY_MUSIC"), true);
  assert.equal(isSupportedGenre("R&B/SOUL"), true);
  assert.equal(encodeTikTokGenre("R&B/SOUL"), "R%26B%2FSOUL");
  assert.equal(encodeTikTokGenre("HIP_HOP/RAP"), "HIP_HOP%2FRAP");
  assert.deepEqual(extraGenresForSearch("Kerst"), ["ALL", "HOLIDAY_MUSIC", "POP", "REGGAE"]);
  assert.equal(extraGenresForSearch("comedy").includes("HIP_HOP/RAP"), true);
  assert.equal(filterTracksByStyle([{ commercialMusicId: "4", title: "Comedy Detective", artist: "Studio", genres: ["POP"], rankPosition: 8 }], "comedy").length, 1);
  assert.equal(filterTracksByQuery([{ commercialMusicId: "3", title: "Mystery Girl", artist: "Housecall & Alex Gerst", genres: ["ROCK"], rankPosition: 12 }], "Kerst").length, 0);
  assert.equal(formatTrackDuration(0, 22, "nl"), "Fragment 22s");
  assert.equal(formatTrackDuration(null, 0, "en"), "Duration unknown");
});

test("comedy recommendations stay inside matching fetched tracks", () => {
  const intent = readTikTokMusicIntent("Zoek iets grappigs voor mijn productvideo.");
  assert.equal(intent.style, "comedy");
  const suggestions = recommendTikTokTracks({
    intent,
    tracks: [
      { commercialMusicId: "1", title: "Light and lively dance music", artist: "A", duration: 12, thumbnailUrl: null, previewUrl: null, genres: ["ELECTRONIC"], rankPosition: 1, rankChange: null, rankChangeDays: null, isNewEntry: false, trendingHistory: [], fullDurationSongClip: null, trendingSongClip: { songClipId: "11", previewUrl: "https://cdn.example/a", duration: 12 } },
      { commercialMusicId: "2", title: "Comedy Detective", artist: "Studio", duration: 15, thumbnailUrl: null, previewUrl: null, genres: ["POP"], rankPosition: 8, rankChange: null, rankChangeDays: null, isNewEntry: false, trendingHistory: [], fullDurationSongClip: null, trendingSongClip: { songClipId: "12", previewUrl: "https://cdn.example/b", duration: 15 } },
    ],
  });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.title, "Comedy Detective");
});

test("christmas chip stays active until 6 January 2027 and seasons stay configurable", () => {
  assert.equal(christmasChipVisible(new Date("2026-12-19T12:00:00+01:00")), true);
  assert.equal(christmasChipVisible(new Date("2027-01-06T12:00:00+01:00")), true);
  assert.equal(christmasChipVisible(new Date("2027-01-07T12:00:00+01:00")), false);
  assert.equal(activeTikTokSeasons({ now: new Date("2026-12-19T12:00:00+01:00"), countryCode: "NL", language: "nl" }).some((season) => season.id === "christmas"), true);
});

test("server videos use PULL_FROM_URL and device videos use FILE_UPLOAD", () => {
  assert.equal(tiktokTransferMethod("server"), "PULL_FROM_URL");
  assert.equal(tiktokTransferMethod("device"), "FILE_UPLOAD");
  assert.equal(isPublicHttpsMediaUrl("https://studio.homecheff.eu/api/tiktok/media/abc"), true);
  assert.equal(isPublicHttpsMediaUrl("http://127.0.0.1:3000/api/tiktok/media/abc"), false);
});

test("sandbox tiktok access stays limited to internal testers", () => {
  const previousIds = process.env.TIKTOK_INTERNAL_TEST_USER_IDS;
  const previousEmails = process.env.TIKTOK_INTERNAL_TEST_EMAILS;
  try {
    delete process.env.TIKTOK_INTERNAL_TEST_USER_IDS;
    delete process.env.TIKTOK_INTERNAL_TEST_EMAILS;
    assert.equal(tiktokInternalTesterAllowed({ userId: "admin-1", role: "admin", host: "studio.homecheff.eu" }), true);
    assert.equal(tiktokInternalTesterAllowed({ userId: "customer-1", role: "user", host: "studio.homecheff.eu" }), false);
    process.env.TIKTOK_INTERNAL_TEST_USER_IDS = "owner-1";
    assert.equal(tiktokInternalTesterAllowed({ userId: "owner-1", role: "user", host: "studio.homecheff.eu" }), true);
    assert.equal(tiktokInternalTesterAllowed({ userId: "customer-1", role: "user", host: "studio.homecheff.eu" }), false);
    process.env.TIKTOK_INTERNAL_TEST_EMAILS = "Admin@HomeCheff.eu";
    assert.equal(tiktokInternalTesterAllowed({ userId: "owner-2", role: "user", email: "admin@homecheff.eu", host: "studio.homecheff.eu" }), true);
    assert.equal(tiktokInternalTesterAllowed({ userId: "customer-2", role: "user", email: "klant@example.com", host: "studio.homecheff.eu" }), false);
  } finally {
    if (previousIds === undefined) delete process.env.TIKTOK_INTERNAL_TEST_USER_IDS;
    else process.env.TIKTOK_INTERNAL_TEST_USER_IDS = previousIds;
    if (previousEmails === undefined) delete process.env.TIKTOK_INTERNAL_TEST_EMAILS;
    else process.env.TIKTOK_INTERNAL_TEST_EMAILS = previousEmails;
  }
});

test("account and library expose tiktok linking for authorized testers", () => {
  const account = readFileSync(path.join(process.cwd(), "src/app/studio/app/account/page.tsx"), "utf8");
  const linked = readFileSync(path.join(process.cwd(), "src/app/studio/app/account/linked/page.tsx"), "utf8");
  const library = readFileSync(path.join(process.cwd(), "src/components/studio-2/library-view.tsx"), "utf8");
  assert.match(account, /Gekoppelde accounts/);
  assert.match(account, /TikTok — Account koppelen/);
  assert.match(linked, /TikTok — Account koppelen/);
  assert.match(linked, /Trending muziek openen/);
  assert.match(linked, /Account ontkoppelen/);
  assert.match(library, /TikTok-muziekbibliotheek/);
});

test("studio chat understands christmas and reggae music requests", () => {
  const christmas = readTikTokMusicIntent("Zoek trending kerstmuziek.");
  assert.equal(christmas.matched, true);
  assert.equal(christmas.genre, "HOLIDAY_MUSIC");
  const reggae = readTikTokMusicIntent("Ik wil kerst met een reggae-vibe.");
  assert.equal(reggae.matched, true);
  assert.equal(reggae.style, "reggae");
  const comedy = readTikTokMusicIntent("Zoek iets grappigs voor mijn productvideo.");
  assert.equal(comedy.matched, true);
  assert.equal(comedy.style, "comedy");
});
