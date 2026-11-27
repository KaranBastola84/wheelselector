'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Grouping = require('../grouping.js');

test('parseStudentNames trims lines and ignores blanks', () => {
  const input = '\n  Aarav \n\n  Bikash\r\nCharu  \n  \n';
  assert.deepEqual(Grouping.parseStudentNames(input), ['Aarav', 'Bikash', 'Charu']);
  assert.deepEqual(Grouping.parseStudentNames(''), []);
});

test('generateNumberedStudents builds 1..N excluding absent numbers', () => {
  const list = Grouping.generateNumberedStudents(6, new Set([2, 5]));
  assert.deepEqual(list, ['1', '3', '4', '6']);
});

test('computeGroupPlan handles 30-32 students with strict 4-5 rule', () => {
  const plan30Large = Grouping.computeGroupPlan({
    totalStudents: 30,
    minSize: 4,
    maxSize: 5,
    preference: 'larger',
  });
  assert.equal(plan30Large.valid, true);
  assert.equal(plan30Large.groupCount, 6);
  assert.deepEqual(plan30Large.sizes, [5, 5, 5, 5, 5, 5]);
  assert.equal(plan30Large.hasChoice, true);

  const plan30Small = Grouping.computeGroupPlan({
    totalStudents: 30,
    minSize: 4,
    maxSize: 5,
    preference: 'smaller',
  });
  assert.equal(plan30Small.valid, true);
  assert.equal(plan30Small.groupCount, 7);
  assert.deepEqual(plan30Small.sizes, [5, 5, 4, 4, 4, 4, 4]);

  const plan31 = Grouping.computeGroupPlan({
    totalStudents: 31,
    minSize: 4,
    maxSize: 5,
  });
  assert.equal(plan31.valid, true);
  assert.equal(plan31.groupCount, 7);
  assert.deepEqual(plan31.sizes, [5, 5, 5, 4, 4, 4, 4]);
  assert.equal(plan31.hasChoice, false);

  const plan32Large = Grouping.computeGroupPlan({
    totalStudents: 32,
    minSize: 4,
    maxSize: 5,
    preference: 'larger',
  });
  assert.equal(plan32Large.valid, true);
  assert.equal(plan32Large.groupCount, 7);
  assert.deepEqual(plan32Large.sizes, [5, 5, 5, 5, 4, 4, 4]);

  const plan32Small = Grouping.computeGroupPlan({
    totalStudents: 32,
    minSize: 4,
    maxSize: 5,
    preference: 'smaller',
  });
  assert.equal(plan32Small.valid, true);
  assert.equal(plan32Small.groupCount, 8);
  assert.deepEqual(plan32Small.sizes, [4, 4, 4, 4, 4, 4, 4, 4]);
});

test('computeGroupPlan guarantees every 12..100 student count splits into 4-5', () => {
  for (let n = 12; n <= 100; n++) {
    for (const pref of ['larger', 'smaller']) {
      const plan = Grouping.computeGroupPlan({
        totalStudents: n,
        minSize: 4,
        maxSize: 5,
        preference: pref,
      });
      assert.equal(plan.valid, true, `Expected n=${n} (${pref}) to be valid`);
      assert.equal(
        plan.sizes.reduce((a, b) => a + b, 0),
        n
      );
      for (const size of plan.sizes) {
        assert.ok(size >= 4 && size <= 5, `Invalid size ${size} for n=${n}`);
      }
    }
  }
});

test('computeGroupPlan rejects impossible counts for strict 4-5 rule', () => {
  for (const n of [1, 2, 3, 6, 7, 11]) {
    const plan = Grouping.computeGroupPlan({
      totalStudents: n,
      minSize: 4,
      maxSize: 5,
    });
    assert.equal(plan.valid, false, `Expected n=${n} to be invalid for 4-5`);
    assert.ok(plan.reason.length > 0);
  }
});

test('computeGroupPlan respects optional minGroups and maxGroups', () => {
  const forced8 = Grouping.computeGroupPlan({
    totalStudents: 32,
    minSize: 4,
    maxSize: 5,
    minGroups: 8,
    maxGroups: 8,
    preference: 'larger',
  });
  assert.equal(forced8.valid, true);
  assert.equal(forced8.groupCount, 8);
  assert.deepEqual(forced8.sizes, [4, 4, 4, 4, 4, 4, 4, 4]);

  const impossible6 = Grouping.computeGroupPlan({
    totalStudents: 32,
    minSize: 4,
    maxSize: 5,
    minGroups: 6,
    maxGroups: 6,
  });
  assert.equal(impossible6.valid, false);
  assert.match(impossible6.reason, /at least 7 groups/i);

  const impossibleMinGroups = Grouping.computeGroupPlan({
    totalStudents: 20,
    minSize: 4,
    maxSize: 5,
    minGroups: 6,
    maxGroups: null,
  });
  assert.equal(impossibleMinGroups.valid, false);
  assert.match(impossibleMinGroups.reason, /at most 5 groups/i);
});

test('buildGroups preserves every student exactly once within size bounds', () => {
  const students = Grouping.generateNumberedStudents(31);
  const plan = Grouping.computeGroupPlan({
    totalStudents: students.length,
    minSize: 4,
    maxSize: 5,
  });

  const groups = Grouping.buildGroups(students, plan);
  assert.equal(groups.length, 7);

  const seen = [];
  groups.forEach((g, idx) => {
    assert.equal(g.number, idx + 1);
    assert.equal(g.name, `Group ${idx + 1}`);
    assert.ok(g.members.length >= 4 && g.members.length <= 5);
    seen.push(...g.members);
  });

  assert.equal(seen.length, 31);
  assert.deepEqual(seen.slice().sort((a, b) => Number(a) - Number(b)), students);
});

test('cryptoRandomInt stays within bounds [0, maxExclusive)', () => {
  for (let i = 0; i < 500; i++) {
    const val = Grouping.cryptoRandomInt(7);
    assert.ok(Number.isInteger(val) && val >= 0 && val < 7);
  }
  assert.equal(Grouping.cryptoRandomInt(1), 0);
});
