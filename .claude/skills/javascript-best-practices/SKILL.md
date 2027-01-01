---
name: javascript-best-practices
description: Apply JavaScript best practices when writing, reviewing, or refactoring JavaScript code. Use when the user asks to write a JS function, module, or script; review or audit existing JS code; refactor or clean up JavaScript; fix bugs in JS; or asks how to do something "the right way" in JavaScript. Also triggers on phrases like "write me a JS…", "is this good JS?", "improve my JavaScript", "best way to do X in JS", or any task producing .js files. Beyond syntax, it covers design-level guidance — SOLID, GRASP, GoF design patterns, data-structure choice (Object vs Map, Set, WeakMap), declarative refactoring, and engine-aware performance — so also use it for "which pattern/data structure should I use" and code architecture questions. These rules cover the runtime layer of all JavaScript-family code — including TypeScript (.ts, .vue), since TypeScript is JavaScript at runtime.
---

# JavaScript Best Practices

Apply these rules whenever writing or reviewing JavaScript code. They are
stack-agnostic — they hold in the browser, Node.js, and any framework.
When the project has a linter/formatter config, it wins on mechanical
formatting; these rules cover the judgment calls a linter can't make.

---

## Modern Syntax (ES2022+)

- Use `const` by default; `let` only when reassignment is needed. Never `var`.
- Use `===` and `!==` only. The loose forms hide coercion bugs.
- Prefer arrow functions for callbacks and short expressions; named `function` declarations for top-level functions (better stack traces).
- Use destructuring for objects and arrays.
- Use template literals instead of string concatenation.
- Use optional chaining (`?.`) and nullish coalescing (`??`) instead of manual null checks.
  Avoid the `??=` assignment operator — the write is hidden inside the operator and its
  skip-write semantics are non-obvious; prefer a declaration-time `?? fallback` default, or an
  explicit `x = x ?? fallback`, or a guard `if (!x) { ... }` when the write must be conditional.
- Use native `#private` class fields for internal state — not `_underscore` conventions, closures, or WeakMap tricks.
- Use `async/await` over raw `.then()` chains.

```js
// ✅ Good
const { name, age = 0 } = user
const displayName = user?.profile?.displayName ?? 'Anonymous'
const apiUrl = `https://api.example.com/users/${userId}`

class RateLimiter {
  #requestLog = new Map()

  isAllowed(clientId) {
    return (this.#requestLog.get(clientId) ?? 0) < MAX_REQUESTS
  }
}

// ❌ Avoid
var displayName = (user && user.profile && user.profile.displayName) || 'Anonymous'
this._requestLog = new Map() // "private by convention" is not private
```

---

## Functions

- Keep functions small and single-purpose (one reason to change).
- Prefer pure functions — same input, same output, no side effects.
- Name functions clearly with a verb: `getUser`, `formatDate`, `isValid`.
- Use default parameters instead of `|| fallback` guards inside the body.
- Limit parameters to 3; beyond that, accept an options object.
- Decompose long expressions into well-named intermediate variables.

```js
// ✅ Good
function createUser({ name, role = 'viewer', active = true } = {}) {
  return { name, role, active };
}

// ❌ Avoid
function createUser(name, role, active, createdAt, permissions) { ... }
```

---

## Error Handling

- **Classify before handling.** Programming errors (`TypeError`, broken invariants) are bugs — let them crash loudly and fix the code. Operational errors (network timeout, missing file, invalid user input) are expected — handle them with recovery, fallback, or a clear message.
- Throw `Error` objects, not strings.
- Preserve context when re-throwing with the `cause` option (ES2022) — don't mangle messages together or lose the original stack.
- Always handle promise rejections — either `try/catch` with `await` or `.catch()`.
- Never swallow errors silently (`catch (error) {}`).
- Catch where you can _act_. Don't catch-log-rethrow at every layer — that produces the same error logged three times. Either handle it, or wrap it with context and let one boundary layer log it.
- Name the binding `error` in catch blocks, not `err` or `e`.
- Retry transient operational failures (network, DB connections) with exponential backoff; never retry programming errors.

```js
// ✅ Good — wrap with context, original error preserved in the chain
async function fetchUser(userId) {
  const response = await fetch(`/api/users/${userId}`);

  if (!response.ok) {
    throw new Error(`Failed to fetch user ${userId}: ${response.status}`);
  }

  return response.json();
}

async function loadDashboard(userId) {
  try {
    return await fetchUser(userId);
  } catch (error) {
    throw new Error('Dashboard failed to load user data', { cause: error });
  }
}

// ❌ Avoid — log-and-rethrow at every layer means duplicate logs upstream
catch (error) {
  console.error('[fetchUser]', error);
  throw error;
}
```

---

## Modules

- One responsibility per file.
- Use named exports by default; use default export only for the primary export of a module.
- Group imports: external libraries → internal modules → relative imports.
- Avoid circular dependencies.

```js
// ✅ Good
export function formatDate(date) { ... }
export function parseDate(dateString) { ... }
```

---

## Naming Conventions

- **Always use meaningful, descriptive names** — a name should tell you what the value represents without needing to trace the code. Avoid single-letter names (`o`, `i`, `x`, `e`) except for universally understood loop indices (`i`, `j`) in classic `for` loops. No ambiguous abbreviations (`nErr`, `cstmrId`); don't encode in the name what the type already says (`strName`).

```js
// ✅ Good
orders.filter(order => order.status === 'completed');
items.reduce((totalPrice, item) => totalPrice + item.price, 0);

// ❌ Avoid
orders.filter(o => o.status === 'completed');
items.reduce((a, b) => a + b.price, 0);
```

| Thing | Convention | Example |
|---|---|---|
| Variables / functions | `camelCase` | `getUserById` |
| Classes | `PascalCase` | `UserService` |
| Constants (true constants) | `UPPER_SNAKE_CASE` | `MAX_RETRIES` |
| Boolean variables | `is/has/can/should` prefix | `isLoading`, `hasError` |

### Function verbs — the verb declares the category of effect

**Pattern (A/HC/LC):** `prefix? + action + highContext + lowContext?` → `getUserMessages`, `shouldDisplayMessage`. Functions are verb-first; a noun/adjective name (`undefinedIfEmpty`) reads like a variable — rename it. Each verb belongs to one layer; using it elsewhere is a naming bug:

| Verb | Contract | Layer |
|---|---|---|
| `get*` | reads a value, sync/async, value guaranteed | anywhere |
| `find*` | searches, MAY return `undefined` | anywhere |
| `fetch*` | retrieves from remote (network implied) | api |
| `load*` / `save*` | reads from / persists to storage | persistence |
| `set*` / `reset*` / `update*` | replace / restore initial / merge partial | state, stores |
| `add*` ↔ `remove*` | into / out of a collection (destination required) | collections |
| `create*` ↔ `delete*` | bring into / erase from existence | factories, api |
| `to*` | pure conversion; **`X` names the RESULT** (`toUndefinedIfEmpty`, `toDto`) | mappers, store helpers |
| `format*` | human-readable string for display (`formatDate`) | view (components) |
| `parse*` | inverse of format: string → structured data | boundaries |
| `is*/has*/can*/should*` | boolean predicate, zero side effects | anywhere |
| `validate*` / `assert*` | checks AND reports / throws | boundaries |
| `on*` | template event handler (`@click="onSubmit"`) | components |
| `use*` | composable (reactive state + logic) | composables |
| `with*` | higher-order wrapper | utils |

**Key conflict rules:**

- `to*` vs `format*`: string *for the user's eyes* → `format*`, full stop (`toFormattedDate` and `toDateLabel` are both wrong — it's `formatDate`). `to*` builds data STRUCTURES for the program (`toDto`, `toSelectOption`, `toUndefinedIfEmpty`). Mapper verb is `to*`; `mapXToY` only when several sources produce the same `Y` in one module.
- `get*` vs `find*`: the name is the nullability contract — `get` guarantees, `find` may miss.
- `remove` pairs with `add` (collection), `delete` pairs with `create` (existence).
- One word per concept project-wide — never mix `fetch`/`retrieve`/`get` for the same role.

📖 Full verb catalog with ✅/❌ examples and anti-patterns → `references/naming.md`

---

## Immutability — Arrays & Objects

- Never mutate function arguments; build new values instead.
- Use the immutable array methods (ES2023) — `toSorted()`, `toReversed()`, `toSpliced()`, `with()` — instead of spread-then-mutate gymnastics.
- Spread (`...`) is a **shallow** copy — nested objects are still shared. Use `structuredClone()` when you need a real deep copy.
- `Object.freeze()` is also shallow — it freezes only the top level.

```js
// ✅ Good
const updatedUser = { ...user, role: 'admin' }
const sortedScores = scores.toSorted((scoreA, scoreB) => scoreB - scoreA)
const fixedItems = items.with(brokenIndex, repairedItem)
const draftOrder = structuredClone(order) // deep, safe to mutate

// ❌ Avoid
user.role = 'admin' // mutates input
const sorted = [...scores].sort() // works, but toSorted() states intent
const copy = { ...order } // shallow — copy.items === order.items
```

---

## Async Patterns

- Always `await` promises before using their values.
- Use `Promise.all()` for independent parallel operations — but know it **fails fast**: one rejection rejects everything. Use `Promise.allSettled()` when you need every outcome regardless of individual failures.
- Use `AbortController` to make long operations cancelable (fetch, event listeners, timers).
- Never mix `async/await` with `.then()` in the same call chain.

```js
// ✅ Good — parallel
const [user, posts] = await Promise.all([getUser(userId), getPosts(userId)])

// ✅ Good — collect all outcomes even if some fail
const results = await Promise.allSettled(urls.map((url) => fetchPage(url)))
const pages = results
  .filter((result) => result.status === 'fulfilled')
  .map((result) => result.value)

// ✅ Good — cancelable request
const controller = new AbortController()
const response = await fetch(searchUrl, { signal: controller.signal })
// elsewhere: controller.abort();

// ❌ Avoid — sequential when not needed
const user = await getUser(userId)
const posts = await getPosts(userId)
```

---

## Code Quality Rules

- No unused variables or imports.
- No `console.log` left in production code — use the project's logger. (`console` is fine in scripts and CLI tools.)
- No magic numbers — extract to named constants.
- Keep nesting shallow (max 2–3 levels); use early returns to reduce nesting.
- Avoid `else` after a `return`.
- Avoid nested ternaries.
- **Always use curly braces** for `if`, `else`, `for`, `while`, and `do` blocks — even single-line bodies. No braceless one-liners.
- **Always add an empty line between different logical blocks** — between variable declarations and logic, between guard clauses and the main body, between unrelated statements, and before a `return`.

```js
// ✅ Good
if (isValid) {
  process(data)
}

for (const item of items) {
  handle(item)
}

// ❌ Avoid
if (isValid) process(data)
for (const item of items) handle(item)
```

Empty lines between logical abstractions:

```js
// ✅ Good
async function submitOrder(cart) {
  const user = await getUser()

  if (!user) {
    return null
  }

  const order = buildOrder(cart, user)
  await saveOrder(order)

  return order
}

// ❌ Avoid
async function submitOrder(cart) {
  const user = await getUser()
  if (!user) {
    return null
  }
  const order = buildOrder(cart, user)
  await saveOrder(order)
  return order
}
```

Early returns with curly braces:

```js
// ✅ Good
function getDiscount(user) {
  if (!user) {
    return 0
  }

  if (!user.isPremium) {
    return 0
  }

  return 0.2
}

// ❌ Avoid — deep nesting
function getDiscount(user) {
  if (user) {
    if (user.isPremium) {
      return 0.2
    } else {
      return 0
    }
  } else {
    return 0
  }
}
```

---

## Comments

Two independent checks — both must pass:

**Content:** Explain _why_, not _what_ (the code shows what).

**Format:** Public functions require JSDoc (`/** */`) with `@param`, `@returns`, `@throws`. A plain `//` block is never sufficient for a public function, even if the content is correct.

- In TypeScript projects, omit type annotations from JSDoc — types live in the signature; JSDoc carries intent, constraints, and `@throws` only.
- Remove commented-out code — use git history instead.

```js
// ❌ Avoid — correct content, wrong format for a public function
// Retries with exponential backoff so transient failures don't surface to the caller.
async function withRetry(operation, maxRetries = 3) { ... }

// ✅ Good — correct content AND correct format
/**
 * Retries a failed async operation with exponential backoff.
 * @param {() => Promise<any>} operation - The async operation to retry
 * @param {number} maxRetries - Max retry attempts
 * @returns {Promise<any>}
 */
async function withRetry(operation, maxRetries = 3) { ... }
```

---

## Data Structures

Choose the structure that matches the access pattern — it prevents bugs,
avoids memory leaks, and signals intent.

| Need                                                             | Use       |
| ---------------------------------------------------------------- | --------- |
| Static known-shape data / JSON                                   | `Object`  |
| Dynamic keys, non-string keys, `.size`, frequent add/delete      | `Map`     |
| Ordered list, index access, duplicates OK                        | `Array`   |
| Unique values, fast membership check, deduplication, set algebra | `Set`     |
| Attach data to objects you don't own, memory-safe                | `WeakMap` |
| Track membership of objects you don't own, memory-safe           | `WeakSet` |

Core rules:

- Don't use a plain `Object` as a dynamic key-value store — `Map` gives `.size`, any key type, reliable iteration order, and no prototype-pollution risk.
- Don't use an `Array` for uniqueness checks — `Set.has()` is O(1) vs `Array.includes()` O(n); deduplicate with `[...new Set(items)]`.
- Set algebra is built in (ES2025): `union()`, `intersection()`, `difference()`, `isSubsetOf()` — don't hand-roll them with filters.
- For private state in **your own classes**, use `#private` fields. Reserve `WeakMap`/`WeakSet` for associating data with objects you _don't_ control (DOM nodes, third-party instances) — entries vanish with the object, so no memory leaks.

📖 Full guide with examples and pitfalls → `references/data-structures.md`

---

## Declarative Approach

Prefer expressing **what** you want over **how** to do it. Declarative code is shorter, easier to read, and harder to break.

### Array transformations — use built-in methods over loops

```js
// ✅ Declarative
const activeAdmins = users
  .filter((user) => user.active && user.role === 'admin')
  .map((user) => user.name)

// ❌ Imperative
const activeAdmins = []
for (let i = 0; i < users.length; i++) {
  if (users[i].active && users[i].role === 'admin') {
    activeAdmins.push(users[i].name)
  }
}
```

Use the method that matches the intent:

| Intent                     | Method                           |
| -------------------------- | -------------------------------- |
| Transform each item        | `map`                            |
| Keep matching items        | `filter`                         |
| Check if any match         | `some`                           |
| Check if all match         | `every`                          |
| Find one item              | `find`                           |
| Group into buckets         | `Object.groupBy` / `Map.groupBy` |
| Collapse to a single value | `reduce`                         |
| Run a side effect per item | `forEach`                        |

Grouping (ES2024) — replaces the classic `reduce`-into-object dance:

```js
// ✅ Declarative
const ordersByStatus = Object.groupBy(orders, (order) => order.status)

// ❌ Imperative
const ordersByStatus = orders.reduce((groups, order) => {
  if (!groups[order.status]) {
    groups[order.status] = []
  }
  groups[order.status].push(order)
  return groups
}, {})
```

### Conditional values — expressions over statements

```js
// ✅ Declarative
const label = isAdmin ? 'Admin' : 'User'
const role = user.role ?? 'viewer'

// ❌ Imperative
let label
if (isAdmin) {
  label = 'Admin'
} else {
  label = 'User'
}
```

### Data pipelines — chain transformations

```js
// ✅ Declarative pipeline
const topCompletedOrders = orders
  .filter((order) => order.status === 'completed')
  .map((order) => ({
    id: order.id,
    total: order.items.reduce((totalPrice, item) => totalPrice + item.price, 0),
  }))
  .toSorted((orderA, orderB) => orderB.total - orderA.total)
  .slice(0, 10)
```

### When NOT to go declarative

Don't force a declarative style when it hurts clarity:

- Complex `reduce` that needs 10 lines to understand → use a `for...of` with clear variable names instead.
- Long chain with side effects in the middle → break it up.
- Performance-critical tight loops where allocation matters → imperative is fine (see `references/performance.md`).

The goal is **readable intent**, not a style rule for its own sake.

---

## Security

- Never use `eval()` or `new Function(string)`.
- Sanitize any user input before inserting into the DOM (`textContent` over `innerHTML`).
- Never hardcode secrets, tokens, or credentials in source files.
- Validate data at boundaries (API responses, user input, URL params).
- Never expose internal error details (stack traces, query text) to clients — map to known error codes or generic messages.

---

## Performance

Readable code first — optimize only measured hot paths. When a path _is_
hot, engine-level rules apply: stable object shapes, monomorphic functions,
dense arrays, minimal allocation inside loops.

📖 Engine-aware optimization guide → `references/performance.md`

---

## Design principles and patterns

- **SOLID** — when you design or split a function, module or class, or decide what it depends on → `references/solid.md`
- **GoF patterns** — when you write a factory, builder, adapter, decorator, proxy, facade, observer, strategy, command or middleware chain, or choose between them → `references/gof.md`
- **GRASP** — when you decide which object or module owns a responsibility → `references/grasp.md`
