import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CRT_APPS } from "@/config/crtApps";
import { contactSheet, educationData, projectsData } from "@/data/content";
import { DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { musicPicks } from "@/lib/crtApps/music/index";
import { readerItems, readerText } from "@/lib/crtApps/safari";
import { appControlHit, appLayout, AppSession, draftUrl, mailItems, type AppItem } from "@/lib/crtApps/state";

function checkTargets(items: readonly AppItem[]) {
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  for (const { id, x, y, width, height, href } of items) {
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0, id);
    assert.ok(x + width <= CRT_APPS.width && y + height <= CRT_APPS.height, id);
    if (href?.startsWith("/")) assert.ok(existsSync("public" + href), href);
  }
}

for (const [width, height] of [[640, 480], [1440, 900], [2560, 1080]]) {
  const safeTop = height * .84;
  const layout = appLayout(width, height, safeTop);
  assert.ok(layout.x >= 0 && layout.y >= 0 && layout.y + layout.height <= safeTop + 1e-8);
  assert.ok(Math.abs(layout.x * 2 + layout.width - width) < 1e-8);
}
const { x, y, pitch } = CRT_APPS.traffic;
assert.equal(appControlHit(x, y), "close");
assert.equal(appControlHit(x + pitch, y), "minimize");
assert.equal(appControlHit(x + 2 * pitch, y), null);

const session = new AppSession();
checkTargets(mailItems);
assert.equal(session.validate(), "subject");
session.updateField("subject", "Cześć & 👋", 0, 0);
assert.equal(session.validate(), "body");
session.updateField("body", "A + B\n\nCzy możemy?", 0, 0);
assert.equal(session.validate(), null);
assert.equal(draftUrl("   ", "Email"), null);
assert.equal(draftUrl("Hi", "\t"), null);
const url = new URL(draftUrl(session.mail.subject + "\r\nbcc: test", session.mail.body)!);
assert.equal(url.protocol, "mailto:");
assert.equal(url.pathname, contactSheet.email);
assert.deepEqual([...url.searchParams], [["subject", "Cześć & 👋 bcc: test"], ["body", "A + B\r\n\r\nCzy możemy?"]]);

for (const mode of ["", ":list"]) {
  for (const folder of ["portfolio", "projects", "documents", "pictures"]) {
    session.openFolder(folder + mode);
    checkTargets(session.files);
    const files = session.files.filter(item => item.href).map(item => item.href);
    if (folder === "projects") assert.deepEqual(files, projectsData.map(item => item.link));
    if (folder === "documents") assert.deepEqual(files, [contactSheet.pdf, ...educationData.map(item => "/theses/" + item.file + ".pdf")]);
    if (folder !== "portfolio") assert.ok(session.files.some(item => item.id === "back" && item.folder === "portfolio" + mode));
  }
}
session.read("experience");
session.turn(-1);
assert.equal(session.section, "experience");
session.scrollReader(128, 200);
session.scrollReader(128, 210);
assert.equal(session.section, "projects");
session.scrollReader(-128, 230);
assert.equal(session.section, "experience");
for (const section of DETAILS_SECTION_KEYS) {
  session.read(section);
  const items = readerItems(section);
  checkTargets(items);
  assert.equal(items.filter(item => item.id.startsWith("section-")).length, DETAILS_SECTION_KEYS.length);
  assert.ok(readerText(section).every(line => line && !line.includes("undefined")));
}
assert.equal(session.mail.body, "A + B\n\nCzy możemy?");
assert.equal(musicPicks.artists.length, 5);
assert.equal(musicPicks.songs.length, 5);
for (const item of [...musicPicks.artists, ...musicPicks.songs, musicPicks.month]) {
  assert.ok(existsSync("public" + item.cover), item.cover);
}
console.log("PASS: CRT windows fit above the Dock, Finder and Safari open portfolio content, Mail preserves drafts and Music has artwork.");
