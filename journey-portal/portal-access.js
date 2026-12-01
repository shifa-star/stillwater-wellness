/* Visibility rules for the Sanctuary client portal.
   These mirror the row policies. The database still enforces them.
   A signed-out person and a client never receive another client's rows. */
(function (root) {
  "use strict";

  var ADMIN_EMAIL = "shifa@shifaali-scott.com";

  function isAdmin(viewer) {
    if (!viewer || !viewer.userId) return false;
    if (String(viewer.email || "").trim().toLowerCase() === ADMIN_EMAIL) return true;
    return viewer.role === "admin";
  }

  function screenFor(viewer, edition) {
    if (isAdmin(viewer)) return "admin";
    if (!edition) return "missing";
    return "client";
  }

  function ownsEdition(viewer, edition) {
    if (!viewer || !viewer.userId || !edition) return false;
    return edition.client_user_id === viewer.userId;
  }

  function canReadEdition(viewer, edition) {
    if (!viewer || !viewer.userId || !edition) return false;
    return isAdmin(viewer) || ownsEdition(viewer, edition);
  }

  function canReadSummary(viewer, summary, edition) {
    if (!canReadEdition(viewer, edition) || !summary) return false;
    if (isAdmin(viewer)) return true;
    return summary.status === "approved";
  }

  function canReadPlan(viewer, plan, edition) {
    if (!viewer || !viewer.userId || !plan || !edition) return false;
    if (plan.edition_id !== edition.id) return false;
    if (isAdmin(viewer)) return true;
    return ownsEdition(viewer, edition) && plan.status === "approved";
  }

  function httpsUrl(value) {
    var url = String(value == null ? "" : value).trim();
    if (!url) return "";
    if (url.length > 500 || !/^https:\/\/\S+$/.test(url)) return null;
    return url;
  }

  function planLines(text) {
    return String(text == null ? "" : text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  }

  function blankPlanLine(line) {
    return String(line).trim() === "";
  }

  function urlPlanLine(line) {
    var text = String(line).trim();
    return /^https?:\/\/\S+$/i.test(text) || /^www\.\S+$/i.test(text);
  }

  function planHeaderLine(line, prevBlank, nextBlank) {
    var trimmed = String(line).trim();
    if (!trimmed || !prevBlank || !nextBlank) return false;
    if (trimmed.length > 80) return false;
    if (trimmed.charAt(0) === "\u2022") return false;
    if (/^\d+\./.test(trimmed)) return false;
    if (/[.,;]$/.test(trimmed)) return false;
    if (urlPlanLine(trimmed)) return false;
    return true;
  }

  function planBodyLines(text) {
    var lines = planLines(text);
    return lines.map(function (line, index) {
      var prevBlank = index === 0 || blankPlanLine(lines[index - 1]);
      var nextBlank = index === lines.length - 1 || blankPlanLine(lines[index + 1]);
      return { text: line, header: planHeaderLine(line, prevBlank, nextBlank) };
    });
  }

  function renderPlanBody(doc, node, text) {
    while (node.firstChild) node.removeChild(node.firstChild);
    planBodyLines(text).forEach(function (part, index) {
      if (index > 0) node.appendChild(doc.createElement("br"));
      if (!part.text) return;
      var span = doc.createElement("span");
      if (part.header) span.className = "plan-header";
      span.textContent = part.text;
      node.appendChild(span);
    });
  }

  function visibleEditions(viewer, editions) {
    return (editions || []).filter(function (edition) {
      return canReadEdition(viewer, edition);
    });
  }

  function visibleSummaries(viewer, summaries, editions) {
    var byId = {};
    (editions || []).forEach(function (edition) { byId[edition.id] = edition; });
    return (summaries || []).filter(function (summary) {
      return canReadSummary(viewer, summary, byId[summary.edition_id]);
    });
  }

  function visiblePlans(viewer, plans, editions) {
    var byId = {};
    (editions || []).forEach(function (edition) { byId[edition.id] = edition; });
    return (plans || []).filter(function (plan) {
      return plan && plan.status === "approved" && canReadPlan(viewer, plan, byId[plan.edition_id]);
    });
  }

  function progressLines(scans) {
    var ordered = (scans || []).slice().sort(function (a, b) {
      return String(a.scanned_on).localeCompare(String(b.scanned_on));
    });
    if (ordered.length < 2) {
      return ["When a second scan arrives, this page will say what moved, in plain words."];
    }
    var older = categoriesOf(ordered[ordered.length - 2]);
    var newer = categoriesOf(ordered[ordered.length - 1]);
    var names = Object.keys(newer);
    Object.keys(older).forEach(function (name) {
      if (names.indexOf(name) < 0) names.push(name);
    });
    if (!names.length) return ["These scans do not list areas yet."];
    return names.map(function (name) {
      var prev = older[name];
      var next = newer[name];
      if (!prev || !next || typeof prev.raw !== "number" || typeof next.raw !== "number") {
        return name + " is present, and the next scan will make the change easier to see.";
      }
      if (next.raw === prev.raw) return name + " held steady.";
      var toward = typeof next.optimized === "number"
        ? Math.abs(next.optimized - next.raw) < Math.abs(next.optimized - prev.raw)
        : next.raw > prev.raw;
      if (toward) return name + " moved in the direction of the optimized reading.";
      return name + " asks for another look.";
    });
  }

  function categoriesOf(scan) {
    var map = {};
    var list = scan && Array.isArray(scan.categories) ? scan.categories : [];
    list.forEach(function (item) {
      if (item && item.name) map[String(item.name)] = item;
    });
    return map;
  }

  function timeline(summaries, scans, sleepLogs, plans) {
    var items = [];
    (summaries || []).forEach(function (row) {
      if (row.status !== "approved") return;
      items.push({ at: row.reviewed_at || row.created_at, kind: "summary", title: row.title, text: row.body });
    });
    (plans || []).forEach(function (row) {
      if (row.status !== "approved") return;
      items.push({
        at: row.reviewed_at || row.created_at,
        kind: "plan",
        title: row.title || "Wellness Success Plan",
        text: "Your Wellness Success Plan is ready."
      });
    });
    (scans || []).forEach(function (row) {
      items.push({ at: row.scanned_on, kind: "scan", title: row.title || "Scan", text: "A scan was added for " + row.scanned_on + "." });
    });
    (sleepLogs || []).forEach(function (row) {
      items.push({ at: row.logged_on || row.created_at, kind: "retest", title: row.item, text: row.response });
    });
    items.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return items;
  }

  var api = {
    ADMIN_EMAIL: ADMIN_EMAIL,
    isAdmin: isAdmin,
    screenFor: screenFor,
    canReadEdition: canReadEdition,
    canReadSummary: canReadSummary,
    canReadPlan: canReadPlan,
    httpsUrl: httpsUrl,
    planBodyLines: planBodyLines,
    renderPlanBody: renderPlanBody,
    visibleEditions: visibleEditions,
    visibleSummaries: visibleSummaries,
    visiblePlans: visiblePlans,
    progressLines: progressLines,
    timeline: timeline
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.OnenessPortalAccess = api;
})(typeof window !== "undefined" ? window : globalThis);
