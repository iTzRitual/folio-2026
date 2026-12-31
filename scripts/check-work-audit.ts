import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { projectsData } from "@/data/content";
import { getProjectAudit } from "@/data/projectAudit";

const questions = new Set<string>();
let current: (typeof projectsData)[number] = projectsData[0];
for (const [index, project] of projectsData.entries()) {
    assert.equal(current.slug, project.slug);
    const study = getProjectAudit(project);
    assert.equal(study.position, index + 1);
    assert.ok(study.leftTitle.trim() && study.rightTitle.trim());
    assert.equal(study.leftTitle + study.rightTitle, project.title);
    assert.ok(statSync(`public${study.cover}`).size);
    assert.ok(project.caption.length > 0);
    assert.ok(study.coverAlt && study.intro && study.challenge && study.decision && study.test);
    assert.match(study.question, /\?$/);
    questions.add(study.question);
    assert.doesNotMatch([study.intro, study.year, study.challenge, study.decision, study.test].join(" "), /[;\u2014]/);

    const [start, end] = study.frames;
    assert.notEqual(start.still, end.still);
    assert.notEqual(start.alt, end.alt);
    assert.ok(!readFileSync(`public${start.still}`).equals(readFileSync(`public${end.still}`)), project.slug);
    for (const frame of study.frames) {
        assert.ok(frame.alt && frame.title && frame.caption);
        assert.match(frame.still, /^\/media\/projects\/[\w-]+\/[\w-]+\.webp$/);
        assert.equal(readFileSync(`public${frame.still}`).toString("ascii", 8, 12), "WEBP");
    }
    current = study.next;
}

assert.equal(current.slug, projectsData[0].slug);
assert.equal(questions.size, projectsData.length);
console.log(`PASS: ${questions.size} audits with complete titles, distinct local stills and circular navigation.`);
