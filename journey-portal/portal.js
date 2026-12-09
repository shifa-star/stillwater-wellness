/* Sanctuary client portal.
   The browser never decides who may read a row. Supabase Auth and row security do.
   There is no public registration and no preview switch. */
(function (root) {
  "use strict";

  var SUPABASE_JS_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm";
  var BOOKING = "https://link.onenesswellnesslifestyles.com/widget/booking/GqDRwjfFbCG26t5FDfsy";
  var access = root.OnenessPortalAccess;
  var skin = root.OnenessPortalSkin;
  var config = root.ONENESS_PORTAL_AUTH || {};
  var sb = null;
  var state = { session: null, profile: null, editions: [], edition: null, view: "timeline", notice: "" };

  function $(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function projectUrl(value) {
    var url = value && typeof value.supabaseUrl === "string" ? value.supabaseUrl.trim().replace(/\/+$/, "") : "";
    return /^https:\/\/[a-z0-9]+\.supabase\.co$/i.test(url) ? url : "";
  }

  function keyReady(key) {
    if (typeof key !== "string") return false;
    var trimmed = key.trim();
    if (!trimmed || trimmed === "YOUR_SUPABASE_ANON_KEY") return false;
    if (/service_role/i.test(trimmed) || /\s/.test(trimmed)) return false;
    return trimmed.length >= 20;
  }

  function authReady() {
    return config.enabled === true && !!projectUrl(config) && keyReady(config.supabaseAnonKey);
  }

  function viewerFrom(session, profile) {
    var email = session && session.user ? session.user.email : "";
    return {
      userId: session && session.user ? session.user.id : "",
      email: email,
      role: profile && profile.role ? profile.role : "client"
    };
  }

  function renderEdition(model) {
    model = model || {};
    var viewer = model.viewer || { userId: "", email: "", role: "client" };
    var edition = model.edition;
    var gate = $("gate");
    var host = $("edition");
    if (gate) gate.classList.add("hidden");
    if (!host) return;
    host.classList.remove("hidden");
    var admin = access.isAdmin(viewer);
    if (!edition && !admin) {
      host.innerHTML = '<section class="card"><h2>No sanctuary yet</h2><p>This sign-in is not attached to a sanctuary. Ask Clan Mother to invite this email. There is no public registration.</p></section>';
      return;
    }
    if (!edition) {
      state.view = "admin";
      host.innerHTML = adminLanding(viewer)
        + adminHtml({
          summaries: model.summaries || [],
          planDrafts: model.planDrafts || [],
          editions: model.editions || [],
          notice: model.notice || "",
          ritual: model.ritual || { settings: null, products: [] },
          blends: [],
          blendInternal: [],
          admin: true,
          edition: null
        });
      bindEdition(viewer, null, true);
      fillPlanBodies(host, [model.planDrafts]);
      return;
    }
    var summaries = access.visibleSummaries(viewer, model.summaries || [], [edition]);
    var plans = access.visiblePlans(viewer, model.plans || [], [edition]);
    var scans = model.scans || [];
    var readings = model.readings || [];
    var letters = model.letters || [];
    var sleepLogs = model.sleepLogs || [];
    var news = access.timeline(summaries, scans, sleepLogs, plans);
    var view = model.view || "timeline";
    var blends = skin.visibleBlends(viewer, model.blends || [], edition);
    if (view === "blend" && !blends.length) view = "timeline";
    host.innerHTML = shellHtml(viewer, edition, admin, view, blends.length > 0)
      + viewHtml(view, {
        news: news,
        scans: scans,
        readings: readings,
        letters: letters,
        sleepLogs: sleepLogs,
        plans: plans,
        viewer: viewer,
        ritual: model.ritual || { settings: null, products: [] },
        blends: model.blends || [],
        blendInternal: model.blendInternal || [],
        summaries: model.summaries || [],
        planDrafts: model.planDrafts || [],
        editions: model.editions || [],
        notice: model.notice || "",
        admin: admin,
        edition: edition
      })
      + bookAndHome();
    bindEdition(viewer, edition, admin);
    fillPlanBodies(host, [plans, model.planDrafts]);
  }

  function adminLanding(viewer) {
    return '<p class="note">Signed in as ' + esc(viewer.email) + ".</p>"
      + '<nav class="nav" aria-label="Sanctuary sections"><button type="button" class="pill quiet" data-view="admin" aria-current="true">Review</button></nav>';
  }

  function shellHtml(viewer, edition, admin, view, showBlend) {
    var tabs = ["timeline", "plan", "ritual"];
    if (showBlend) tabs.push("blend");
    tabs = tabs.concat(["scans", "readings", "progress", "letters", "sleep", "name"]);
    var labels = {
      timeline: "What's new",
      plan: "Wellness Success Plan",
      ritual: "My Skin Health Ritual",
      blend: "My Custom Blend",
      scans: "Scans",
      readings: "Readings",
      progress: "Progress",
      letters: "Letters to the Body",
      sleep: "Sleep Cycle Log",
      name: "Your name"
    };
    var nav = tabs.map(function (tab) {
      return '<button type="button" class="pill quiet" data-view="' + tab + '" aria-current="' + (view === tab ? "true" : "false") + '">' + labels[tab] + "</button>";
    }).join("");
    if (admin) {
      nav += '<button type="button" class="pill quiet" data-view="admin" aria-current="' + (view === "admin" ? "true" : "false") + '">Review</button>';
    }
    return '<p class="note">Signed in as ' + esc(viewer.email) + ". Sanctuary for " + esc(edition.display_name || edition.client_email) + ".</p>"
      + '<nav class="nav" aria-label="Sanctuary sections">' + nav + "</nav>";
  }

  function viewHtml(view, data) {
    if (view === "plan") return plansHtml(data.plans);
    if (view === "ritual") return skin.ritualHtml(data.viewer, data.ritual.settings, data.ritual.products);
    if (view === "blend") return skin.blendHtml(data.viewer, data.blends, data.edition);
    if (view === "scans") return scansHtml(data.scans);
    if (view === "readings") return readingsHtml(data.readings);
    if (view === "progress") return progressHtml(data.scans);
    if (view === "letters") return lettersHtml(data.letters);
    if (view === "sleep") return sleepHtml(data.sleepLogs);
    if (view === "name") return nameHtml(data.edition);
    if (view === "admin" && data.admin) return adminHtml(data);
    return timelineHtml(data.news);
  }

  function timelineHtml(items) {
    if (!items.length) return '<section class="panel"><h2>What\'s new</h2><p>Approved notes, scans, and retests will gather here.</p></section>';
    return '<section class="panel"><h2>What\'s new</h2>' + items.map(function (item) {
      return "<article><h3>" + esc(item.title) + "</h3><p>" + esc(item.text) + "</p></article>";
    }).join("") + "</section>";
  }

  function planDate(value) {
    var text = String(value || "");
    return text.length >= 10 ? text.slice(0, 10) : text;
  }

  function planLinkHtml(url, label) {
    var safe = access.httpsUrl(url);
    if (!safe) return "";
    var text = label || safe;
    return '<p><a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a></p>";
  }

  function plansHtml(plans) {
    var rows = (plans || []).slice().sort(function (a, b) {
      return String(b.reviewed_at || b.created_at).localeCompare(String(a.reviewed_at || a.created_at));
    }).map(function (plan) {
      var when = planDate(plan.reviewed_at || plan.created_at);
      var body = String(plan.body || "").trim()
        ? '<div class="plan-body" data-plan-body="' + esc(plan.id) + '"></div>'
        : "";
      var link = access.httpsUrl(plan.link_url)
        ? '<p><a class="pill" href="' + esc(access.httpsUrl(plan.link_url)) + '" target="_blank" rel="noopener noreferrer">Open your plan</a></p>'
        : "";
      return "<article><h3 class=\"plan-title\">" + esc(plan.title || "Wellness Success Plan") + "</h3>"
        + (when ? "<p>" + esc(when) + "</p>" : "")
        + body
        + link
        + "</article>";
    }).join("");
    return '<section class="panel"><h2>Wellness Success Plan</h2>'
      + (rows || "<p>Your Wellness Success Plan will appear here once Clan Mother has shared it.</p>")
      + "</section>";
  }

  function scansHtml(scans) {
    var body = (scans || []).map(function (scan) {
      var rows = (scan.categories || []).map(function (cat) {
        return "<tr><td>" + esc(cat.name) + "</td><td>" + esc(cat.raw) + "</td><td>" + esc(cat.optimized) + "</td></tr>";
      }).join("");
      return "<h3>" + esc(scan.title || "Scan") + "</h3><p>" + esc(scan.scanned_on) + "</p><table class=\"scan-table\"><thead><tr><th>Area</th><th>Raw</th><th>Optimized</th></tr></thead><tbody>" + rows + "</tbody></table>";
    }).join("");
    return '<section class="panel"><h2>Scans</h2><p>Readings from a Quantum Frequency Therapy sitting. Raw is what was recorded. Optimized is the direction of the work.</p>' + (body || "<p>No scans yet.</p>") + "</section>";
  }

  function readingsHtml(readings) {
    var body = (readings || []).map(function (row) {
      return "<article><h3>" + esc(row.title) + "</h3><p>" + esc(row.body) + "</p></article>";
    }).join("");
    return '<section class="panel"><h2>Readings</h2>' + (body || "<p>Plain language readings will appear here.</p>") + "</section>";
  }

  function progressHtml(scans) {
    var lines = access.progressLines(scans).map(function (line) { return "<li>" + esc(line) + "</li>"; }).join("");
    return '<section class="panel"><h2>Progress</h2><ul>' + lines + "</ul></section>";
  }

  function lettersHtml(letters) {
    var list = (letters || []).map(function (row) {
      return '<article class="letter"><p>' + esc(row.body) + "</p></article>";
    }).join("");
    return '<section class="panel"><h2>Letters to the Body</h2><p>A private journal, written by you.</p><form id="letter-form"><label for="letter">Letter</label><textarea id="letter" required></textarea><button class="pill" type="submit">Save letter</button></form>' + list + "</section>";
  }

  function sleepHtml(logs) {
    var list = (logs || []).map(function (row) {
      return "<article><h3>" + esc(row.item) + "</h3><p>" + esc(row.logged_on || "") + " " + esc(row.response) + "</p></article>";
    }).join("");
    return '<section class="panel"><h2>Sleep Cycle Log</h2><form id="sleep-form"><label for="sleep-item">Retest item</label><input id="sleep-item" required><label for="sleep-response">Response</label><textarea id="sleep-response" required></textarea><button class="pill" type="submit">Save log</button></form>' + list + "</section>";
  }

  function nameHtml(edition) {
    return '<section class="panel"><h2>Your name</h2><form id="name-form"><label for="display-name">Name on this sanctuary</label><input id="display-name" value="' + esc(edition.display_name || "") + '" maxlength="80"><button class="pill" type="submit">Save name</button></form></section>';
  }

  function editionById(editions, id) {
    var found = null;
    (editions || []).forEach(function (item) {
      if (item.id === id) found = item;
    });
    return found;
  }

  function editionChoiceLabel(edition) {
    if (!edition) return "this client";
    var name = edition.display_name || "";
    var email = edition.client_email || "";
    if (name && email && name.toLowerCase() !== email.toLowerCase()) return name + ", " + email;
    return email || name || "this client";
  }

  function editionOptions(editions, selectedId) {
    return (editions || []).map(function (edition) {
      var selected = selectedId && edition.id === selectedId ? " selected" : "";
      return '<option value="' + esc(edition.id) + '"' + selected + ">" + esc(editionChoiceLabel(edition)) + "</option>";
    }).join("");
  }

  function planDraftHtml(row, editions) {
    var edition = editionById(editions, row.edition_id);
    var linkField = access.httpsUrl(row.link_url) || "";
    return '<article class="letter" data-plan="' + esc(row.id) + '"><h3 class="plan-title">Plan for ' + esc(editionChoiceLabel(edition)) + "</h3>"
      + (String(row.body || "").trim() ? '<div class="plan-body" data-plan-body="' + esc(row.id) + '"></div>' : "")
      + planLinkHtml(row.link_url)
      + '<label>Plan text</label><textarea data-edit>' + esc(row.body || "") + "</textarea>"
      + '<label>Link to Google Doc or PDF</label><input data-link value="' + esc(linkField) + '">'
      + '<div class="row"><button type="button" class="pill" data-act="approve">Approve</button><button type="button" class="pill quiet" data-act="edit">Edit</button><button type="button" class="pill quiet" data-act="reject">Reject</button></div></article>';
  }

  function noteDraftHtml(row, editions, fallback) {
    var edition = editionById(editions, row.edition_id) || fallback;
    return '<article class="letter" data-summary="' + esc(row.id) + '"><h3>Note for ' + esc(editionChoiceLabel(edition)) + "</h3><p>" + esc(row.title) + "</p><p>" + esc(row.body) + '</p><textarea data-edit></textarea><div class="row"><button type="button" class="pill" data-act="approve">Approve</button><button type="button" class="pill quiet" data-act="edit">Edit</button><button type="button" class="pill quiet" data-act="reject">Reject</button></div></article>';
  }

  function adminHtml(data) {
    var editions = data.editions || [];
    var open = data.edition;
    var openId = open && open.id;
    var notes = openId ? (data.summaries || []).filter(function (row) { return row.status === "draft"; }).map(function (row) {
      return noteDraftHtml(row, editions, open);
    }).join("") : "";
    var planQueue = openId ? (data.planDrafts || []).filter(function (row) {
      return row.status === "draft" && row.edition_id === openId;
    }).map(function (row) {
      return planDraftHtml(row, editions);
    }).join("") : "";
    var waiting = notes + planQueue;
    var emptyQueue = openId ? "<p>No drafts waiting.</p>" : "<p>Choose a client to open their page.</p>";
    var picker = '<label for="review-edition">Client</label><select id="review-edition"><option value="">Choose a client</option>'
      + editionOptions(editions, openId) + "</select>";
    var notice = data.notice ? '<p class="status" id="edition-notice">' + esc(data.notice) + "</p>" : "";
    var planOptions = '<option value="">Choose a client</option>' + editionOptions(editions, openId);
    var planForm = editions.length
      ? '<form id="plan-form"><label for="plan-edition">Sanctuary</label><select id="plan-edition" required>' + planOptions + '</select><label for="plan-title">Title</label><input id="plan-title" value="Wellness Success Plan" maxlength="160" required><label for="plan-body">Plan</label><textarea id="plan-body"></textarea><label for="plan-link">Link to Google Doc or PDF</label><input id="plan-link" type="url" inputmode="url" placeholder="https://"><button class="pill" type="submit">Save as draft</button><p id="plan-status" class="status"></p></form>'
      : "<p>Create a sanctuary first. Then you can add a plan.</p>";
    return '<section class="panel"><h2>Review</h2>'
      + picker
      + notice
      + '<p>Only an approved note becomes visible to the client.</p>'
      + (waiting || emptyQueue)
      + "</section>"
      + '<section class="panel"><h2>Add a Wellness Success Plan</h2><p>Only an approved plan becomes visible to the client.</p>'
      + planForm
      + "</section>"
      + (data.admin ? skin.ritualAdminHtml(data.ritual && data.ritual.settings, data.ritual && data.ritual.products) : "")
      + (data.admin && open ? skin.blendAdminHtml(open, data.blends, data.blendInternal) : "")
      + '<section class="panel"><h3>Invite a client</h3><form id="invite-form"><label for="invite-email">Email</label><input id="invite-email" type="email" required><label for="invite-name">Name</label><input id="invite-name" maxlength="80"><button class="pill" type="submit">Create sanctuary</button></form><p id="invite-status" class="status"></p><p class="note">Creating the sanctuary does not send mail from this page. Invite that email from Authentication, Users, so they can sign in. There is no public registration.</p></section>';
  }

  function fillPlanBodies(host, lists) {
    if (!host || !host.querySelectorAll) return;
    var byId = {};
    (lists || []).forEach(function (list) {
      (list || []).forEach(function (plan) {
        if (plan && plan.id != null) byId[String(plan.id)] = plan.body || "";
      });
    });
    host.querySelectorAll("[data-plan-body]").forEach(function (node) {
      access.renderPlanBody(document, node, byId[node.getAttribute("data-plan-body")] || "");
    });
  }

  function bookAndHome() {
    return '<section class="panel"><h2>Book a sitting</h2><p><a class="book" href="' + BOOKING + '" target="_blank" rel="noopener">Open the booking calendar</a></p></section>'
      + '<section class="panel"><h2>Add this portal to your home screen</h2><p>On iPhone, open Share, then Add to Home Screen. On Android, open the browser menu, then Install or Add to Home screen.</p><p class="note">Email reminders can be turned on later. This portal does not send text messages.</p></section>';
  }

  function bindEdition(viewer, edition, admin) {
    var host = $("edition");
    host.querySelectorAll("[data-view]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.view = button.getAttribute("data-view");
        renderEdition(currentModel());
      });
    });
    var letter = $("letter-form");
    if (letter) letter.addEventListener("submit", function (event) {
      event.preventDefault();
      saveLetter(edition.id, $("letter").value);
    });
    var sleep = $("sleep-form");
    if (sleep) sleep.addEventListener("submit", function (event) {
      event.preventDefault();
      saveSleep(edition.id, $("sleep-item").value, $("sleep-response").value);
    });
    var name = $("name-form");
    if (name) name.addEventListener("submit", function (event) {
      event.preventDefault();
      saveName(edition.id, $("display-name").value);
    });
    if (!admin) return;
    skin.bindAdmin(host, {
      sb: sb,
      edition: edition,
      refresh: function (message) {
        var jobs = [loadSkin()];
        if (state.edition) jobs.push(loadEdition(state.edition.id));
        return Promise.all(jobs).then(function () {
          state.view = "admin";
          state.notice = message || "";
          renderEdition(currentModel());
        });
      }
    });
    var invite = $("invite-form");
    if (invite) invite.addEventListener("submit", function (event) {
      event.preventDefault();
      createEdition($("invite-email").value, $("invite-name").value);
    });
    var picker = $("review-edition");
    if (picker) picker.addEventListener("change", function () {
      openEdition(picker.value);
    });
    host.querySelectorAll("[data-summary]").forEach(function (article) {
      article.querySelectorAll("[data-act]").forEach(function (button) {
        button.addEventListener("click", function () {
          var body = article.querySelector("[data-edit]").value;
          reviewSummary(article.getAttribute("data-summary"), button.getAttribute("data-act"), body);
        });
      });
    });
    var planForm = $("plan-form");
    if (planForm) planForm.addEventListener("submit", function (event) {
      event.preventDefault();
      addPlan($("plan-edition").value, $("plan-title").value, $("plan-body").value, $("plan-link").value);
    });
    host.querySelectorAll("[data-plan]").forEach(function (article) {
      article.querySelectorAll("[data-act]").forEach(function (button) {
        button.addEventListener("click", function () {
          var body = article.querySelector("[data-edit]").value;
          var link = article.querySelector("[data-link]").value;
          reviewPlan(article.getAttribute("data-plan"), button.getAttribute("data-act"), body, link);
        });
      });
    });
  }

  function currentModel() {
    return {
      viewer: viewerFrom(state.session, state.profile),
      edition: state.edition,
      editions: state.editions,
      summaries: state.summaries || [],
      plans: state.plans || [],
      planDrafts: state.planDrafts || [],
      scans: state.scans || [],
      readings: state.readings || [],
      letters: state.letters || [],
      sleepLogs: state.sleepLogs || [],
      ritual: state.ritual || { settings: null, products: [] },
      blends: state.blends || [],
      blendInternal: state.blendInternal || [],
      notice: state.notice || "",
      view: state.view
    };
  }

  function setStatus(text) {
    var node = $("gate-status");
    if (node) node.textContent = text || "";
  }

  function loadLibrary() {
    if (root.supabase && typeof root.supabase.createClient === "function") {
      return Promise.resolve(root.supabase.createClient);
    }
    return import(SUPABASE_JS_URL).then(function (mod) {
      return mod.createClient;
    });
  }

  function boot() {
    var magic = $("magic-form");
    var password = $("password-form");
    if (!authReady()) {
      setStatus("Sign-in is not switched on yet. The setup notes say where to paste the publishable anon key.");
    }
    if (magic) magic.addEventListener("submit", function (event) {
      event.preventDefault();
      sendMagic($("email").value);
    });
    if (password) password.addEventListener("submit", function (event) {
      event.preventDefault();
      sendPassword($("email").value, $("password").value);
    });
    if (!authReady()) return;
    loadLibrary().then(function (factory) {
      sb = factory(projectUrl(config), String(config.supabaseAnonKey).trim(), {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return sb.auth.getSession();
    }).then(function (res) {
      var session = res && res.data ? res.data.session : null;
      if (session) return openSession(session);
    }).catch(function () {
      setStatus("Could not open sign-in. Nothing private was shown.");
    });
  }

  function sendMagic(email) {
    if (!authReady()) return;
    loadLibrary().then(function (factory) {
      sb = sb || factory(projectUrl(config), String(config.supabaseAnonKey).trim());
      return sb.auth.signInWithOtp({
        email: String(email || "").trim(),
        options: { shouldCreateUser: false, emailRedirectTo: location.origin + "/journey-portal/" }
      });
    }).then(function (res) {
      if (res && res.error) setStatus("This email is not on a sanctuary. There is no public registration.");
      else setStatus("If this email is invited, a sign-in link is on its way.");
    }).catch(function () {
      setStatus("Could not send the sign-in link.");
    });
  }

  function sendPassword(email, password) {
    if (!authReady()) return;
    loadLibrary().then(function (factory) {
      sb = sb || factory(projectUrl(config), String(config.supabaseAnonKey).trim());
      return sb.auth.signInWithPassword({ email: String(email || "").trim(), password: String(password || "") });
    }).then(function (res) {
      if (!res || res.error || !res.data || !res.data.session) {
        setStatus("That sign-in was not accepted. There is no public registration.");
        return;
      }
      return openSession(res.data.session);
    }).catch(function () {
      setStatus("Could not sign in.");
    });
  }

  function openSession(session) {
    state.session = session;
    return sb.rpc("portal_claim_edition").then(function () {
      return sb.from("portal_profiles").select("user_id,email,display_name,role").eq("user_id", session.user.id).maybeSingle();
    }).then(function (res) {
      state.profile = res && res.data ? res.data : null;
      return sb.from("portal_editions").select("id,client_email,client_user_id,display_name").order("created_at");
    }).then(function (res) {
      var viewer = viewerFrom(session, state.profile);
      state.editions = access.visibleEditions(viewer, (res && res.data) || []);
      if (access.isAdmin(viewer)) {
        state.view = "admin";
        state.edition = null;
        state.summaries = [];
        state.blends = [];
        state.blendInternal = [];
        state.plans = [];
        state.scans = [];
        state.readings = [];
        state.letters = [];
        state.sleepLogs = [];
      } else {
        state.edition = state.editions[0] || null;
      }
      var jobs = [];
      if (access.isAdmin(viewer)) { jobs.push(loadPlanDrafts()); jobs.push(loadSkin()); }
      if (state.edition) jobs.push(loadEdition(state.edition.id));
      if (!jobs.length) {
        renderEdition(currentModel());
        return;
      }
      return Promise.all(jobs).then(function () {
        renderEdition(currentModel());
      });
    });
  }

  function loadSkin() {
    return skin.loadRitual(sb).then(function (ritual) { state.ritual = ritual; });
  }

  function loadEdition(editionId) {
    var admin = access.isAdmin(viewerFrom(state.session, state.profile));
    return Promise.all([
      loadSkin(),
      skin.loadBlends(sb, editionId, admin).then(function (res) {
        state.blends = res.blends;
        state.blendInternal = res.internal;
      })
    ]).then(function () { return loadEditionCore(editionId); });
  }

  function loadEditionCore(editionId) {
    return Promise.all([
      sb.from("portal_summaries").select("id,edition_id,title,body,status,created_at,reviewed_at").eq("edition_id", editionId),
      sb.from("portal_scans").select("id,edition_id,scanned_on,title,categories,created_at").eq("edition_id", editionId),
      sb.from("portal_readings").select("id,edition_id,title,body,created_at").eq("edition_id", editionId),
      sb.from("portal_letters").select("id,edition_id,body,created_at").eq("edition_id", editionId),
      sb.from("portal_sleep_logs").select("id,edition_id,logged_on,item,response,created_at").eq("edition_id", editionId),
      sb.from("portal_plans").select("id,edition_id,title,body,link_url,status,created_at,reviewed_at").eq("edition_id", editionId).order("created_at", { ascending: false })
    ]).then(function (parts) {
      state.summaries = (parts[0] && parts[0].data) || [];
      state.scans = (parts[1] && parts[1].data) || [];
      state.readings = (parts[2] && parts[2].data) || [];
      state.letters = (parts[3] && parts[3].data) || [];
      state.sleepLogs = (parts[4] && parts[4].data) || [];
      state.plans = (parts[5] && parts[5].data) || [];
    });
  }

  function loadPlanDrafts() {
    return sb.from("portal_plans").select("id,edition_id,title,body,link_url,status,created_at,reviewed_at").eq("status", "draft").order("created_at", { ascending: false }).then(function (res) {
      state.planDrafts = (res && res.data) || [];
    });
  }

  function setPlanStatus(text) {
    var node = $("plan-status");
    if (node) node.textContent = text || "";
  }

  function refreshPlans() {
    var jobs = [];
    if (access.isAdmin(viewerFrom(state.session, state.profile))) jobs.push(loadPlanDrafts());
    if (state.edition) jobs.push(loadEdition(state.edition.id));
    return Promise.all(jobs).then(function () {
      state.view = "admin";
      renderEdition(currentModel());
    });
  }

  function addPlan(editionId, title, body, link) {
    if (!sb || !editionId) return;
    var safeLink = access.httpsUrl(link);
    if (safeLink === null) {
      setPlanStatus("The link must start with https://");
      return;
    }
    var text = String(body || "").trim();
    if (!text && !safeLink) {
      setPlanStatus("Add the plan text or a link.");
      return;
    }
    sb.rpc("portal_admin_add_plan", {
      p_edition: editionId,
      p_title: String(title || "").trim() || "Wellness Success Plan",
      p_body: text,
      p_link: safeLink || null
    }).then(function (res) {
      if (res && res.error) {
        setPlanStatus("The plan was not saved.");
        return;
      }
      return refreshPlans();
    });
  }

  function reviewPlan(id, action, body, link) {
    if (!sb || !id) return;
    var safeLink = access.httpsUrl(link);
    if (safeLink === null) {
      setPlanStatus("The link must start with https://");
      return;
    }
    if (action === "edit" && !String(body || "").trim() && !safeLink) {
      setPlanStatus("Add the plan text or a link.");
      return;
    }
    sb.rpc("portal_admin_set_plan", {
      p_id: id,
      p_action: action,
      p_body: action === "edit" ? String(body || "") : null,
      p_link: action === "edit" ? (safeLink || null) : null
    }).then(function (res) {
      if (res && res.error) {
        setPlanStatus("The plan was not saved.");
        return;
      }
      return refreshPlans();
    });
  }

  function saveLetter(editionId, body) {
    if (!sb) return;
    sb.from("portal_letters").insert({ edition_id: editionId, author_user_id: state.session.user.id, body: body }).then(function () {
      return loadEdition(editionId);
    }).then(function () { renderEdition(currentModel()); });
  }

  function saveSleep(editionId, item, response) {
    if (!sb) return;
    sb.from("portal_sleep_logs").insert({ edition_id: editionId, item: item, response: response }).then(function () {
      return loadEdition(editionId);
    }).then(function () { renderEdition(currentModel()); });
  }

  function saveName(editionId, name) {
    if (!sb) return;
    sb.from("portal_editions").update({ display_name: name }).eq("id", editionId).then(function () {
      state.edition.display_name = name;
      renderEdition(currentModel());
    });
  }

  function clearEditionNotes() {
    state.summaries = [];
    state.plans = [];
    state.scans = [];
    state.readings = [];
    state.letters = [];
    state.sleepLogs = [];
    state.blends = [];
    state.blendInternal = [];
  }

  function openEdition(id) {
    state.notice = "";
    state.view = "admin";
    state.edition = editionById(state.editions, id);
    if (!state.edition) {
      clearEditionNotes();
      renderEdition(currentModel());
      return;
    }
    loadEdition(state.edition.id).then(function () {
      renderEdition(currentModel());
    });
  }

  function createEdition(email, name) {
    if (!sb) return;
    var typed = String(email || "").trim().toLowerCase();
    sb.rpc("portal_admin_create_edition", { p_email: typed, p_display_name: name }).then(function (created) {
      if (!created || created.error) {
        var node = $("invite-status");
        if (node) node.textContent = "The sanctuary was not created.";
        return;
      }
      var newId = created.data ? String(created.data) : "";
      return sb.from("portal_editions").select("id,client_email,client_user_id,display_name").order("created_at").then(function (res) {
        var viewer = viewerFrom(state.session, state.profile);
        state.editions = access.visibleEditions(viewer, (res && res.data) || []);
        var next = editionById(state.editions, newId);
        if (!next) {
          state.editions.forEach(function (item) {
            if (String(item.client_email || "").toLowerCase() === typed) next = item;
          });
        }
        state.edition = next;
        state.view = "admin";
        var shown = next && next.client_email ? next.client_email : typed;
        state.notice = "Sanctuary created for " + shown + ". No email was sent. Next step: invite this email in Supabase Authentication > Users.";
        var jobs = [loadPlanDrafts()];
        if (state.edition) jobs.push(loadEdition(state.edition.id));
        else clearEditionNotes();
        return Promise.all(jobs).then(function () {
          renderEdition(currentModel());
        });
      });
    });
  }

  function reviewSummary(id, action, body) {
    if (!sb || !state.edition) return;
    sb.rpc("portal_admin_set_summary", { p_id: id, p_action: action, p_body: body || null }).then(function () {
      return loadEdition(state.edition.id);
    }).then(function () { renderEdition(currentModel()); });
  }

  root.OnenessPortal = {
    renderEdition: renderEdition,
    authReady: authReady,
    BOOKING: BOOKING
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(typeof window !== "undefined" ? window : globalThis);
