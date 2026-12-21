import assert from "node:assert/strict";
import test from "node:test";
import {
  COMMERCIAL_TEXT_STYLE,
  OFFICIAL_CREDIT_PLACEMENT,
  OFFICIAL_SERIES_OUTRO_COPY,
  OFFICIAL_SERIES_OUTRO_NAME,
  commercialDrawtextStyle,
  customerEndCardPlan,
  officialSeriesOutroPlan,
  outroSafeBox,
} from "./studio-official-series-outro";

test("official series outro uses the locked HomeCheff close", () => {
  const plan = officialSeriesOutroPlan({ title: "O DENNENBOOM", officialSeries: true });
  assert.equal(plan.name, OFFICIAL_SERIES_OUTRO_NAME);
  assert.equal(plan.official, true);
  assert.equal(plan.copy?.lead, "En deze video?");
  assert.equal(plan.copy?.headline, "Die maak je zelf met HomeCheff Studio");
  assert.equal(plan.copy?.website, "homecheff.eu");
  assert.equal(plan.usesOfficialLogo, true);
  assert.equal(plan.blackTextBackgrounds, false);
  assert.equal(COMMERCIAL_TEXT_STYLE.blackBackground, false);
  assert.equal(OFFICIAL_SERIES_OUTRO_COPY.website.includes("studio."), false);
});

test("customer end cards never inherit official HomeCheff series copy", () => {
  const plan = officialSeriesOutroPlan({ title: "Bakkerij lenteactie" });
  assert.equal(plan.official, false);
  assert.equal(plan.copy, null);
  assert.equal(plan.usesOfficialLogo, false);
  const customer = customerEndCardPlan({
    name: "Bakkerij Deeg",
    headline: "Bestel vandaag",
    website: "bakkerijdeeg.nl",
  });
  assert.equal(customer.officialSeriesData, false);
  assert.equal(customer.website, "bakkerijdeeg.nl");
  assert.equal(customer.headline?.includes("HomeCheff"), false);
});

test("commercial text uses outline and shadow instead of a black plate", () => {
  const style = commercialDrawtextStyle("/tmp/font.ttf");
  assert.match(style, /borderw=3/);
  assert.match(style, /shadowx=2/);
  assert.doesNotMatch(style, /box=1/);
  const box = outroSafeBox(1080, 1920);
  assert.ok(box.y >= 1920 * 0.08);
  assert.ok(box.y + box.height <= 1920 * 0.86 + 1);
  assert.equal(OFFICIAL_CREDIT_PLACEMENT.yRatio, 0.08);
});
