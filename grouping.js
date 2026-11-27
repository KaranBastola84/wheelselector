(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WheelGrouping = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Parse multiline student names, ignoring empty lines and trimming whitespace.
   * @param {string} rawText
   * @returns {string[]}
   */
  function parseStudentNames(rawText) {
    if (typeof rawText !== 'string') return [];
    return rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  /**
   * Generate numbered student labels from 1..count, excluding absent numbers.
   * @param {number} count
   * @param {Set<number>|number[]} [excludedNumbers]
   * @returns {string[]}
   */
  function generateNumberedStudents(count, excludedNumbers) {
    if (!Number.isInteger(count) || count < 1) return [];
    const excluded =
      excludedNumbers instanceof Set
        ? excludedNumbers
        : new Set(Array.isArray(excludedNumbers) ? excludedNumbers : []);
    const list = [];
    for (let i = 1; i <= count; i++) {
      if (!excluded.has(i)) {
        list.push(String(i));
      }
    }
    return list;
  }

  /**
   * Cryptographically unbiased random integer in [0, maxExclusive).
   * Uses rejection sampling to avoid modulo bias.
   * @param {number} maxExclusive
   * @returns {number}
   */
  function cryptoRandomInt(maxExclusive) {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new RangeError('maxExclusive must be a positive integer');
    }
    if (maxExclusive === 1) return 0;

    const cryptoObj =
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues === 'function'
        ? globalThis.crypto
        : require('crypto').webcrypto;

    const maxUint32 = 0x100000000;
    const limit = maxUint32 - (maxUint32 % maxExclusive);
    const buf = new Uint32Array(1);

    while (true) {
      cryptoObj.getRandomValues(buf);
      if (buf[0] < limit) {
        return buf[0] % maxExclusive;
      }
    }
  }

  /**
   * Return a new array shuffled using Fisher-Yates with crypto randomness.
   * @template T
   * @param {T[]} items
   * @returns {T[]}
   */
  function shuffleCrypto(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * Summarize group sizes like [5, 5, 4, 4] into human-readable text.
   * @param {number[]} sizes
   * @returns {string}
   */
  function formatSizesSummary(sizes) {
    const counts = new Map();
    for (const s of sizes) {
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    const entries = Array.from(counts.entries()).sort((a, b) => b[0] - a[0]);
    if (entries.length === 1) {
      const [size, groupCount] = entries[0];
      return `${groupCount} ${groupCount === 1 ? 'group' : 'groups'} of ${size}`;
    }
    return entries
      .map(([size, groupCount]) => `${groupCount} × ${size}`)
      .join(', ');
  }

  /**
   * Compute a valid, balanced group plan given student count and constraints.
   *
   * @param {object} options
   * @param {number} options.totalStudents
   * @param {number} options.minSize
   * @param {number} options.maxSize
   * @param {number|null} [options.minGroups]
   * @param {number|null} [options.maxGroups]
   * @param {'larger'|'smaller'} [options.preference='larger']
   */
  function computeGroupPlan(options) {
    const {
      totalStudents,
      minSize,
      maxSize,
      minGroups = null,
      maxGroups = null,
      preference = 'larger',
    } = options;

    if (!Number.isInteger(totalStudents) || totalStudents < 1) {
      return {
        valid: false,
        reason: 'Add at least 1 student to form groups.',
      };
    }

    if (!Number.isInteger(minSize) || minSize < 1) {
      return {
        valid: false,
        reason: 'Minimum students per group must be at least 1.',
      };
    }

    if (!Number.isInteger(maxSize) || maxSize < minSize) {
      return {
        valid: false,
        reason: 'Maximum students per group must be ≥ minimum.',
      };
    }

    if (minGroups !== null && (!Number.isInteger(minGroups) || minGroups < 1)) {
      return {
        valid: false,
        reason: 'Minimum number of groups must be at least 1.',
      };
    }

    if (maxGroups !== null && (!Number.isInteger(maxGroups) || maxGroups < 1)) {
      return {
        valid: false,
        reason: 'Maximum number of groups must be at least 1.',
      };
    }

    if (minGroups !== null && maxGroups !== null && minGroups > maxGroups) {
      return {
        valid: false,
        reason: 'Minimum groups cannot exceed maximum groups.',
      };
    }

    if (totalStudents < minSize) {
      return {
        valid: false,
        reason: `Need at least ${minSize} students to form a group of ${minSize}–${maxSize} (currently ${totalStudents}).`,
      };
    }

    const mathMinK = Math.ceil(totalStudents / maxSize);
    const mathMaxK = Math.floor(totalStudents / minSize);

    if (mathMinK > mathMaxK) {
      const tooFew = mathMaxK * maxSize;
      const tooMany = mathMinK * minSize;
      return {
        valid: false,
        reason: `${totalStudents} students cannot be split into groups of ${minSize}–${maxSize} (${mathMaxK} groups hold at most ${tooFew}; ${mathMinK} groups need at least ${tooMany}).`,
      };
    }

    const effMinK = minGroups !== null ? Math.max(mathMinK, minGroups) : mathMinK;
    const effMaxK = maxGroups !== null ? Math.min(mathMaxK, maxGroups) : mathMaxK;

    if (effMinK > effMaxK) {
      if (maxGroups !== null && mathMinK > maxGroups) {
        const maxCapacity = maxGroups * maxSize;
        return {
          valid: false,
          reason: `${totalStudents} students with max ${maxSize} per group require at least ${mathMinK} groups (${maxGroups} ${maxGroups === 1 ? 'group holds' : 'groups hold'} at most ${maxCapacity}).`,
        };
      }
      if (minGroups !== null && mathMaxK < minGroups) {
        const minNeeded = minGroups * minSize;
        return {
          valid: false,
          reason: `${totalStudents} students with min ${minSize} per group can form at most ${mathMaxK} groups (${minGroups} groups need at least ${minNeeded} students).`,
        };
      }
      return {
        valid: false,
        reason: 'No valid grouping satisfies both the student size and group count limits.',
      };
    }

    const groupCount = preference === 'smaller' ? effMaxK : effMinK;
    const base = Math.floor(totalStudents / groupCount);
    const remainder = totalStudents % groupCount;

    const sizes = [];
    for (let i = 0; i < groupCount; i++) {
      sizes.push(i < remainder ? base + 1 : base);
    }

    return {
      valid: true,
      groupCount,
      sizes,
      minPossibleGroups: effMinK,
      maxPossibleGroups: effMaxK,
      hasChoice: effMinK < effMaxK,
      summary: `${totalStudents} students → ${groupCount} ${groupCount === 1 ? 'group' : 'groups'} (${formatSizesSummary(sizes)})`,
    };
  }

  /**
   * Shuffle students fairly and partition them according to a valid plan.
   * @param {string[]} students
   * @param {ReturnType<typeof computeGroupPlan>} plan
   */
  function buildGroups(students, plan) {
    if (!plan || !plan.valid) {
      throw new Error((plan && plan.reason) || 'Invalid group plan');
    }
    if (students.length !== plan.sizes.reduce((a, b) => a + b, 0)) {
      throw new Error('Student count does not match group plan total');
    }

    const shuffled = shuffleCrypto(students);
    const groups = [];
    let cursor = 0;

    for (let i = 0; i < plan.sizes.length; i++) {
      const size = plan.sizes[i];
      const members = shuffled.slice(cursor, cursor + size);
      cursor += size;
      groups.push({
        number: i + 1,
        name: `Group ${i + 1}`,
        members,
      });
    }

    return groups;
  }

  return {
    parseStudentNames,
    generateNumberedStudents,
    cryptoRandomInt,
    shuffleCrypto,
    formatSizesSummary,
    computeGroupPlan,
    buildGroups,
  };
});
