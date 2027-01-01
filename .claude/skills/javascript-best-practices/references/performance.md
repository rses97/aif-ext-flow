# Engine-Aware Performance

Rules for code on a **measured hot path** — tight loops, per-frame work,
high-throughput servers, large data transforms. Everywhere else, readable
declarative code wins; do not apply these preemptively.

Modern engines (V8, JavaScriptCore, SpiderMonkey) optimize code that is
_predictable_: stable object shapes, consistent types, dense arrays. Most
rules below follow from that one idea.

---

## Stable object shapes

Engines compile fast property access for objects that share a hidden
class ("shape"). Changing an object's shape after creation — adding,
deleting, or reordering keys — forces deoptimization.

- Initialize **all** fields in the constructor/factory, once, in one fixed order.
- Don't add properties later; set unused fields to `null` upfront.
- Use `null` (not `delete`) to clear a field — `delete` changes the shape.
- Keep objects that flow through the same function identical in shape.
- Change shapes only in constructors and creational patterns; avoid mix-ins on hot objects.

```js
// ✅ Stable shape — every Task looks the same to the engine
function createTask(title) {
  return { title, assignee: null, completedAt: null }
}

// ❌ Shape changes at runtime
const task = { title }
if (assignee) {
  task.assignee = assignee // second shape
}
delete task.completedAt // third shape
```

---

## Monomorphic functions

A function that always sees the same argument types/shapes gets compiled
to fast machine code; one that sees many ("polymorphic") falls back to
slow generic paths.

- Keep hot functions' argument count, types, and return type consistent.
- Don't mix primitives and objects in one variable (`let result = 0` then `result = { total }`).
- Prefer string or number literals for statuses/codes — not sometimes-string-sometimes-object.
- Prefer fixed property access (`obj.x`) over dynamic keys (`obj[key]`) in loops.
- Avoid reading the same property name from many unrelated object shapes in one call site.

---

## Arrays

- Keep arrays **dense** — no holes (`arr[100] = x` on a short array, `delete arr[i]`).
- Keep element kinds uniform — an array of all numbers is faster than mixed types.
- Use `TypedArray` (`Float64Array`, `Uint8Array`, …) for numeric and binary workloads.
- Avoid array destructuring in hot loops (it goes through the iterator protocol); plain index access is cheaper. Object destructuring is fine.
- Prefer explicit `for` / `for..of` loops in hot paths; method chains allocate an intermediate array per step.

```js
// ✅ Hot path — one pass, no intermediate allocations
let total = 0

for (const order of orders) {
  if (order.status === 'completed') {
    total += order.amount
  }
}

// ❌ Same logic, two intermediate arrays — fine normally, wasteful per-frame
const total = orders
  .filter((order) => order.status === 'completed')
  .map((order) => order.amount)
  .reduce((sum, amount) => sum + amount, 0)
```

---

## Allocation & GC pressure

Garbage collection pauses are proportional to how much you allocate.

- Move closures and reusable callbacks outside loops — a closure created per iteration is an allocation per iteration.
- Reuse arrays, objects, and buffers across iterations when safe (object pools, preallocated buffers).
- Keep `try/catch` and spread/rest out of the innermost hot loop; wrap the loop, not the body.
- Batch string building with an array + `join('')` or stream it, rather than `+=` in a long loop.

---

## Dictionaries & collections on hot paths

- Use `Map` for dynamic-key dictionaries; plain objects for fixed schemas (see `data-structures.md`).
- Use `Set` for large/dynamic membership checks; a small fixed array (≤ ~10 items) with `includes()` is often faster in practice.
- Use `Object.create(null)` for pure string-keyed dictionaries when a `Map` doesn't fit — no prototype chain to walk or pollute.

---

## The golden rule

**Measure first.** Profile (`node --prof`, browser DevTools Performance
tab, `performance.now()` benchmarks) before and after. An "optimization"
that isn't measured is just a readability regression.
