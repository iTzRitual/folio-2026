import { desktopGameAt, shortcutLayout } from "@/lib/desktopGames";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CRT_APPS } from "@/config/crtApps";
import { contactSheet, educationData, hasProjectStory, projectsData, skillsData, thesisAppendix } from "@/data/content";
import { DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { musicItems, musicPicks } from "@/lib/crtApps/music/index";
import { readerText } from "@/lib/crtApps/safari";
import { previewFrame, sectionButton } from "@/lib/crtApps/safariPreview";
import { pageId, pagerSize, projectPages } from "@/lib/crtApps/projectPager";
import { galleryArea, galleryGrid, projectCover } from "@/lib/crtApps/editionRail";
import { createSpine } from "@/lib/rail/spine";
import { createCoast } from "@/lib/rail/coast";
import { railModes } from "@/config/studyRail";
import { projectProjection } from "@/lib/projectGallery";
import { article } from "@/lib/crtApps/editionLayout";
import { AppendixMotion } from "@/lib/appendixMotion";
import { appControlHit, appLayout, AppSession, draftUrl, mailItems, type AppItem } from "@/lib/crtApps/state";

function checkTargets(items: readonly AppItem[], heightLimit: number = CRT_APPS.height) {
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  for (const { id, x, y, width, height, href } of items) {
    assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0, id);
    assert.ok(x + width <= CRT_APPS.width && y + height <= heightLimit, id);
    if (href?.startsWith("/") && !projectsData.some(project => href === "/projects/" + project.slug)) assert.ok(existsSync("public" + href.split("#")[0]), href);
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

for (const phone of [true, false]) {
  const layout = shortcutLayout(phone);
  const x = layout.left + layout.width / 2;
  assert.equal(desktopGameAt(x, layout.top + layout.height * .2, layout)?.id, "gaming");
  assert.equal(desktopGameAt(x, layout.top + layout.height * .7, layout)?.id, "skate");
  assert.equal(desktopGameAt(x, layout.top + layout.height * 1.1, layout), undefined);
  assert.equal(desktopGameAt(.5, layout.top + layout.height * .2, layout), undefined);
}

const session = new AppSession();
const { gallery } = session.edition;
for (const [phone, touch] of [[false, false], [false, true], [true, true]]) {
  const size = pagerSize(phone, touch);
  const pages = projectPages(2, size);
  assert.equal(pages.length, projectsData.length + 2);
  const middle = pages[Math.floor(pages.length / 2)];
  assert.equal(middle.x + middle.width / 2, galleryArea.width / 2);
  for (const [i, page] of pages.entries()) {
    assert.ok(page.width >= 44 && page.width > size.width && page.height > size.height);
    if (i) assert.ok(pages[i - 1].x + pages[i - 1].width <= page.x);
    assert.equal(projectPages(0, size).find(p => p.id === page.id)?.x, i ? page.x : undefined);
  }
}
assert.ok(session.items("reader").some(item => item.id === pageId(0)));
assert.ok(session.items("reader", true).some(item => item.id === "index"));
const preload: string[] = [];
gallery.preload(src => { preload.push(src); return null; });
assert.deepEqual(preload, projectsData.slice(0, 2).map(projectCover));
const path = createSpine();
const transport = createCoast(projectsData.length, true).transport;
const { aspect, gap } = railModes.finite;
const halfPlate = .5 * aspect / (aspect + gap);
for (let i = 0; i < projectsData.length; i++) {
  transport.align(i, i);
  path.refresh(galleryGrid, galleryArea.width, transport, 1);
  const left = path.x(-halfPlate, 0), right = path.x(halfPlate, 0);
  const ratio = (right - left) / path.x(0, 2);
  assert.ok(Math.max(-left, right) * galleryGrid.height * projectProjection < galleryArea.width / 2);
  assert.ok(path.pick(path.x(0, 0), 0, i) === 0);
  path.refresh({ ...galleryGrid, fitActive: false }, 4.4 * galleryGrid.height * projectProjection, transport, 1);
  const desktop = (path.x(halfPlate, 0) - path.x(-halfPlate, 0)) / path.x(0, 2);
  assert.ok(Math.abs(ratio - desktop) < .001, `Compressed project ${i} in Safari`);
}
const education = article("education");
assert.ok("links" in education.body);
const insert = education.body.links[0].appendix;
assert.ok(insert && education.expanded);
const appendix = new AppendixMotion();
const closed = appendix.frame(insert);
assert.equal(closed.width, insert.width);
assert.equal(closed.caption, 1);
appendix.update(true, .05, false);
const opening = appendix.frame(insert);
assert.ok(opening.width > closed.width && opening.width < insert.expanded);
assert.equal(opening.noteFade, 0);
appendix.update(false, .02, false);
assert.ok(appendix.frame(insert).width < opening.width);
for (let i = 0; i < 32; i++) appendix.update(true, 1 / 60, false);
const opened = appendix.frame(insert);
assert.equal(opened.width, education.expanded.width);
assert.equal(opened.noteFade, 1);
assert.equal(opened.caption, 0);
assert.ok(education.expanded.y + education.expanded.height <= education.top + education.body.links[1].heading.y);
appendix.update(false, 0, true);
assert.deepEqual(appendix.frame(insert), closed);
gallery.motion.begin(0, 0);
gallery.motion.pull(-.6 * gallery.bounds(0).width, 800, gallery.stride);
gallery.motion.end(1600);
assert.equal(gallery.target, 1);
for (let frame = 0; frame < 90; frame++) gallery.update(1000 / 60, false);
assert.equal(gallery.motion.active, 1);
gallery.step(-1);
gallery.update(16, true);
assert.equal(gallery.motion.position, 0);

{
  const { passage } = session.edition;

  passage.update("projects", 0, false);
  passage.update("experience", 1, false);
  passage.update("experience", 87, false);
  assert.ok(passage.phase(-1) > passage.phase(4));
  assert.ok(passage.phase(4) < 2);
  assert.equal(passage.interactive, false);
  assert.equal(passage.page, "projects");
  passage.update("education", 102, false);
  passage.update("education", 294, false);
  assert.equal(passage.page, "education");
  assert.ok(passage.phase(-1) > 0 && passage.phase(-1) < 1);
  assert.equal(passage.phase(4), 0);
  passage.update("education", 1200, false);
  assert.equal(passage.page, "education");
  assert.equal(passage.reveal(240), 1);
  passage.update("tools", 1210, true);
  assert.equal(passage.page, "tools");
  assert.equal(passage.interactive, true);
  passage.update("index", 1300, false);
  passage.update("tools", 1350, false);
  passage.update("tools", 1450, false);
  assert.equal(passage.page, "tools");
  assert.ok(passage.phase(-1) > passage.phase(0));
  assert.equal(passage.interactive, false);
  passage.update("tools", 2200, false);
  assert.equal(passage.phase(0), 2);
  passage.update("skills", 2210, false);
  passage.update("skills", 2300, false);
  assert.equal(passage.page, "tools");
  assert.ok(passage.phase(-1) > passage.phase(0));
  passage.update("skills", 2600, false);
  assert.equal(passage.page, "skills");
}

for (const phone of [false, true]) {
  const studio = new AppSession();
  const targets = () => studio.items("reader", phone);
  for (const section of DETAILS_SECTION_KEYS) {
    if (phone) {
      studio.readerAction("index");
      checkTargets(targets(), 780);
      assert.ok(targets().some(item => item.section === section));
    }
    studio.read(section);
    assert.equal(studio.edition.menu, false);
    checkTargets(targets(), phone ? 780 : CRT_APPS.height);
    if (section === "projects") {
      for (const [i, project] of projectsData.entries()) {
        assert.ok(existsSync("public" + projectCover(project)));
        assert.ok(readerText(section, studio.edition).join(" ").includes(project.contribution));
        assert.equal(targets().some(item => item.id === "project-prev"), i > 0);
        assert.equal(targets().some(item => item.id === "project-next"), i < projectsData.length - 1);
        assert.deepEqual(targets().filter(item => item.id.startsWith("project-page-")).map(item => item.id),
          projectsData.map((_, j) => pageId(j)));
        const card = targets().find(item => item.id === "row-" + i);
        assert.equal(card?.href, hasProjectStory(project.slug) ? "/projects/" + project.slug : project.link);
        studio.readerAction("project-next");
      }
      assert.ok(targets().some(item => item.id === "row-" + (projectsData.length - 1)));
      studio.readerAction("project-prev");
      assert.ok(targets().some(item => item.id === "row-" + (projectsData.length - 2)));
      for (const index of [0, projectsData.length - 1, 1, 0]) {
        studio.readerAction(pageId(index));
        assert.equal(studio.edition.project, index);
        checkTargets(targets(), phone ? 780 : CRT_APPS.height);
      }
    }
    if (section === "skills") {
      assert.deepEqual(targets().filter(item => item.id.startsWith("key-")).map(item => item.label), skillsData.map(skill => skill.focus));
      assert.equal(new Set(targets().filter(item => item.id.startsWith("key-")).map(item => item.y)).size, 1);
      studio.readerAction("key-3");
      assert.equal(studio.edition.skill, 3);
      for (let i = skillsData.length - 1; i >= 0; i--) {
        studio.inspectSkill("key-" + i);
        const version = studio.version;
        studio.inspectSkill("key-" + i);
        studio.inspectSkill(null);
        studio.inspectSkill("read");
        assert.equal(studio.version, version);
        assert.equal(studio.edition.skill, i);
        assert.deepEqual(readerText(section, studio.edition), [skillsData[i].line]);
      }
    }
    if (section === "education") {
      assert.equal(targets().filter(item => item.file?.kind === "PDF document").length, educationData.length);
      assert.equal(targets().find(item => item.id === "appendix")?.href, thesisAppendix.href);
    }
  }
}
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
  for (const folder of ["portfolio", "projects", "documents", "pictures", "applications"]) {
    session.openFolder(folder + mode);
    checkTargets(session.files);
    checkTargets(session.items("finder", true), 780);
    const files = session.files.filter(item => item.id.startsWith("file-"));
    if (folder === "portfolio") assert.ok(files.every(entry => entry.label !== "MagScan"));
    if (folder === "applications") assert.deepEqual(files.map(item => item.app), ["music", "finder", "skate", "mail", "gaming", "safari", "vscode"]);
    if (folder === "projects") assert.deepEqual(files.map(item => item.folder), projectsData.map(item => item.slug + mode));
    if (folder === "documents") assert.deepEqual(files.map(entry => entry.file?.kind === "PDF document" && entry.file.src),
      [contactSheet.pdf, ...educationData.map(item => "/theses/" + item.file + ".pdf")]);
    if (folder === "pictures") assert.ok(files.every(item => item.file?.kind === "Image"));
    if (folder !== "portfolio") assert.ok(session.files.some(item => item.id === "back" && item.folder === "portfolio" + mode));
  }
  for (const project of projectsData) {
    session.openFolder(project.slug + mode);
    checkTargets(session.files);
    checkTargets(session.items("finder", true), 780);
    assert.ok(session.files.some(item => item.id === "back" && item.folder === "projects" + mode));
    assert.ok(session.files.some(item => item.file?.kind === "Markdown" && item.file.project.slug === project.slug));
    assert.ok(session.files.some(item => item.file?.kind === "Image"));
    for (const { file, id } of session.files) {
      if (!file) continue;
      if (file.kind === "Image") assert.ok(existsSync("public" + file.src));
      session.view(file, id);
      assert.equal(session.items("finder")[0].id, "back");
      session.changePreview("back");
      assert.equal(session.folder, project.slug + mode);
    }
  }
}
session.openFolder("documents");
const pdf = session.files.find(item => item.file?.kind === "PDF document")!;
session.view(pdf.file!, pdf.id);
session.preview!.count = 3;
session.changePreview("prev-page");
assert.equal(session.preview!.page, 1);
session.changePreview("next-page");
checkTargets(session.items("finder", true), 780);
assert.equal(session.items("finder").find(item => item.id === "external")?.href, contactSheet.pdf + "#page=2");
session.changePreview("back");
assert.equal(session.preview, null);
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
  const items = session.items("reader");
  for (const phone of [false, true]) {
    const link = session.items("reader", phone).find(item => item.id === "read");
    assert.ok(link?.label.startsWith("Scroll to section"));
  }
  const frame = previewFrame(section, 1);
  assert.equal(frame.x + frame.width, sectionButton.x + sectionButton.width);
  assert.ok(frame.y > CRT_APPS.titleBar && frame.y + frame.height < CRT_APPS.height);
  checkTargets(items);
  checkTargets(session.items("reader", true), 780);
  if (section === "education") assert.equal(items.filter(item => item.file?.kind === "PDF document").length, educationData.length);
  assert.equal(items.filter(item => item.id.startsWith("section-")).length, DETAILS_SECTION_KEYS.length);
  assert.ok(readerText(section, session.edition).every(line => line && !line.includes("undefined")));
}
assert.equal(session.mail.body, "A + B\n\nCzy możemy?");
session.turn(1);
assert.ok(session.tools);
assert.deepEqual(readerText(session.section, session.edition, true), ["Tech stack", "But does it even matter anymore?"]);
for (const phone of [true, false]) {
  const items = session.items("reader", phone);
  checkTargets(items, phone ? 780 : CRT_APPS.height);
  assert.ok(!items.some(item => item.href || item.id === "archive" || item.id === "read"));
  if (phone) assert.equal(items.find(item => item.id === "tools-back")?.section, "bio");
  else assert.equal(items.filter(item => item.id.startsWith("section-")).length, DETAILS_SECTION_KEYS.length);
}
session.turn(-1);
assert.equal(session.section, "bio");
assert.equal(session.tools, null);
assert.equal(musicPicks.artists.length, 5);
assert.equal(musicPicks.songs.length, 5);
for (const item of [...musicPicks.artists, ...musicPicks.songs]) {
  assert.ok(existsSync("public" + item.cover), item.cover);
}
checkTargets(musicItems);
checkTargets(session.items("mail", true), 780);
const songs = session.items("music", true);
checkTargets(songs, 780);
assert.deepEqual(songs.slice(2).map(item => item.href), musicItems.map(item => item.href));
session.chart = "artists";
assert.deepEqual(session.items("music", true).map(item => item.id), ["songs", "artists"]);
session.chart = "songs";
assert.equal(session.items("music").length, 15);
for (const [index, song] of musicPicks.songs.entries()) {
  const links = musicItems.filter(item => item.id.startsWith("song-" + index + "-"));
  assert.deepEqual(links.map(item => item.href), [song.youtube, song.spotify, song.apple]);
  assert.deepEqual(links.map(item => new URL(item.href).host), ["www.youtube.com", "open.spotify.com", "music.apple.com"]);
  assert.ok(links.every(link => link.y === links[0].y && link.label.includes(song.title)));
}
console.log("PASS: CRT windows fit above the Dock, Finder and Safari open portfolio content, Mail preserves drafts and Music has artwork.");
