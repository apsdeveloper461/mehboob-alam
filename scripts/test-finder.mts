// Checks how the lead finder reads Google's answer and business websites: npm run test:finder
import assert from "node:assert/strict";
import { test } from "node:test";
import { botWall, contactLinks, decodeCfEmail, findEmails, googleError, placesFrom, searchBody, siteKey, siteName, sitePhone } from "../lib/crm/finder-parse.ts";

test("the search asks for one page of 20 in the chosen country", () => {
  assert.deepEqual(searchBody({ what: " dentists ", place: "Manchester ", region: "GB" }), { textQuery: "dentists in Manchester", pageSize: 20, languageCode: "en", regionCode: "GB" });
  assert.equal(searchBody({ what: "a", place: "b", region: "", pageToken: "t" }).pageToken, "t");
  assert.equal("regionCode" in searchBody({ what: "a", place: "b", region: "" }), false);
});

test("Google's answer becomes rows, without businesses closed for good", () => {
  const { places, nextPageToken } = placesFrom({
    places: [
      {
        id: "p1",
        displayName: { text: "Smile Dental" },
        formattedAddress: "1 High St",
        websiteUri: "https://smile.example/",
        nationalPhoneNumber: "0161 000 0000",
        businessStatus: "OPERATIONAL",
        googleMapsUri: "https://maps.google.com/?cid=1",
      },
      { id: "p2", displayName: { text: "Gone Dental" }, businessStatus: "CLOSED_PERMANENTLY" },
      { id: "p3", displayName: { text: "No Site" }, websiteUri: "javascript:alert(1)" },
      { displayName: { text: "No id" } },
    ],
    nextPageToken: "next",
  });
  assert.equal(nextPageToken, "next");
  assert.deepEqual(
    places.map((p) => p.placeId),
    ["p1", "p3"],
  );
  assert.equal(places[0].mapsUrl, "https://maps.google.com/?cid=1");
  assert.equal(places[1].website, "");
  assert.match(places[1].mapsUrl, /query_place_id=p3$/);
  assert.deepEqual(placesFrom(null), { places: [], nextPageToken: "" });
});

test("a website is matched on its domain, or on the page when the host is shared", () => {
  assert.equal(siteKey("https://www.Smile.example/contact?x=1"), "smile.example");
  assert.equal(siteKey("smile.example"), "smile.example");
  assert.equal(siteKey("https://www.facebook.com/SmileDental/"), "facebook.com/smiledental");
  assert.notEqual(siteKey("https://facebook.com/a"), siteKey("https://facebook.com/b"));
  assert.equal(siteKey("not a url at all"), "");
});

test("emails are found in links, hidden by Cloudflare, written out, and ranked", () => {
  const cf = "0a" + [..."hi@smile.example"].map((c) => (c.charCodeAt(0) ^ 0x0a).toString(16).padStart(2, "0")).join("");
  assert.equal(decodeCfEmail(cf), "hi@smile.example");
  const html = `
    <a href="mailto:Someone@gmail.com?subject=Hi">Email</a>
    <span class="__cf_email__" data-cfemail="${cf}">[email protected]</span>
    <p>Write to info [at] smile [dot] example or no-reply@smile.example</p>
    <img src="logo@2x.png"><script>var x = "tracker@sentry.io";</script>
    <script type="application/ld+json">{"email":"bookings@smile.example"}</script>`;
  const emails = findEmails(html, "www.smile.example");
  assert.deepEqual(emails.slice(0, 3).sort(), ["bookings@smile.example", "hi@smile.example", "info@smile.example"]);
  assert.equal(emails[0], "hi@smile.example");
  assert.ok(emails.includes("someone@gmail.com"));
  assert.ok(!emails.some((e) => e.includes("no-reply") || e.includes("sentry") || e.includes("png")));
  assert.deepEqual(findEmails("<p>info&#64;smile.example</p>", "smile.example"), ["info@smile.example"]);
});

test("contact and about pages on the same site are followed, contact first", () => {
  const html = `<a href="/about-us">About</a><a href="https://other.example/contact">Theirs</a><a href="/get-in-touch#form">Get in touch</a><a href="mailto:a@b.c">Contact</a><a href="/">Home</a>`;
  assert.deepEqual(contactLinks(html, new URL("https://www.smile.example/")), ["https://www.smile.example/get-in-touch", "https://www.smile.example/about-us"]);
});

test("the name comes from the site's own title, not its page name", () => {
  assert.equal(siteName(`<meta property="og:site_name" content="Smile &amp; Co">`, "smile.example"), "Smile & Co");
  assert.equal(siteName("<title>Home | Smile Dental</title>", "smile.example"), "Smile Dental");
  assert.equal(siteName("<title>Smile Dental - Dentist in Manchester</title>", "smile.example"), "Smile Dental");
  assert.equal(siteName("<title>Welcome</title>", "www.smile.example"), "smile.example");
  assert.equal(siteName("", "www.smile.example"), "smile.example");
});

test("a bot wall or error page gives no name, and is spotted", () => {
  assert.equal(siteName("<title>Just a moment...</title>", "www.smile.example"), "smile.example");
  assert.equal(siteName("<title>Attention Required! | Cloudflare</title>", "smile.example"), "smile.example");
  assert.equal(siteName("<title>404 Not Found</title>", "smile.example"), "smile.example");
  assert.equal(botWall("<title>Just a moment...</title>", 403), true);
  assert.equal(botWall('<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/jsd/v1"></script>', 200), false);
  assert.equal(botWall('<script src="/cdn-cgi/challenge-platform/x"></script>', 403), true);
  assert.equal(botWall("<title>Smile Dental</title>", 200), false);
});

test("the phone number comes from a tap-to-call link", () => {
  assert.equal(sitePhone(`<a href="tel:+44%20161%20000%200000">Call</a>`), "+44 161 000 0000");
  assert.equal(sitePhone("<p>no link</p>"), "");
});

test("Google's errors are said plainly", () => {
  assert.match(googleError(403, { error: { message: "API not enabled" } }), /Places API \(New\).*API not enabled/);
  assert.match(googleError(429, null), /limiting/);
  assert.match(googleError(500, null), /500/);
});
