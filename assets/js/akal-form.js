/* AKAL Engineering — project inquiry form submission
   Posts to a Google Apps Script web app, which appends the row to a
   Google Sheet and emails the team.

   SETUP: paste the web app URL from your Apps Script deployment below.
   It ends in /exec (not /dev). This URL is a public endpoint, not a
   secret, but it is also the only thing standing between the form and
   your sheet, so keep the honeypot and validation in place. */
(function () {
  "use strict";

  var ENDPOINT = "https://script.google.com/macros/s/AKfycbzxxPMM0UQfBWxU2l8l04fEUsvxtwraB2Lf461R83vmxYVZE9NBizTiS3wWyFCwB3_F/exec";

  var form = document.getElementById("akf");
  if (!form) return;

  var btn    = document.getElementById("akf-submit");
  var errEl  = document.getElementById("akf-err");
  var okBox  = document.getElementById("akf-ok");
  var badBox = document.getElementById("akf-bad");

  var REQUIRED = ["name", "company", "email", "message"];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setInvalid(field, yes) {
    if (field) field.setAttribute("aria-invalid", yes ? "true" : "false");
  }

  function validate() {
    var problems = [];
    REQUIRED.forEach(function (n) {
      var f = form.elements[n];
      var empty = !f || !String(f.value).trim();
      setInvalid(f, empty);
      if (empty) problems.push(n);
    });

    var em = form.elements.email;
    if (em && em.value.trim() && !EMAIL_RE.test(em.value.trim())) {
      setInvalid(em, true);
      problems.push("email-format");
    }

    if (!problems.length) return null;
    if (problems.length === 1 && problems[0] === "email-format") {
      return "That email address does not look right. Please check it.";
    }
    return "Please complete the required fields.";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    okBox.classList.remove("show");
    badBox.classList.remove("show");

    var problem = validate();
    if (problem) {
      errEl.textContent = problem;
      var firstBad = form.querySelector('[aria-invalid="true"]');
      if (firstBad) firstBad.focus();
      return;
    }
    errEl.textContent = "";

    if (ENDPOINT.indexOf("PASTE_YOUR") === 0) {
      badBox.classList.add("show");
      console.error("AKAL form: ENDPOINT is not configured in assets/js/akal-form.js");
      return;
    }

    var data = new URLSearchParams();
    ["name", "company", "email", "phone", "industry", "service",
     "stage", "timeline", "message", "website"].forEach(function (n) {
      var f = form.elements[n];
      data.append(n, f ? String(f.value).trim() : "");
    });
    data.append("page", location.href);

    var original = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Sending\u2026";

    /* URLSearchParams keeps this a "simple" request, so the browser
       sends no CORS preflight, which Apps Script cannot answer. */
    fetch(ENDPOINT, { method: "POST", body: data })
      .then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); })
      .then(function (res) {
        if (res && res.ok) {
          form.querySelector(".akf-grid").style.display = "none";
          form.querySelector(".akf-actions").style.display = "none";
          okBox.classList.add("show");
          okBox.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          throw new Error(res && res.error ? res.error : "submit failed");
        }
      })
      .catch(function (err) {
        console.error("AKAL form:", err);
        badBox.classList.add("show");
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = original;
      });
  });

  /* Clear the invalid state as soon as someone starts fixing it */
  form.addEventListener("input", function (e) {
    if (e.target.getAttribute("aria-invalid") === "true") {
      setInvalid(e.target, false);
      errEl.textContent = "";
    }
  });
})();
