import assert from "node:assert/strict";
import test from "node:test";
import { localTestCustomerAllowed } from "@/server/auth/local-test-customer";

test("the local test button stays off outside this machine", () => {
  const previous = {
    fixture: process.env.HC_LOCAL_CREATIVE_FIXTURE,
    vercel: process.env.VERCEL,
    database: process.env.DATABASE_URL,
  };
  try {
    process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
    delete process.env.VERCEL;
    process.env.DATABASE_URL = "postgresql://sergioarrias@127.0.0.1:5432/homecheff_phase4d1";
    assert.equal(localTestCustomerAllowed({ host: "localhost:3000" }), true);
    assert.equal(localTestCustomerAllowed({ host: "127.0.0.1:3000" }), true);
    assert.equal(localTestCustomerAllowed({ host: "studio.homecheff.eu" }), false);
    assert.equal(localTestCustomerAllowed({ host: "localhost:3000", forwardedHost: "example.com" }), false);
    process.env.VERCEL = "1";
    assert.equal(localTestCustomerAllowed({ host: "localhost:3000" }), false);
  } finally {
    if (previous.fixture == null) delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
    else process.env.HC_LOCAL_CREATIVE_FIXTURE = previous.fixture;
    if (previous.vercel == null) delete process.env.VERCEL;
    else process.env.VERCEL = previous.vercel;
    if (previous.database == null) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous.database;
  }
});
