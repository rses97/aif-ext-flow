# Data Structures — Map, Set, WeakMap, WeakSet

Full guide for choosing between `Object`, `Map`, `Array`, `Set`, `WeakMap`,
and `WeakSet`. The quick decision table lives in SKILL.md; this file covers
the reasoning, examples, and pitfalls.

---

## Map vs Object

Use a plain **Object** when the keys are fixed and known at write time (config, DTOs, JSON payloads).

Use a **Map** when:

- Keys are dynamic, computed at runtime, or not strings
- You need the insertion order to be reliable
- You need `.size` without counting manually
- You add and delete entries frequently (avoids object shape deoptimization)
- You want to avoid prototype pollution risk (`__proto__`, `constructor` as keys)

```js
// ✅ Use Map — dynamic keys, non-string keys, frequent mutation
const requestCache = new Map()

requestCache.set(requestObject, responseData)
requestCache.set('/api/users', usersData)

console.log(requestCache.size) // reliable count
console.log(requestCache.has('/api/users')) // true

// ✅ Use Object — static, known shape, JSON-serializable
const config = {
  apiUrl: 'https://api.example.com',
  timeout: 5000,
  retries: 3,
}

// ❌ Avoid — Object used as a dynamic key-value store
const visitCount = {}
visitCount[userId] = (visitCount[userId] || 0) + 1 // fragile, no .size, prototype risk
```

The same rule from the TypeScript angle: a **static lookup table as a `Map` throws away
compile-time guarantees**. `map.get(key)` is always `V | undefined` even when the table is
complete, key typos surface as runtime `undefined` instead of compile errors, and nothing
enforces completeness. An object with `satisfies Record<KeyUnion, V>` gives exact keys,
non-optional access, and breaks compilation when the union gains a member. Reach for `Map`
only when keys are genuinely dynamic — not for hardcoded config.

Iterating a Map is consistent and clean:

```js
for (const [userId, sessionData] of activeSessions) {
  expireIfStale(userId, sessionData)
}
```

---

## Set vs Array

Use an **Array** when order matters, duplicates are meaningful, or you need index access.

Use a **Set** when:

- You need unique values only
- You need fast membership checks (`.has()` is O(1) vs array `.includes()` O(n))
- You want to deduplicate an existing array
- You need set algebra between collections

```js
// ✅ Use Set — unique values, fast lookup
const processedIds = new Set()

function processOrder(orderId) {
  if (processedIds.has(orderId)) {
    return
  }

  processedIds.add(orderId)
  handleOrder(orderId)
}

// ✅ Deduplicate an array with Set
const uniqueTags = [...new Set(rawTags)]

// ❌ Avoid — Array used just for uniqueness checks
const seen = []
if (!seen.includes(orderId)) {
  seen.push(orderId) // O(n) on every check
}
```

### Set operations (ES2025)

Set algebra is built into the language — don't hand-roll it with `filter` + `includes`:

```js
const assignedDrivers = new Set(assignments.map((assignment) => assignment.driverId))
const availableDrivers = new Set(roster.map((driver) => driver.id))

const unassigned = availableDrivers.difference(assignedDrivers)
const doubleBooked = assignedDrivers.intersection(onLeaveDrivers)
const everyone = assignedDrivers.union(availableDrivers)

assignedDrivers.isSubsetOf(availableDrivers) // sanity check: true
```

Also available: `symmetricDifference()`, `isSupersetOf()`, `isDisjointFrom()`.

---

## WeakMap — attach data to objects you don't own

`WeakMap` keys must be objects. When the key object is garbage-collected, the entry disappears automatically. No iteration, no `.size`.

For private state in **your own classes**, use native `#private` fields — they are simpler, faster, and visible to tooling:

```js
// ✅ Your own class — #private fields, not a WeakMap
class FormValidator {
  #rules
  #errors = []

  constructor(rules) {
    this.#rules = rules
  }

  validate(formData) {
    this.#errors = this.#rules.filter((rule) => !rule.check(formData)).map((rule) => rule.message)

    return this.#errors.length === 0
  }
}
```

Reserve `WeakMap` for associating data with objects you **don't control** — DOM nodes, third-party class instances, framework internals — where adding a property would pollute the object and a regular `Map` would leak memory by keeping the object alive:

```js
// ✅ Caching computed data per DOM node — no memory leak risk
const measureCache = new WeakMap()

function getElementHeight(domElement) {
  if (measureCache.has(domElement)) {
    return measureCache.get(domElement)
  }

  const height = domElement.getBoundingClientRect().height
  measureCache.set(domElement, height)

  return height
}
// When domElement is removed from the DOM and dereferenced,
// the cache entry is garbage-collected automatically.
```

---

## WeakSet — track membership of objects you don't own

`WeakSet` stores unique objects weakly. No iteration, no `.size`. Same ownership rule as `WeakMap`: for marking objects that outlive your code's control, typically DOM nodes or third-party instances.

```js
// ✅ Track which DOM nodes have already been initialized
const initializedComponents = new WeakSet()

function initializeTooltip(element) {
  if (initializedComponents.has(element)) {
    return
  }

  initializedComponents.add(element)
  attachTooltipBehavior(element)
}
```

### Cycle detection — track the current path, not all visited objects

A common WeakSet use is detecting circular references during a traversal.
Pitfall: a **module-level** set breaks on the second call (objects from the
first call are still marked) and falsely flags shared-but-not-circular
references (the same object reachable via two paths). Track the _current
recursion path_ per call instead:

```js
// ✅ Per-call path tracking — shared references are fine, cycles throw
function serializeTree(node, currentPath = new WeakSet()) {
  if (typeof node !== 'object' || node === null) {
    return node
  }

  if (currentPath.has(node)) {
    throw new Error('Circular reference detected')
  }

  currentPath.add(node)

  const serialized = Array.isArray(node) ? [] : {}

  for (const [key, childValue] of Object.entries(node)) {
    serialized[key] = serializeTree(childValue, currentPath)
  }

  currentPath.delete(node) // leaving this branch — siblings may share it

  return serialized
}
```

For plain deep copying, don't write this at all — `structuredClone()` is
native, handles cycles correctly, and copies Maps, Sets, Dates, and typed
arrays.

---

## Quick decision guide

| Need                                                        | Use                 |
| ----------------------------------------------------------- | ------------------- |
| Static known-shape data / JSON                              | `Object`            |
| Dynamic keys, non-string keys, `.size`, frequent add/delete | `Map`               |
| Ordered list, index access, duplicates OK                   | `Array`             |
| Unique values, fast membership check, set algebra           | `Set`               |
| Attach data to objects you don't own, memory-safe           | `WeakMap`           |
| Track membership of objects you don't own, memory-safe      | `WeakSet`           |
| Private state in your own class                             | `#private` fields   |
| Deep copy                                                   | `structuredClone()` |
