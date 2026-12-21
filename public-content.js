/* Public Firestore content integration. Static event folders remain available as a fallback. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getFirestore, collection, getDocs, query, where, limit, orderBy, documentId, startAfter } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig, appCheckSiteKey } from "./admin/firebase-config.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app-check.js";

const app = initializeApp(firebaseConfig, "public-site");
if (appCheckSiteKey.trim()) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(appCheckSiteKey.trim()),
    isTokenAutoRefreshEnabled: true
  });
}
const db = getFirestore(app);
const EVENT_FOLDERS = [
  { key: "general-meeting", title: "General Meeting", description: "Meetings, discussions and activities of The Debating Club UAF." },
  { key: "zauq-e-bayan", title: "Zauq-e-Bayan – In House Declamation Contest", description: "Moments from our in-house declamation contest." },
  { key: "marka-e-haq", title: "Marka-e-Haq – All Faisalabad Bilingual Declamation Contest", description: "Highlights from the All Faisalabad bilingual declamation contest." },
  { key: "andaz-e-bayan", title: "Andaz-e-Bayan – All Pakistan Bilingual Declamation Contest and Punjabi Natara", description: "Highlights from the All Pakistan bilingual declamation contest and Punjabi Natara." },
  { key: "riwayat", title: "Riwayat – All Pakistan Conventional Debating Championship", description: "Memories from the All Pakistan conventional debating championship." }
];
const safeUrl = value => {
  try { const u = new URL(String(value)); return u.protocol === "https:" ? u.href : ""; }
  catch { return ""; }
};
const node = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = String(text);
  return el;
};
async function readAllMatching(name, filters) {
  const rows = [];
  const pageSize = 100;
  let cursor = null;
  while (true) {
    const constraints = [...filters, orderBy(documentId()), limit(pageSize)];
    if (cursor) constraints.push(startAfter(cursor));
    const snapshot = await getDocs(query(collection(db, name), ...constraints));
    rows.push(...snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
    if (snapshot.docs.length < pageSize) break;
    cursor = snapshot.docs[snapshot.docs.length - 1];
  }
  return rows;
}
async function readPublished(name) {
  return readAllMatching(name, [where("published", "==", true)]);
}
async function readCabinet() {
  return readAllMatching("cabinet", [where("status", "in", ["Current", "Alumni"])]);
}
function renderAnnouncements(items) {
  const host = document.getElementById("public-announcements");
  if (!host || !items.length) return;
  host.replaceChildren();
  items.forEach(item => {
    const card = node("article", "event-card");
    card.append(node("div", "event-icon", "📢"), node("h3", "", item.title || "Announcement"), node("p", "", item.body || ""));
    host.append(card);
  });
}
function renderEvents(events, gallery) {
  const host = document.getElementById("public-event-folders");
  const detail = document.getElementById("public-event-detail");
  if (!host || !detail) return;
  host.replaceChildren();
  detail.hidden = true;
  EVENT_FOLDERS.forEach(folder => {
    const eventRecord = events.find(item => item.eventKey === folder.key) ||
      events.find(item => (item.title || "").toLowerCase() === folder.title.toLowerCase());
    const mediaCount = gallery.filter(item => item.eventKey === folder.key).length;
    const card = node("button", "event-folder-card");
    card.type = "button";
    card.setAttribute("aria-label", `Open ${folder.title} event gallery`);
    card.append(node("span", "event-folder-icon", "📁"));
    card.append(node("h3", "", folder.title));
    card.append(node("p", "", eventRecord?.body || folder.description));
    card.append(node("span", "event-folder-meta", `${mediaCount} photo/video item${mediaCount === 1 ? "" : "s"} · Open event →`));
    card.addEventListener("click", () => openEventFolder(folder, eventRecord, gallery, host, detail));
    host.append(card);
  });
}
function openEventFolder(folder, eventRecord, allMedia, host, detail) {
  host.hidden = true;
  detail.hidden = false;
  detail.replaceChildren();
  const back = node("button", "event-back-button", "← All Events");
  back.type = "button";
  back.addEventListener("click", () => { detail.hidden = true; host.hidden = false; });
  detail.append(back);
  detail.append(node("p", "section-label", "EVENT GALLERY"));
  detail.append(node("h2", "event-detail-title", folder.title));
  const description = eventRecord?.body || folder.description;
  if (description) detail.append(node("p", "event-detail-description", description));
  if (eventRecord?.date) detail.append(node("p", "event-detail-date", `Date: ${eventRecord.date}`));
  if (eventRecord?.venue) detail.append(node("p", "event-detail-date", `Venue: ${eventRecord.venue}`));
  const media = allMedia.filter(item => item.eventKey === folder.key);
  const photos = media.filter(item => item.type === "Photo");
  const videos = media.filter(item => item.type === "Video upload" || item.type === "Video link");
  detail.append(node("h3", "event-media-heading", `Photos (${photos.length})`));
  const photoGrid = node("div", "event-media-grid");
  photos.forEach(item => {
    const card = node("article", "event-media-card");
    const img = document.createElement("img");
    img.src = safeUrl(item.url); img.alt = item.title || folder.title; img.loading = "lazy";
    card.append(img);
    if (item.title) card.append(node("p", "gallery-caption", item.title));
    photoGrid.append(card);
  });
  if (!photos.length) photoGrid.append(node("p", "event-empty", "No photos have been added to this event yet."));
  detail.append(photoGrid);
  detail.append(node("h3", "event-media-heading", `Videos (${videos.length})`));
  const videoGrid = node("div", "event-media-grid video-grid");
  videos.forEach(item => {
    const card = node("article", "event-media-card");
    if (item.type === "Video upload") {
      const video = document.createElement("video");
      video.src = safeUrl(item.url); video.controls = true; video.preload = "metadata";
      video.playsInline = true;
      card.append(video);
    } else {
      const link = node("a", "gallery-video-link", item.title || "Watch event video");
      link.href = safeUrl(item.url); link.target = "_blank"; link.rel = "noopener noreferrer";
      link.textContent = `${item.title || "Watch event video"} ↗`;
      card.append(link);
    }
    if (item.title) card.append(node("p", "gallery-caption", item.title));
    videoGrid.append(card);
  });
  if (!videos.length) videoGrid.append(node("p", "event-empty", "No videos have been added to this event yet."));
  detail.append(videoGrid);
  detail.scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderGallery(items) {
  const host = document.querySelector("#page-gallery .gallery-container");
  if (!host || !items.length) return;
  const validItems = items.filter(item => !item.eventKey && safeUrl(item.url));
  if (!validItems.length) return;
  host.replaceChildren();
  validItems.forEach(item => {
    const card = node("div", "gallery-item");
    const url = safeUrl(item.url);
    if (item.type === "Video upload") {
      const video = document.createElement("video"); video.src = url; video.controls = true; video.preload = "metadata"; card.append(video);
    } else if (item.type === "Video link") {
      const link = node("a", "gallery-video-link", item.title || "Watch club video");
      link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; card.append(link);
    } else {
      const img = document.createElement("img"); img.src = url; img.alt = item.title || "The Debating Club event";
      img.loading = "lazy"; img.decoding = "async"; card.append(img);
    }
    if (item.title) card.append(node("p", "gallery-caption", item.title));
    host.append(card);
  });
}
function renderCabinet(items) {
  const host = document.querySelector("#page-cabinet .cabinet-container");
  if (!host || !items.length) return;
  host.replaceChildren();
  items.forEach(item => {
    const card = node("article", "cabinet-card");
    const url = safeUrl(item.photoURL);
    if (url) {
      const img = document.createElement("img"); img.src = url; img.alt = item.name ? `${item.name} portrait` : "Cabinet member";
      img.loading = "lazy"; img.decoding = "async";
      img.addEventListener("error", () => img.remove(), { once: true }); card.append(img);
    }
    card.append(node("h3", "", item.name || "Club member"), node("p", "", item.role || "Member"));
    host.append(card);
  });
}
async function initPublicContent() {
  const [announcementsTask, eventsTask, galleryTask, cabinetTask] = await Promise.allSettled([
    readPublished("announcements"), readPublished("events"), readPublished("gallery"), readCabinet()
  ]);
  if (announcementsTask.status === "fulfilled") renderAnnouncements(announcementsTask.value);
  else console.warn("Live announcements unavailable; showing bundled content.", announcementsTask.reason);
  const events = eventsTask.status === "fulfilled" ? eventsTask.value : [];
  const gallery = galleryTask.status === "fulfilled" ? galleryTask.value : [];
  renderEvents(events, gallery);
  if (galleryTask.status === "fulfilled") renderGallery(gallery);
  else console.warn("Live gallery unavailable; showing bundled content.", galleryTask.reason);
  if (cabinetTask.status === "fulfilled") renderCabinet(cabinetTask.value);
  else console.warn("Live cabinet unavailable; showing bundled content.", cabinetTask.reason);
}
initPublicContent();
