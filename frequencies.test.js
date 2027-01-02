const assert = require("assert");
const fs = require("fs");

const html = fs.readFileSync("oneness-lifestyles-app/frequencies.html", "utf8");
const css = fs.readFileSync("oneness-lifestyles-app/frequencies.css", "utf8");
const js = fs.readFileSync("oneness-lifestyles-app/frequencies.js", "utf8");
const home = fs.readFileSync("oneness-lifestyles-app/index.html", "utf8");
const sw = fs.readFileSync("oneness-lifestyles-app/sw.js", "utf8");
const page = html + "\n" + css + "\n" + js;

assert.ok(home.includes('href="frequencies.html"'));
assert.ok(home.includes('<span class="tile-heading">Frequencies</span>'));

[
  "How to use this guide",
  "Core frequencies",
  "Essential oil frequencies in the Young and Tainio lineage",
  "Featured oils for blending",
  "Matching oils with frequencies",
  "Using this with the AO Scan",
  "Oil care notes",
  "Frequency and Skin Health",
  "Sacred Acknowledgment",
  "This work walks in the lineage of the Ancient Ones, the Grandmothers, the Matriarchal Wisdom returning.",
  "Wholeness Remembered.",
  "Oneness Wellness Lifestyles",
  "Oneness Wellness Skin Health Care",
  "Totalistic Skin Health System",
  "Skin Cell Awareness",
  "physical ease and comfort",
  "cellular renewal",
  "Breath and clarity",
  "7.83 Hz",
  "174 Hz",
  "285 Hz",
  "396 Hz",
  "417 Hz",
  "528 Hz",
  "639 Hz",
  "0.5 to 4 Hz",
  "4 to 8 Hz",
  "8 to 12 Hz",
  "62 to 78 MHz",
  "Grounding and security",
  "Emotional clearing and change",
  "Heart opening and peace",
  "Relational harmony",
  "Balanced root to heart",
  "Environmental clearing",
  "5 minutes of 7.83 Hz with Galbanum inhalation, then 10 minutes of 528 Hz",
  "Teaching view"
].forEach(function (needle) {
  assert.ok(html.includes(needle), "missing: " + needle);
});

assert.ok(js.includes("webkitAudioContext"));
assert.ok(js.includes("createChannelMerger"));
assert.ok(js.includes("207.83") || js.includes("CARRIER + Number(tone.hz)"));
assert.ok(js.includes("linearRampToValueAtTime"));
assert.ok(js.includes("ctx.resume"));
assert.ok(js.includes("silent-unlock"));
assert.ok(js.includes("createBuffer"));
assert.ok(html.includes('id="tone-volume"'));
assert.ok(html.includes('id="teaching-toggle"'));
assert.ok(html.includes('id="play-status"'));
assert.ok(html.includes("Tap Play; if you hear nothing, check your volume and silent switch."));
assert.ok(html.includes('value="32"'));

assert.ok(!/[\u2012\u2013\u2014\u2015\u2190\u2191\u2192\u2193\u21D2\u2794\u279C\u27A1]/.test(page), "dashes or arrows remain");
assert.ok(!/disclaimer/i.test(page));
assert.ok(!/consult a qualified/i.test(page));
assert.ok(!/not medical/i.test(page));
assert.ok(!/complementary/i.test(page));
assert.ok(!/skincare/i.test(page));
assert.ok(!/Oneness Wellness Lifestyle Foundation/.test(page));
assert.ok(!/colds\/flu/i.test(page));
assert.ok(!/pain-related/i.test(page));
assert.ok(!/\bRespiratory\b/.test(page));
assert.ok(!/Tissue support/i.test(page));
assert.ok(!/practitioner/i.test(page));

assert.ok(sw.includes("frequencies.html"));
assert.ok(sw.includes("frequencies.css"));
assert.ok(sw.includes("frequencies.js"));
assert.ok(sw.includes("oneness-lifestyles-shell-v46"));

console.log("frequencies page checks ok");
