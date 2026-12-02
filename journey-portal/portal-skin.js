/* Sanctuary portal: My Skin Health Ritual (shared) and My Custom Blend (private).
   The browser never decides who may read a row. Row security does. These helpers only
   draw what the database returned, and hide drafts as a second guard. */
(function (root) {
  "use strict";

  var CONTACT = "mailto:shifa@shifaali-scott.com?subject=" + encodeURIComponent("My Skin Health Ritual question");

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function steps(text) {
    return String(text || "").split(/\r?\n/).map(function (line) {
      return line.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/, "").trim();
    }).filter(Boolean);
  }

  function isAdminViewer(viewer) {
    return !!viewer && viewer.role === "admin";
  }

  function visibleRitual(viewer, settings, products) {
    var admin = isAdminViewer(viewer);
    var s = settings && (admin || settings.status === "approved") ? settings : null;
    var p = (products || []).filter(function (row) { return admin || row.status === "approved"; })
      .slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    return { settings: s, products: p };
  }

  function visibleBlends(viewer, blends, edition) {
    var admin = isAdminViewer(viewer);
    return (blends || []).filter(function (row) {
      if (!edition || row.edition_id !== edition.id) return false;
      if (admin) return true;
      return row.status === "approved" && edition.client_user_id === viewer.userId;
    });
  }

  function hasBlend(viewer, blends, edition) {
    return visibleBlends(viewer, blends, edition).length > 0;
  }

  function draftBadge(status, admin) {
    if (!admin || status === "approved") return "";
    return '<p class="draft-flag" role="note">' + (status === "hidden" ? "Hidden" : "Draft") + ". Only you can see this. The client sees nothing until you approve it.</p>";
  }

  function stepBlock(label, text) {
    var list = steps(text);
    if (!list.length) return "";
    return '<div class="ritual-when"><h4>' + esc(label) + "</h4><ol>"
      + list.map(function (line) { return "<li>" + esc(line) + "</li>"; }).join("")
      + "</ol></div>";
  }

  function ritualHtml(viewer, settings, products) {
    var admin = isAdminViewer(viewer);
    var v = visibleRitual(viewer, settings, products);
    var head = '<section class="panel ritual"><h2>My Skin Health Ritual</h2>';
    if (!v.settings && !v.products.length) {
      return head + "<p>Your Skin Health Ritual will appear here once Clan Mother has shared it.</p></section>";
    }
    var out = head + draftBadge(v.settings ? v.settings.status : "draft", admin);
    if (v.settings && v.settings.intro) out += "<p>" + esc(v.settings.intro) + "</p>";
    if (v.settings && v.settings.go_slowly) out += '<p class="ritual-slow">' + esc(v.settings.go_slowly) + "</p>";
    if (v.settings && v.settings.patch_test) {
      out += '<div class="ritual-note"><h3>Patch test first</h3><p>' + esc(v.settings.patch_test) + "</p></div>";
    }
    out += v.products.map(function (row) {
      var body = stepBlock("Morning", row.morning) + stepBlock("Evening", row.evening) + stepBlock("Weekly", row.weekly);
      return '<article class="ritual-product"><h3>' + esc(row.product_name) + "</h3>"
        + draftBadge(row.status, admin)
        + (row.about ? "<p>" + esc(row.about) + "</p>" : "")
        + body + "</article>";
    }).join("");
    out += '<p class="row"><a class="pill" href="' + CONTACT + '">Message Clan Mother</a></p></section>';
    return out;
  }

  function dateText(value) {
    var text = String(value || "");
    if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return "";
    var d = new Date(text.slice(0, 10) + "T12:00:00Z");
    if (isNaN(d.getTime())) return text.slice(0, 10);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  }

  function recipeRows(recipe) {
    var list = Array.isArray(recipe) ? recipe : [];
    var hasWhy = list.some(function (r) { return r && String(r.why || "").trim(); });
    var rows = list.map(function (r) {
      return "<tr><td>" + esc(r.ingredient) + "</td><td>" + esc(r.amount || "") + "</td>"
        + (hasWhy ? "<td>" + esc(r.why || "") + "</td>" : "") + "</tr>";
    }).join("");
    return '<table class="scan-table blend-table"><thead><tr><th>Ingredient</th><th>Amount</th>'
      + (hasWhy ? "<th>Why it is in your blend</th>" : "") + "</tr></thead><tbody>" + rows + "</tbody></table>";
  }

  // "Reorder in 30 to 45 days" is plain text. When it names a day range and the blend has a made-on date,
  // the matching calendar window is added. A fixed reorder_on date is used only when there is no text.
  function reorderLine(b) {
    var text = String(b.reorder_text || "").trim();
    if (text) {
      var range = /(\d+)\s*(?:to|-)\s*(\d+)\s*days/i.exec(text);
      var start = /^\d{4}-\d{2}-\d{2}/.test(String(b.made_on || "")) ? new Date(String(b.made_on).slice(0, 10) + "T12:00:00Z") : null;
      if (range && start && !isNaN(start.getTime())) {
        var a = new Date(start.getTime() + parseInt(range[1], 10) * 86400000);
        var z = new Date(start.getTime() + parseInt(range[2], 10) * 86400000);
        var fmt = function (d) { return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); };
        return text + " (" + fmt(a) + " to " + fmt(z) + ")";
      }
      return text;
    }
    var when = dateText(b.reorder_on);
    return when ? "Refresh or reorder by " + when : "";
  }

  function blendHtml(viewer, blends, edition) {
    var admin = isAdminViewer(viewer);
    var list = visibleBlends(viewer, blends, edition);
    if (!list.length) return "";
    return '<section class="panel blend"><h2>My Custom Blend</h2>'
      + '<p class="note">Blended for you alone. Please keep this recipe private.</p>'
      + list.map(function (b) {
        var made = dateText(b.made_on);
        var reorder = reorderLine(b);
        var meta = [];
        if (made) meta.push("Blended " + made);
        if (reorder) meta.push(reorder);
        return '<article class="blend-card"><h3>' + esc(b.blend_name) + "</h3>"
          + draftBadge(b.status, admin)
          + (meta.length ? '<p class="note">' + esc(meta.join(". ")) + ".</p>" : "")
          + "<h4>Recipe</h4>" + recipeRows(b.recipe)
          + (steps(b.how_to_use).length ? "<h4>How to use</h4><ul>" + steps(b.how_to_use).map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>" : "")
          + (String(b.how_to_store || "").trim() ? "<h4>How to store</h4><p>" + esc(b.how_to_store) + "</p>" : "")
          + (String(b.clan_mother_notes || "").trim() ? '<h4>Notes from Clan Mother</h4><p class="plan-body">' + esc(b.clan_mother_notes) + "</p>" : "")
          + (String(b.recipe_source || "").trim() ? '<p class="note">Recipe source: ' + esc(b.recipe_source) + "</p>" : "")
          + "</article>";
      }).join("")
      + '<p class="row"><a class="pill quiet" href="' + CONTACT + '">Message Clan Mother</a></p></section>';
  }

  /* ---------- Clan Mother (admin) editors ---------- */

  function recipeToText(recipe) {
    return (Array.isArray(recipe) ? recipe : []).map(function (r) {
      return [r.ingredient || "", r.amount || "", r.why || ""].join(" | ").replace(/( \| )+$/, "");
    }).join("\n");
  }

  function textToRecipe(text) {
    return String(text || "").split(/\r?\n/).map(function (line) {
      var parts = line.split("|").map(function (p) { return p.trim(); });
      return { ingredient: parts[0] || "", amount: parts[1] || "", why: parts.slice(2).join(" | ") };
    }).filter(function (r) { return r.ingredient; });
  }

  function statusSelect(name, value, allowHidden) {
    var opts = ["draft", "approved"].concat(allowHidden ? ["hidden"] : []);
    return '<select data-f="' + name + '">' + opts.map(function (o) {
      return '<option value="' + o + '"' + (o === value ? " selected" : "") + ">" + o.charAt(0).toUpperCase() + o.slice(1) + "</option>";
    }).join("") + "</select>";
  }

  function ritualAdminHtml(settings, products) {
    var s = settings || { intro: "", patch_test: "", go_slowly: "", status: "draft" };
    var out = '<section class="panel" id="skin-admin"><h2>Skin Health Ritual (all clients)</h2>'
      + "<p>One edit here updates every client's page. Nothing is shown to a client until its status is Approved.</p>"
      + '<form data-skin-settings><label>Opening line</label><textarea data-f="intro">' + esc(s.intro) + "</textarea>"
      + '<label>Go slowly line</label><textarea data-f="go_slowly">' + esc(s.go_slowly) + "</textarea>"
      + '<label>Patch test note</label><textarea data-f="patch_test">' + esc(s.patch_test) + "</textarea>"
      + "<label>Status</label>" + statusSelect("status", s.status, false)
      + '<div class="row"><button class="pill" type="submit">Save</button></div><p class="status" data-msg></p></form>';
    (products || []).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); }).forEach(function (p) {
      out += '<form class="letter" data-skin-product="' + esc(p.id) + '"><h3>' + esc(p.product_name) + "</h3>"
        + '<label>Product name</label><input data-f="product_name" value="' + esc(p.product_name) + '" maxlength="160">'
        + '<label>About (one gentle line)</label><textarea data-f="about">' + esc(p.about) + "</textarea>"
        + '<label>Morning steps (one per line)</label><textarea data-f="morning">' + esc(p.morning) + "</textarea>"
        + '<label>Evening steps (one per line)</label><textarea data-f="evening">' + esc(p.evening) + "</textarea>"
        + '<label>Weekly steps (one per line)</label><textarea data-f="weekly">' + esc(p.weekly) + "</textarea>"
        + '<label>Order</label><input data-f="sort_order" type="number" value="' + esc(p.sort_order) + '">'
        + "<label>Status</label>" + statusSelect("status", p.status, false)
        + '<div class="row"><button class="pill" type="submit">Save product</button></div><p class="status" data-msg></p></form>';
    });
    return out + "</section>";
  }

  function blendAdminHtml(edition, blends, internal) {
    if (!edition) return "";
    var mine = (blends || []).filter(function (b) { return b.edition_id === edition.id; });
    var notes = {};
    (internal || []).forEach(function (n) { notes[n.blend_id] = n.admin_note; });
    var out = '<section class="panel" id="blend-admin"><h2>Custom Blend for ' + esc(edition.display_name || edition.client_email) + "</h2>"
      + "<p>Private to this client. Only an Approved blend is visible to her. A Draft or Hidden blend shows to you alone.</p>";
    function form(b) {
      var isNew = !b;
      b = b || { id: "", blend_name: "", made_on: "", recipe: [], how_to_use: "", how_to_store: "", reorder_on: "", reorder_text: "", clan_mother_notes: "", recipe_source: "", status: "draft" };
      return '<form class="letter" data-blend="' + esc(b.id) + '">'
        + "<h3>" + (isNew ? "Add a blend" : esc(b.blend_name)) + "</h3>"
        + (notes[b.id] ? '<p class="draft-flag">' + esc(notes[b.id]) + "</p>" : "")
        + '<label>Blend name</label><input data-f="blend_name" value="' + esc(b.blend_name) + '" maxlength="160">'
        + '<label>Date made</label><input data-f="made_on" type="date" value="' + esc(String(b.made_on || "").slice(0, 10)) + '">'
        + "<label>Recipe, one per line: ingredient | amount | why it is in the blend</label>"
        + '<textarea data-f="recipe">' + esc(recipeToText(b.recipe)) + "</textarea>"
        + "<label>How to use (one step per line)</label>" + '<textarea data-f="how_to_use">' + esc(b.how_to_use) + "</textarea>"
        + "<label>How to store</label>" + '<textarea data-f="how_to_store">' + esc(b.how_to_store) + "</textarea>"
        + '<label>Reorder, in plain words (for example: Reorder in 30 to 45 days)</label><input data-f="reorder_text" value="' + esc(b.reorder_text) + '" maxlength="200">'
        + '<label>Or a fixed reorder date (used only when the words above are empty)</label><input data-f="reorder_on" type="date" value="' + esc(String(b.reorder_on || "").slice(0, 10)) + '">'
        + "<label>Notes from Clan Mother (the client sees these)</label>" + '<textarea data-f="clan_mother_notes">' + esc(b.clan_mother_notes) + "</textarea>"
        + '<label>Recipe source</label><input data-f="recipe_source" value="' + esc(b.recipe_source) + '" maxlength="300">'
        + '<label>Private note to yourself (never shown to the client)</label><textarea data-f="admin_note">' + esc(notes[b.id] || "") + "</textarea>"
        + "<label>Status</label>" + statusSelect("status", b.status, true)
        + '<div class="row"><button class="pill" type="submit">' + (isNew ? "Save blend" : "Save changes") + '</button></div><p class="status" data-msg></p></form>';
    }
    mine.forEach(function (b) { out += form(b); });
    out += form(null) + "</section>";
    return out;
  }

  function val(form, name) {
    var node = form.querySelector('[data-f="' + name + '"]');
    return node ? node.value : "";
  }

  function say(form, text) {
    var node = form.querySelector("[data-msg]");
    if (node) node.textContent = text || "";
  }

  function bindAdmin(host, ctx) {
    var sb = ctx.sb;
    if (!host || !sb) return;
    host.querySelectorAll("[data-skin-settings]").forEach(function (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        sb.rpc("portal_admin_save_skin_settings", {
          p_intro: val(form, "intro"), p_patch_test: val(form, "patch_test"),
          p_go_slowly: val(form, "go_slowly"), p_status: val(form, "status")
        }).then(function (res) {
          if (res && res.error) return say(form, "Not saved.");
          return ctx.refresh("Saved.");
        });
      });
    });
    host.querySelectorAll("[data-skin-product]").forEach(function (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        sb.rpc("portal_admin_save_skin_product", {
          p_id: form.getAttribute("data-skin-product"), p_product_name: val(form, "product_name"),
          p_about: val(form, "about"), p_morning: val(form, "morning"), p_evening: val(form, "evening"),
          p_weekly: val(form, "weekly"), p_sort: parseInt(val(form, "sort_order"), 10) || 100, p_status: val(form, "status")
        }).then(function (res) {
          if (res && res.error) return say(form, "Not saved.");
          return ctx.refresh("Saved.");
        });
      });
    });
    host.querySelectorAll("[data-blend]").forEach(function (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var id = form.getAttribute("data-blend");
        var recipe = textToRecipe(val(form, "recipe"));
        if (val(form, "status") === "approved" && !recipe.length) return say(form, "Add the recipe before approving.");
        sb.rpc("portal_admin_save_blend", {
          p_id: id || null, p_edition: ctx.edition.id, p_name: val(form, "blend_name"),
          p_made_on: val(form, "made_on") || null, p_recipe: recipe, p_use: val(form, "how_to_use"),
          p_store: val(form, "how_to_store"), p_reorder: val(form, "reorder_on") || null,
          p_reorder_text: val(form, "reorder_text"),
          p_notes: val(form, "clan_mother_notes"), p_source: val(form, "recipe_source"),
          p_status: val(form, "status"), p_admin_note: val(form, "admin_note")
        }).then(function (res) {
          if (res && res.error) return say(form, "Not saved.");
          return ctx.refresh("Saved.");
        });
      });
    });
  }

  /* ---------- loaders (an unrun migration returns an error object, never breaks the page) ---------- */

  function loadRitual(sb) {
    return Promise.all([
      sb.from("portal_skin_ritual_settings").select("id,intro,patch_test,go_slowly,status").eq("id", 1).maybeSingle(),
      sb.from("portal_skin_ritual_products").select("id,sort_order,product_name,about,morning,evening,weekly,status").order("sort_order")
    ]).then(function (parts) {
      return { settings: (parts[0] && parts[0].data) || null, products: (parts[1] && parts[1].data) || [] };
    }).catch(function () { return { settings: null, products: [] }; });
  }

  function loadBlends(sb, editionId, admin) {
    var jobs = [sb.from("portal_custom_blends")
      .select("id,edition_id,blend_name,made_on,recipe,how_to_use,how_to_store,reorder_on,reorder_text,clan_mother_notes,recipe_source,status")
      .eq("edition_id", editionId)];
    if (admin) jobs.push(sb.from("portal_custom_blend_internal").select("blend_id,admin_note"));
    return Promise.all(jobs).then(function (parts) {
      return { blends: (parts[0] && parts[0].data) || [], internal: (parts[1] && parts[1].data) || [] };
    }).catch(function () { return { blends: [], internal: [] }; });
  }

  var api = {
    steps: steps,
    visibleRitual: visibleRitual,
    visibleBlends: visibleBlends,
    hasBlend: hasBlend,
    ritualHtml: ritualHtml,
    blendHtml: blendHtml,
    ritualAdminHtml: ritualAdminHtml,
    blendAdminHtml: blendAdminHtml,
    recipeToText: recipeToText,
    textToRecipe: textToRecipe,
    bindAdmin: bindAdmin,
    loadRitual: loadRitual,
    loadBlends: loadBlends
  };
  root.OnenessPortalSkin = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
