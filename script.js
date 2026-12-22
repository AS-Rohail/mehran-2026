/* The Debating Club UAF - public site behaviour. */
(function () {
  "use strict";
  const PAGES = ["home", "about", "president", "cabinet", "events", "gallery", "alumni", "contact"];
  const pageTitle = {
    home: "The Debating Club", about: "About Us", president: "President",
    cabinet: "Our Cabinet", events: "Events", gallery: "Gallery",
    alumni: "Alumni", contact: "Contact"
  };
  let seoPages = {};
  const metadataElement = document.getElementById("seoPageMetadata");
  if (metadataElement && metadataElement.textContent.trim()) {
    try {
      seoPages = JSON.parse(metadataElement.textContent);
    } catch (error) {
      console.error("Page SEO metadata could not be read.", error);
    }
  }
  const pageByPath = Object.fromEntries(PAGES.map(id => [seoPages[id] && seoPages[id].path || `#${id}`, id]));
  const nav = document.getElementById("primaryNavigation");
  const navToggle = document.getElementById("navToggle");
  const navLinks = document.querySelectorAll(".nav-links a");
  const revealSelector = ".about-content,.president-content,.cabinet-card,.events-heading,.event-card,.event-folder-card,.gallery-heading,.gallery-item,.alumni-heading,.alumni-card,.contact-heading,.contact-info,.contact-form";
  let revealObserver = null;

  function revealActivePage() {
    const activePage = document.querySelector(".page.active");
    if (!activePage) return;
    const targets = activePage.querySelectorAll(revealSelector);
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targets.forEach(target => target.classList.add("is-visible"));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -24px 0px" });
    }
    targets.forEach(target => {
      if (target.classList.contains("scroll-reveal")) return;
      target.classList.add("scroll-reveal");
      if (target.getBoundingClientRect().top < window.innerHeight * 0.95) {
        target.classList.add("is-visible");
      } else {
        revealObserver.observe(target);
      }
    });
  }

  function setActiveLink(id) {
    navLinks.forEach(link => {
      const active = link.getAttribute("href") === (seoPages[id] && seoPages[id].path || `#${id}`);
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
  }

  function getPageIdFromLocation() {
    const requestedHash = window.location.hash.slice(1).toLowerCase();
    if (PAGES.includes(requestedHash)) return requestedHash;
    const pathname = window.location.pathname.replace(/\.html$/i, "").replace(/\/+$/, "") || "/";
    return pageByPath[pathname] || "home";
  }

  function updatePageMetadata(id) {
    const metadata = seoPages[id];
    document.title = metadata ? metadata.title : `${pageTitle[id]} | The Debating Club | University of Agriculture Faisalabad`;
    if (!metadata) return;
    const canonical = `https://the-debating-club-uaf.vercel.app${metadata.path === "/" ? "/" : metadata.path}`;
    const setContent = (selector, content) => {
      const element = document.querySelector(selector);
      if (element) element.setAttribute("content", content);
    };
    setContent('meta[name="description"]', metadata.description);
    setContent('meta[property="og:title"]', metadata.title);
    setContent('meta[property="og:description"]', metadata.description);
    setContent('meta[property="og:url"]', canonical);
    setContent('meta[name="twitter:title"]', metadata.title);
    setContent('meta[name="twitter:description"]', metadata.description);
    const canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) canonicalLink.setAttribute("href", canonical);
  }

  function closeNavigation() {
    if (!nav || !navToggle) return;
    nav.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Open navigation menu");
  }

  function showPage() {
    const id = getPageIdFromLocation();
    document.querySelectorAll(".page").forEach(el => el.classList.toggle("active", el.id === `page-${id}`));
    setActiveLink(id);
    revealActivePage();
    updatePageMetadata(id);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    closeNavigation();
  }
  window.addEventListener("hashchange", showPage);
  window.addEventListener("popstate", showPage);
  window.addEventListener("DOMContentLoaded", showPage, { once: true });
  showPage();

  if (nav && navToggle) {
    navToggle.addEventListener("click", function () {
      const open = nav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeNavigation();
    });
  }

  window.addEventListener("scroll", function () {
    const activePage = document.querySelector(".page.active");
    const activeSection = activePage && activePage.querySelector("section[id]");
    if (activeSection) setActiveLink(activeSection.id);
  }, { passive: true });

  const main = document.querySelector("main");
  if (main && "MutationObserver" in window) {
    new MutationObserver(revealActivePage).observe(main, { childList: true, subtree: true });
  }

  const welcome = document.getElementById("welcomeScreen");
  if (welcome) {
    const seenKey = "tdc-welcome-seen";
    let seen = false;
    try { seen = sessionStorage.getItem(seenKey) === "true"; } catch (error) {
      console.warn("Welcome screen session storage is unavailable.", error);
    }

    document.querySelectorAll("[data-logo]").forEach(image => {
      image.addEventListener("load", function () {
        image.parentElement.classList.add("logo-available");
      }, { once: true });
      image.addEventListener("error", function () {
        if (image.closest(".welcome-logo")) image.parentElement.classList.add("logo-unavailable");
        else image.remove();
      }, { once: true });
      fetch(image.dataset.logo, { method: "HEAD" }).then(function (response) {
        if (response.ok) image.src = image.dataset.logo;
      }).catch(function (error) {
        console.warn("A club logo could not be checked.", error);
      });
    });

    if (!seen) {
      try { sessionStorage.setItem(seenKey, "true"); } catch (error) {
        console.warn("Welcome screen session storage is unavailable.", error);
      }
      welcome.hidden = false;
      const dismiss = function () {
        if (welcome.hidden || welcome.classList.contains("is-closing")) return;
        welcome.classList.add("is-closing");
        window.setTimeout(function () {
          welcome.hidden = true;
          welcome.classList.remove("is-closing");
        }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 350);
        window.clearTimeout(welcome.dismissTimer);
      };
      welcome.dismissTimer = window.setTimeout(dismiss, 4000);
      document.getElementById("welcomeExplore").addEventListener("click", dismiss);
      document.getElementById("welcomeSkip").addEventListener("click", dismiss);
    }
  }

  const form = document.getElementById("contactForm");
  if (form) {
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.className = "form-status";
    form.appendChild(status);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const name = form.elements.namedItem("name").value.trim();
      const email = form.elements.namedItem("email").value.trim();
      const subject = form.elements.namedItem("subject").value.trim();
      const message = form.elements.namedItem("message").value.trim();
      if (![name, email, subject, message].every(Boolean)) {
        status.textContent = "Please complete every field.";
        return;
      }
      const text = `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\nMessage: ${message}`;
      const url = `https://wa.me/923276985137?text=${encodeURIComponent(text)}`;
      // Do not request the "noopener" window feature here: browsers return null
      // for that feature even when the new tab opens successfully.
      const opened = window.open(url, "_blank");
      if (!opened) {
        status.textContent = "Your browser blocked the WhatsApp window. Use the WhatsApp contact button or allow pop-ups.";
        return;
      }
      opened.opener = null;
      status.textContent = "WhatsApp opened with your message. Review it and press Send in WhatsApp.";
      form.reset();
    });
  }
})();
