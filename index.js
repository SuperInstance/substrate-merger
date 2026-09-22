// substrate-merger: MERGER opcode
// Merges N observations into one by consensus. Returns the merged observation
// and the witness trail of dissent. Holds contradictions; doesn't erase them.

const { fnv1a64Hex } = require('@superinstance/observation-primitive');

function merge(observations, merger, strategy = 'mean') {
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new Error('merge requires non-empty observations array');
  }
  if (!merger?.id && typeof merger !== 'string') {
    throw new Error('merge requires merger with id');
  }
  const mergerId = typeof merger === 'string' ? merger : merger.id;
  const time = Date.now();

  // Find common subject + predicate
  const subject = observations[0].subject;
  const predicate = observations[0].predicate;
  
  // Check all observations share subject + predicate (same canonical shape)
  for (const o of observations.slice(1)) {
    if (o.subject !== subject || o.predicate !== predicate) {
      throw new Error(`merge requires shared (subject, predicate); got '${subject}.${predicate}' vs '${o.subject}.${o.predicate}'`);
    }
  }

  // Merge objects based on strategy
  let mergedObject;
  if (strategy === 'mean' || strategy === 'consensus') {
    // Majority vote for categorical, mean for numeric, latest for free-form
    const values = observations.map(o => o.object);
    if (values.every(v => typeof v === 'number')) {
      mergedObject = values.reduce((a, b) => a + b, 0) / values.length;
    } else if (values.every(v => typeof v === 'string')) {
      // Most common
      const counts = {};
      for (const v of values) counts[v] = (counts[v] || 0) + 1;
      mergedObject = Object.entries(counts).sort((a,b) => b[1] - a[1])[0][0];
    } else {
      mergedObject = values[values.length - 1]; // latest
    }
  } else if (strategy === 'any') {
    // First non-null wins
    mergedObject = observations.map(o => o.object).find(v => v != null);
  }

  const mergedObs = {
    type: 'merged_observation',
    id: fnv1a64Hex(JSON.stringify({
      s: subject,
      p: predicate,
      o: mergedObject,
      i: observations.map(x => x.id).sort(),
      m: mergerId,
      t: time,
    })),
    subject,
    predicate,
    object: mergedObject,
    issuer: mergerId,
    time,
    constituent_ids: observations.map(o => o.id),
    strategy,
    dissent_trail: observations.length > 1 ? observations.slice(1).map((o, i) => ({
      dissented: o.id,
      in_favor_of: observations[0].id,
      reason: 'alternative value recorded',
    })) : [],
    is_consensus: true,
  };

  return mergedObs;
}

module.exports = { merge };
