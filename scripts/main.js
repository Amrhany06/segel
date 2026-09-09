/**
 * Segel — site behaviour.
 *
 * Two jobs only: shade the sticky header once the page scrolls, and reveal
 * `.reveal` elements as they enter the viewport. Both are no-ops when the
 * visitor prefers reduced motion or when IntersectionObserver is missing.
 */

(function () {
  "use strict";

  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  /* --- Sticky header ----------------------------------------------------- */

  var header = document.getElementById("siteHeader");

  if (header) {
    var syncHeader = function () {
      header.dataset.scrolled = window.scrollY > 8 ? "true" : "false";
    };

    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
  }

  /* --- Scroll reveal ------------------------------------------------------ */

  var targets = document.querySelectorAll(".reveal");

  if (!targets.length) return;

  var showAll = function () {
    for (var i = 0; i < targets.length; i++) {
      targets[i].classList.add("is-visible");
    }
  };

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    showAll();
    return;
  }

  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -60px 0px" }
  );

  targets.forEach(function (target) {
    observer.observe(target);
  });
})();
