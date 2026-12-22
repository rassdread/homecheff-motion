import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SERIES_FOLLOW_CTA,
  DEFAULT_SERIES_FOLLOW_CTA_LEAD,
  defaultSeriesFollowCtaEnabled,
  seriesFollowCtaDrawtext,
  seriesFollowCtaPlan,
  usesOfficialFollowCtaLayout,
} from "./studio-series-follow-cta";

test("official HomeCheff series enable the follow line by default", () => {
  assert.equal(defaultSeriesFollowCtaEnabled({ title: "O DENNENBOOM" }), true);
  assert.equal(defaultSeriesFollowCtaEnabled({ title: "Alles uit eigen tuin" }), true);
  assert.equal(defaultSeriesFollowCtaEnabled({ title: "Bakkerij lenteactie" }), false);
  assert.equal(defaultSeriesFollowCtaEnabled({ title: "Bakkerij lenteactie", enabled: true }), true);
});

test("official series use the two-line close for the last four seconds", () => {
  const plan = seriesFollowCtaPlan({ durationSeconds: 41.93, title: "O DENNENBOOM" });
  assert.equal(plan.enabled, true);
  assert.equal(plan.officialLayout, true);
  assert.equal(plan.lead, DEFAULT_SERIES_FOLLOW_CTA_LEAD);
  assert.equal(plan.text, DEFAULT_SERIES_FOLLOW_CTA);
  assert.equal(plan.startSeconds, 37.93);
  assert.equal(plan.endSeconds, 41.93);
  assert.equal(plan.blackBackground, false);
  assert.equal(plan.spoken, false);
  assert.equal(plan.extraEndCard, false);
  assert.equal(plan.emojiIncluded, false);
  const filter = seriesFollowCtaDrawtext({ fontBold: "/tmp/Arial Bold.ttf", plan });
  assert.ok(filter);
  assert.match(filter, /Benieuwd naar onze andere avonturen\?/);
  assert.match(filter, /Volg ons voor meer afleveringen!/);
  assert.match(filter, /borderw=3/);
  assert.doesNotMatch(filter, /box=1/);
  assert.equal(usesOfficialFollowCtaLayout({ title: "O DENNENBOOM", text: "Volg ons voor meer afleveringen!" }), true);
});

test("customer series can switch the follow line off or rewrite it", () => {
  const off = seriesFollowCtaPlan({ durationSeconds: 20, title: "Klantfilm", enabled: false });
  assert.equal(off.enabled, false);
  assert.equal(seriesFollowCtaDrawtext({ fontBold: "/tmp/font.ttf", plan: off }), null);
  const custom = seriesFollowCtaPlan({
    durationSeconds: 20,
    title: "Klantfilm",
    enabled: true,
    text: "Volg ons voor de volgende video!",
  });
  assert.equal(custom.officialLayout, false);
  assert.equal(custom.text, "Volg ons voor de volgende video!");
  assert.equal(custom.lead, null);
});
