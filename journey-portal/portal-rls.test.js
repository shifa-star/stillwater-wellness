const assert = require("assert");
const fs = require("fs");
const path = require("path");
const access = require("./portal-access");

const root = path.join(__dirname, "..");
const sql = fs.readFileSync(path.join(root, "supabase/migrations/20261127010000_journey_portal.sql"), "utf8");
const plansSql = fs.readFileSync(path.join(root, "supabase/migrations/20261128110000_portal_plans.sql"), "utf8");
const docs = fs.readFileSync(path.join(root, "docs/journey-portal.md"), "utf8");
const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "portal.js"), "utf8");
const config = fs.readFileSync(path.join(__dirname, "auth-config.js"), "utf8");

const tables = [
  "portal_profiles",
  "portal_editions",
  "portal_scans",
  "portal_readings",
  "portal_summaries",
  "portal_letters",
  "portal_sleep_logs",
  "portal_reminder_prefs",
  "portal_intake_events"
];

tables.forEach(function (table) {
  assert.ok(sql.includes("alter table public." + table + " enable row level security"), table);
  assert.ok(sql.includes("revoke all on table public." + table + " from public, anon, authenticated"), table);
});

assert.ok(sql.includes("status = 'approved'"));
assert.ok(sql.includes("shifa@shifaali-scott.com"));
assert.ok(sql.includes("revoke all on function public.portal_record_intake(text, jsonb) from public, anon, authenticated"));
assert.ok(!/grant execute on function public\.portal_record_intake/i.test(sql));
assert.ok(!/service_role/i.test(sql + plansSql + page + config));
assert.ok(!plansSql.includes("portal_record_intake"));
assert.ok(plansSql.includes("alter table public.portal_plans enable row level security"));
assert.ok(plansSql.includes("revoke all on table public.portal_plans from public, anon, authenticated"));
assert.ok(plansSql.includes("grant select on table public.portal_plans to authenticated"));
assert.ok(!/grant\s+(insert|update|delete|all)\s+on table public\.portal_plans/i.test(plansSql));
assert.ok(plansSql.includes("status = 'approved'"));
assert.ok(plansSql.includes("public.portal_owns_edition(edition_id)"));
assert.ok(plansSql.includes("if not public.portal_is_admin()"));
assert.ok(plansSql.includes("^https://"));
assert.ok(plansSql.includes("revoke all on function public.portal_admin_add_plan(uuid, text, text, text) from public, anon, authenticated"));
assert.ok(plansSql.includes("revoke all on function public.portal_admin_set_plan(uuid, text, text, text) from public, anon, authenticated"));
assert.ok(plansSql.includes("grant execute on function public.portal_admin_add_plan(uuid, text, text, text) to authenticated"));
assert.ok(plansSql.includes("grant execute on function public.portal_admin_set_plan(uuid, text, text, text) to authenticated"));
assert.ok(docs.includes("## Wellness Success Plan"));
assert.ok(client.includes('["timeline", "plan", "ritual"]'));
assert.ok(client.includes('["scans", "readings", "progress", "letters", "sleep", "name"]'));
assert.ok(client.includes("portal_admin_add_plan"));
assert.ok(client.includes("portal_admin_set_plan"));
assert.ok(client.includes("Save as draft"));
assert.ok(client.includes("Open your plan"));
assert.ok(client.includes('rel="noopener noreferrer"'));
assert.ok(client.includes("Only an approved plan becomes visible to the client."));
assert.ok(client.includes("Your Wellness Success Plan will appear here once Clan Mother has shared it."));
assert.ok(client.includes("Plan for "));
assert.ok(client.includes("Note for "));
assert.ok(client.includes('id="review-edition"'));
assert.ok(client.includes("Choose a client to open their page."));
assert.ok(client.includes("Sanctuary created for "));
assert.ok(client.includes("No email was sent. Next step: invite this email in Supabase Authentication > Users."));
assert.ok(!client.includes("if (!state.edition && state.editions[0])"));
assert.ok(docs.includes("does not open the oldest edition"));
assert.ok(client.includes("/service_role/i.test"));
assert.ok(page.includes("shouldCreateUser: false") || client.includes("shouldCreateUser: false"));
assert.ok(!page.includes("signUp(") && !client.includes("signUp("));
assert.ok(page.includes("For education and awareness only, never medical advice or diagnosis."));
assert.ok(page.includes("We Are Healing Together, Wholeness Remembered"));
assert.ok(page.includes("Highest Love, Clan Mother Shifa Ali"));
assert.ok((page + client).includes("https://link.onenesswellnesslifestyles.com/widget/booking/GqDRwjfFbCG26t5FDfsy"));
assert.ok(!page.includes("\u2014") && !client.includes("\u2014"));
assert.ok(!/\bapp\b/i.test(page.replace(/<[^>]+>/g, " ")));

const clientA = { userId: "aaaa", email: "a@example.com", role: "client" };
const clientB = { userId: "bbbb", email: "b@example.com", role: "client" };
const shifa = { userId: "shifa", email: "shifa@shifaali-scott.com", role: "client" };
const editionA = { id: "ed-a", client_user_id: "aaaa", client_email: "a@example.com" };
const editionB = { id: "ed-b", client_user_id: "bbbb", client_email: "b@example.com" };
const editions = [editionA, editionB];
const summaries = [
  { id: "s1", edition_id: "ed-a", status: "draft", title: "Draft notes", body: "Not yet." },
  { id: "s2", edition_id: "ed-a", status: "approved", title: "Approved notes", body: "Visible." },
  { id: "s3", edition_id: "ed-b", status: "approved", title: "Other client", body: "Private." }
];

assert.deepStrictEqual(access.visibleEditions(clientA, editions).map(function (e) { return e.id; }), ["ed-a"]);
assert.deepStrictEqual(access.visibleEditions(clientB, editions).map(function (e) { return e.id; }), ["ed-b"]);
assert.deepStrictEqual(access.visibleEditions(null, editions), []);
assert.strictEqual(access.screenFor(shifa, null), "admin");
assert.strictEqual(access.screenFor({ userId: "admin-2", email: "other@example.com", role: "admin" }, null), "admin");
assert.strictEqual(access.screenFor(clientA, null), "missing");
assert.strictEqual(access.screenFor(clientA, editionA), "client");
assert.ok(client.indexOf("access.isAdmin") < client.indexOf("No sanctuary yet"));
assert.ok(client.includes('if (!edition && !admin)'));
assert.deepStrictEqual(
  access.visibleSummaries(clientA, summaries, editions).map(function (s) { return s.id; }),
  ["s2"]
);
assert.deepStrictEqual(
  access.visibleSummaries(shifa, summaries, editions).map(function (s) { return s.id; }).sort(),
  ["s1", "s2", "s3"]
);
assert.strictEqual(access.canReadSummary(clientA, summaries[0], editionA), false);
assert.strictEqual(access.canReadSummary(clientB, summaries[1], editionA), false);

const planDraft = { id: "p1", edition_id: "ed-a", status: "draft", title: "Wellness Success Plan", body: "Rest." };
const planApproved = { id: "p2", edition_id: "ed-a", status: "approved", title: "Wellness Success Plan", body: "Walk each morning.", reviewed_at: "2026-11-28" };
const planRejected = { id: "p3", edition_id: "ed-a", status: "rejected", title: "Wellness Success Plan", body: "No." };
const planOther = { id: "p4", edition_id: "ed-b", status: "approved", title: "Wellness Success Plan", body: "Private." };
assert.strictEqual(access.canReadPlan(clientA, planDraft, editionA), false);
assert.strictEqual(access.canReadPlan(clientA, planRejected, editionA), false);
assert.strictEqual(access.canReadPlan(clientA, planOther, editionB), false);
assert.strictEqual(access.canReadPlan(clientA, planApproved, editionA), true);
assert.strictEqual(access.canReadPlan(null, planApproved, editionA), false);
assert.strictEqual(access.canReadPlan(shifa, planDraft, editionA), true);
assert.deepStrictEqual(access.visiblePlans(null, [planApproved], editions), []);
assert.deepStrictEqual(
  access.visiblePlans(clientA, [planDraft, planRejected, planApproved, planOther], editions).map(function (plan) { return plan.id; }),
  ["p2"]
);
assert.strictEqual(access.visiblePlans(clientB, [planApproved], editions).length, 0);
assert.strictEqual(access.httpsUrl("https://docs.google.com/document/d/abc"), "https://docs.google.com/document/d/abc");
assert.strictEqual(access.httpsUrl("http://example.com/plan"), null);
assert.strictEqual(access.httpsUrl("javascript:alert(1)"), null);
assert.strictEqual(access.httpsUrl(""), "");
assert.strictEqual(access.timeline([], [], [], [planApproved])[0].text, "Your Wellness Success Plan is ready.");
assert.strictEqual(access.timeline([], [], [], [planDraft]).length, 0);

function headerLines(text) {
  return access.planBodyLines(text).filter(function (line) { return line.header; }).map(function (line) { return line.text; });
}

var longSentence = "This is a long sentence paragraph that explains the work in plain words and must stay regular text because it is longer than a short heading.";
assert.ok(longSentence.length > 80);
var bulletLine = "\u2022 Walk each morning and rest at dusk.";
var part2 = [
  "The Framework",
  "",
  longSentence,
  "",
  bulletLine,
  "",
  "Your Resources",
  "",
  "Listen here:",
  "",
  "https://example.com/listen",
  "",
  "<b>x</b>"
].join("\n");
var part3 = [
  "Weeks 1 to 4: Gentle Beginning",
  "",
  "\u2022 Drink water with the morning",
  "\u2022 Write one kind note",
  "",
  "SKIN DETOX",
  "",
  "1. This numbered line stays regular."
].join("\n");

assert.deepStrictEqual(headerLines(part2), ["The Framework", "Your Resources", "Listen here:", "<b>x</b>"]);
assert.deepStrictEqual(headerLines(part3), ["Weeks 1 to 4: Gentle Beginning", "SKIN DETOX"]);
["SKIN DETOX", "The Framework", "Your Resources", "Weeks 1 to 4: Gentle Beginning", "Listen here:"].forEach(function (line) {
  assert.deepStrictEqual(headerLines("\n" + line + "\n"), [line]);
});
assert.deepStrictEqual(headerLines("\n" + bulletLine + "\n"), []);
assert.deepStrictEqual(headerLines("\n" + longSentence + "\n"), []);
assert.deepStrictEqual(headerLines("\nhttps://example.com/listen\n"), []);
assert.deepStrictEqual(headerLines("\n1. This numbered line stays regular.\n"), []);
assert.deepStrictEqual(headerLines("Keep this beside the next line\n<b>x</b>"), []);

function FakeNode(name) {
  this.nodeName = name;
  this.className = "";
  this.textContent = "";
  this.children = [];
  this.firstChild = null;
}
FakeNode.prototype.appendChild = function (child) {
  this.children.push(child);
  if (!this.firstChild) this.firstChild = child;
  return child;
};
FakeNode.prototype.removeChild = function (child) {
  this.children = this.children.filter(function (item) { return item !== child; });
  this.firstChild = this.children[0] || null;
  return child;
};
var planDoc = { createElement: function (name) { return new FakeNode(name); } };
var planNode = new FakeNode("div");
access.renderPlanBody(planDoc, planNode, part2);
var shown = planNode.children.filter(function (node) { return node.nodeName === "span"; }).map(function (node) { return node.textContent; });
assert.ok(shown.indexOf("<b>x</b>") >= 0);
assert.ok(shown.indexOf(longSentence) >= 0);
assert.ok(shown.indexOf(bulletLine) >= 0);
assert.ok(planNode.children.every(function (node) { return node.nodeName !== "b"; }));
var literal = planNode.children.filter(function (node) { return node.textContent === "<b>x</b>"; })[0];
assert.strictEqual(literal.className, "plan-header");
var plainBullet = planNode.children.filter(function (node) { return node.textContent === bulletLine; })[0];
assert.strictEqual(plainBullet.className, "");
assert.ok(client.includes("access.renderPlanBody"));
assert.ok(client.includes("data-plan-body"));
assert.ok(client.includes("plan-title"));

const scans = [
  { scanned_on: "2026-01-01", categories: [{ name: "Rest", raw: 30, optimized: 70 }] },
  { scanned_on: "2026-02-01", categories: [{ name: "Rest", raw: 50, optimized: 70 }] }
];
assert.ok(access.progressLines(scans)[0].indexOf("moved in the direction") >= 0);
assert.strictEqual(access.timeline(summaries, [], []).length, 2);

console.log("journey portal access checks ok");

// My Skin Health Ritual and My Custom Blend
const skinSql = fs.readFileSync(path.join(root, "supabase/migrations/20261202120000_portal_skin_blend.sql"), "utf8");
const skin = require("./portal-skin");
["portal_skin_ritual_settings", "portal_skin_ritual_products", "portal_custom_blends", "portal_custom_blend_internal"].forEach(function (table) {
  assert.ok(skinSql.includes("alter table public." + table + " enable row level security"), table);
  assert.ok(skinSql.includes("revoke all on table public." + table + " from public, anon, authenticated"), table);
  assert.ok(skinSql.includes("grant select on table public." + table + " to authenticated"), table);
  assert.ok(!new RegExp("grant\\s+(insert|update|delete|all)\\s+on table public\\." + table, "i").test(skinSql), table);
});
assert.ok(skinSql.includes("status = 'approved' and public.portal_owns_edition(edition_id)"));
assert.ok(!/glandular/i.test(skinSql) && !/glandular/i.test(fs.readFileSync(path.join(__dirname, "portal-skin.js"), "utf8")));
assert.ok(!/skincare/i.test(skinSql) && !/skincare/i.test(fs.readFileSync(path.join(__dirname, "portal-skin.js"), "utf8")));
assert.ok(!/gohighlevel|ghl/i.test(skinSql));
assert.ok(page.includes('<script src="portal-skin.js"></script>'));
const ed = { id: "e1", client_user_id: "u1" };
const mine = { userId: "u1", role: "client" };
const other = { userId: "u2", role: "client" };
const admin = { userId: "a", role: "admin" };
const draft = { id: "b", edition_id: "e1", status: "draft", blend_name: "X", recipe: [] };
const live = { id: "c", edition_id: "e1", status: "approved", blend_name: "Y", recipe: [{ ingredient: "A", amount: "1" }] };
assert.strictEqual(skin.visibleBlends(mine, [draft], ed).length, 0);
assert.strictEqual(skin.visibleBlends(mine, [draft, live], ed).length, 1);
assert.strictEqual(skin.visibleBlends(other, [live], ed).length, 0);
assert.strictEqual(skin.visibleBlends(admin, [draft, live], ed).length, 2);
assert.strictEqual(skin.blendHtml(mine, [draft], ed), "");
assert.ok(!skin.ritualHtml(mine, { status: "draft", intro: "SECRET" }, [{ status: "draft", product_name: "P", sort_order: 1 }]).includes("SECRET"));
assert.deepStrictEqual(skin.textToRecipe("Clary sage | 30 drops | calm\n\nFennel | 20 drops"), [
  { ingredient: "Clary sage", amount: "30 drops", why: "calm" },
  { ingredient: "Fennel", amount: "20 drops", why: "" }
]);
assert.ok(skin.blendHtml(mine, [{ id: "d", edition_id: "e1", status: "approved", blend_name: "<b>x</b>", recipe: [] }], ed).includes("&lt;b&gt;"));
assert.ok(skinSql.includes("reorder_text"));
const rb = skin.blendHtml(mine, [{ id: "r", edition_id: "e1", status: "approved", blend_name: "R", made_on: "2026-11-25", reorder_text: "Reorder in 30 to 45 days", recipe: [] }], ed);
assert.ok(rb.includes("Reorder in 30 to 45 days (December 25, 2026 to January 9, 2027)"));
assert.ok(!skin.blendHtml(mine, [{ id: "r", edition_id: "e1", status: "approved", blend_name: "R", recipe: [] }], ed).includes("eorder"));
