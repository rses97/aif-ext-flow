# Function Naming Reference

Comprehensive verb catalog for naming functions in JavaScript/TypeScript.
Sources: kettanaito/naming-cheatsheet (A/HC/LC pattern), Google JS/TS Style Guide, Clean Code (ch. 2), ecosystem precedents (ECMAScript built-ins, Intl, date-fns, Vue/React conventions).

---

## 1. The A/HC/LC Pattern

```
prefix? + action (A) + high context (HC) + low context? (LC)
```

| Name | Prefix | Action | High context | Low context |
|---|---|---|---|---|
| `getUser` | | `get` | `User` | |
| `getUserMessages` | | `get` | `User` | `Messages` |
| `handleClickOutside` | | `handle` | `Click` | `Outside` |
| `shouldDisplayMessage` | `should` | `Display` | `Message` | |

Context order changes meaning: `shouldUpdateComponent` — *you* are about to update the component; `shouldComponentUpdate` — the *component* updates itself, you only control when.

---

## 2. General Rules (apply before picking a verb)

- **S-I-D** — a name must be Short, Intuitive, Descriptive. No made-up verbs (`paginatize`), no unnatural forms (`isPaginatable`).
- **No contractions** — `onItemClick`, never `onItmClk`.
- **No context duplication** — inside `MenuItem`, the method is `handleClick`, not `handleMenuItemClick`.
- **Reflect the expected result** — `isDisabled` for `<Button disabled={isDisabled}>`, not a negated `!isEnabled`.
- **One word per concept** (Clean Code) — pick ONE of `get`/`fetch`/`retrieve` per role and use it everywhere. A codebase with `fetchUser`, `retrieveOrders`, and `getPosts` for the same kind of operation forces the reader to wonder whether they differ.
- **Descriptive over short** (Google) — no ambiguous abbreviations (`nErr`, `cstmrId`). Short names are acceptable only in scopes of ~10 lines or fewer.
- **Don't encode what the type already says** (Google TS) — no Hungarian notation, no `strName`, no `dateObj`.
- **No noise words** (Clean Code) — `processData`, `handleInfo`, `dataManager` say nothing. The verb must commit to a concrete effect.

---

## 3. Verb Catalog

### 3.1 Reading data

#### `get*` — accesses a value; the caller WILL receive it

Sync or async, possibly cached. Implies the value exists (or the function throws).

```js
// ✅ Good
function getUserFullName(user) {
  return `${user.firstName} ${user.lastName}`;
}

async function getUser(userId) {
  const response = await fetch(`/api/users/${userId}`);

  return response.json();
}
```

#### `find*` — searches; MAY return `undefined`/`null`

The nullable counterpart of `get`. Borrowed from `Array.prototype.find` and ORM conventions.

```js
// ✅ Good — signature honestly says "might not be there"
function findActiveDriver(drivers) {
  return drivers.find(driver => driver.isActive);
}

// ❌ Avoid — "get" promises a value but may return undefined
function getActiveDriver(drivers) {
  return drivers.find(driver => driver.isActive);
}
```

#### `fetch*` — retrieves from a REMOTE source

A network trip is part of the contract. Use in the API layer; higher layers can re-expose it as `get`.

```js
// ✅ Good — api layer
async function fetchBeltReport(reportId) {
  const response = await httpClient.get(`/belt-reports/${reportId}`);

  return response.data;
}
```

#### `load*` — reads from storage/disk/cache into memory

Pairs with `save*`. Implies a persistence boundary rather than a network one.

```js
// ✅ Good
function loadFilterPreset(presetKey) {
  const rawPreset = localStorage.getItem(presetKey);

  return rawPreset ? JSON.parse(rawPreset) : null;
}
```

### 3.2 Writing state

#### `set*` — declaratively assigns a value

```js
let selectedDrivers = [];

function setSelectedDrivers(nextDrivers) {
  selectedDrivers = nextDrivers;
}
```

#### `reset*` — restores the initial value or state

```js
const initialFilters = { status: null, dateRange: null };

function resetFilters(store) {
  store.filters = { ...initialFilters };
}
```

#### `update*` — partially modifies an existing entity

Unlike `set` (full replacement), `update` merges changes into what is already there.

```js
// ✅ Good
function updateUserProfile(user, changes) {
  return { ...user, ...changes, updatedAt: Date.now() };
}
```

#### `save*` — persists to storage

Pairs with `load*`.

```js
function saveFilterPreset(presetKey, preset) {
  localStorage.setItem(presetKey, JSON.stringify(preset));
}
```

#### `add*` ↔ `remove*` — put into / take out of a collection

Both REQUIRE a destination: you add an item *to* somewhere. The entity keeps existing after `remove`.

```js
// ✅ Good — the filter still exists conceptually, it just left the collection
function removeFilter(filterName, filters) {
  return filters.filter(name => name !== filterName);
}

// ❌ Avoid — nothing is erased from existence here
function deleteFilter(filterName, filters) {
  return filters.filter(name => name !== filterName);
}
```

#### `create*` ↔ `delete*` — bring into / erase from existence

`create` needs NO destination. `delete` completely erases the entity (DB record, CMS post).

```js
// ✅ Good
function createUser({ name, role = 'viewer' }) {
  return { id: crypto.randomUUID(), name, role };
}

async function deletePost(postId) {
  await database.posts.delete(postId);
}
```

> **Mnemonic:** pair `remove` with `add`, pair `delete` with `create`.

#### `build*` — assembles a complex object from parts

A `create` variant for multi-step/derived construction.

```js
// ✅ Good
function buildReportQuery(filters, pagination) {
  return {
    ...toQueryParams(filters),
    page: pagination.page,
    itemsPerPage: pagination.size,
  };
}
```

### 3.3 Transforming data

#### `to*` — pure conversion; **`X` names the RESULT**

Same data, different shape or type. No side effects. Data layer: mappers, store helpers, adapters. The ECMAScript precedent: `toString`, `toFixed`, `toISOString`, `toSorted`.

```js
// ✅ Good — the name states exactly what comes back
function toUndefinedIfEmpty(value) {
  return value.length > 0 ? value : undefined;
}

function toDto(user) {
  return { id: user.id, full_name: user.fullName };
}

function toSelectOption(driver) {
  return { value: driver.id, label: driver.name };
}

// ❌ Avoid — returns a display string; that's format* territory, whatever you call X
function toFormattedDate(value) {
  return dateFormatter.format(new Date(value));
}

function toDateLabel(value) {
  return dateFormatter.format(new Date(value));
}
```

> **Litmus test:** if the return value goes straight into a template for a human to read — it's `format*`. If it becomes a field, a param, a DTO, an option object — it's `to*`. `toSelectOption` is fine because `label` is a *field inside a data structure*; a function whose entire output is the label string itself is `format*`.

> **`mapXToY` exception:** the default mapper verb is `to*`. Reach for `mapXToY` only when `toY` is ambiguous — several sources produce the same result in one module: `mapApiUserToUser` / `mapFormValuesToUser` can coexist where two `toUser` functions cannot. Never bare `map*` for a single object (reads as an array operation in JS).

#### `format*` — produces a human-readable string for DISPLAY

View layer only (components, table cells, labels). Precedent: `Intl.DateTimeFormat#format`, date-fns `format`.

```js
// ✅ Good — component-level display helper
function formatDate(value) {
  return value ? dateFormatter.format(new Date(value)) : '—';
}

function formatDrivers(drivers) {
  return drivers.map(driver => driver.label).join(' / ');
}
```

#### `parse*` — the inverse of `format`: string → structured data

Boundaries: user input, URL params, API payloads. Precedent: `JSON.parse`, `parseInt`, `Date.parse`.

```js
// ✅ Good
function parseDateRange(queryValue) {
  const [from, to] = queryValue.split('..');

  return { from: new Date(from), to: new Date(to) };
}
```

#### `normalize*` — brings varied input to ONE canonical shape

```js
// ✅ Good — three possible API shapes become one
function normalizePhoneNumber(rawPhone) {
  return rawPhone.replace(/[\s()-]/g, '');
}
```

#### `sanitize*` — strips dangerous/unwanted content

Security-flavored transform (XSS, injection, PII).

```js
// ✅ Good
function sanitizeComment(rawComment) {
  return rawComment.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
```

#### `serialize*` ↔ `deserialize*` — object ↔ transport/storage representation

Use when both directions exist as a pair; otherwise `to*`/`parse*` usually read better.

```js
function serializeFilters(filters) {
  return JSON.stringify(filters);
}

function deserializeFilters(rawFilters) {
  return JSON.parse(rawFilters);
}
```

### 3.4 Checking

#### `is*` / `has*` / `can*` / `should*` — boolean predicates, ZERO side effects

- `is` — characteristic or state: `isValid`, `isLoading`
- `has` — possession: `hasProducts` (never `isProductsExist`)
- `can` — capability/permission: `canEditReport`
- `should` — positive conditional coupled with an action: `shouldRefetchOnFocus`

```js
// ✅ Good
function isExpiredSession(session) {
  return session.expiresAt < Date.now();
}

// ❌ Avoid — a "predicate" that mutates is a lie
function isExpiredSession(session) {
  session.checkedAt = Date.now();

  return session.expiresAt < Date.now();
}
```

#### `validate*` — checks AND reports (returns errors or throws)

Not a silent boolean. Boundaries: form input, API payloads.

```js
// ✅ Good — returns the reasons, not just a verdict
function validateIban(iban) {
  const errors = [];

  if (!IBAN_PATTERN.test(iban)) {
    errors.push('Invalid IBAN format');
  }

  return errors;
}
```

#### `assert*` — checks and THROWS on failure

```js
function assertPositiveAmount(amount) {
  if (amount <= 0) {
    throw new Error(`Amount must be positive, got ${amount}`);
  }
}
```

#### `ensure*` — checks and FIXES if needed (idempotent guarantee)

```js
// ✅ Good — after the call the condition is guaranteed to hold
async function ensureWebSocketConnected(socket) {
  if (socket.readyState !== WebSocket.OPEN) {
    await reconnect(socket);
  }
}
```

### 3.5 Events, lifecycle, composition

#### `on*` — template/DOM event handler binding

The default for Vue template handlers: `@click="onSubmit"`.

```vue
<template>
  <VBtn @click="onExportClick">Export</VBtn>
</template>
```

```js
function onExportClick() {
  exportReport(selectedRows.value);
}
```

#### `handle*` — imperative callback implementation

Acceptable ONLY for imperative subscriptions (`addEventListener`, third-party callbacks), never mixed with `on*` for the same role. Pick one convention per project; in Vue projects `on*` is the default.

```js
// ✅ Good — imperative listener outside the template
function handleClickOutside(event) {
  if (!dropdownElement.contains(event.target)) {
    closeDropdown();
  }
}

document.addEventListener('click', handleClickOutside);
```

#### `init*` — one-time setup that prepares something for use

```js
function initErrorTracking(config) {
  errorTracker.configure(config);
  window.addEventListener('unhandledrejection', reportRejection);
}
```

#### `use*` — composable (reactive state + logic)

Reserved by Vue/React conventions. Never use for plain utilities.

```js
export function useBeltReportFilters() {
  const filters = ref({ ...initialFilters });

  return { filters, resetFilters };
}
```

#### `with*` — higher-order wrapper returning an enhanced function/component

```js
function withRetry(operation, maxRetries = 3) {
  return async (...operationArgs) => {
    /* retry loop around operation(...operationArgs) */
  };
}
```

---

## 4. Conflict Resolution

| Conflict | Rule |
|---|---|
| `to*` vs `format*` | Output is a string *for the user's eyes* → `format*` (view layer), **full stop**. Never `toFormattedDate`, never `toDateLabel` — a display string is `formatDate`. `to*` is reserved for building data STRUCTURES the program consumes (`toDto`, `toSelectOption`, `toUndefinedIfEmpty`); a `to*` function whose sole output is a display string is a mislabeled `format*`. |
| `to*` vs `map*ToY` | Default mapper verb is `to*` (one word per concept, matches JS built-ins: `toString`, `toSorted`). Use `mapXToY` ONLY when `toY` is ambiguous because several sources produce the same result in one module (`mapApiUserToUser` vs `mapFormValuesToUser`). Never use bare `map*` for a single object — in JS it reads as an `Array.prototype.map` collection operation. |
| `to*` honesty | In `toX`, `X` MUST be what the function returns: `toDto` returns a DTO, `toUndefinedIfEmpty` may return `undefined`. If `toX` returns something else — rename. |
| `get*` vs `find*` | `get` promises a value (or throws); `find` may return `undefined`/`null`. The name is the nullability contract. |
| `get*` vs `fetch*` | `fetch` promises a network trip; `get` promises only "you'll receive the value" (sync, cached, or async). |
| `remove*` vs `delete*` | `remove` takes out of a collection (pairs with `add`, destination required); `delete` erases the entity (pairs with `create`, no destination). |
| `set*` vs `update*` | `set` replaces the whole value; `update` merges partial changes. |
| `is*/has*` vs `validate*` | Predicate = silent boolean, no effects. `validate` returns/throws the *reasons*. `isValidIban` answers yes/no; `validateIban` tells you what's wrong. |
| `on*` vs `handle*` | `on*` for template-bound handlers (Vue default); `handle*` only for imperative listeners. One convention per role, per project. |
| Synonyms | One word per concept project-wide: don't mix `fetch`/`retrieve`/`get`, `delete`/`destroy`/`erase`, `build`/`make`/`construct` for the same role. |

---

## 5. Anti-patterns

```js
// ❌ Noun/adjective name — reads like a variable, not an action
function undefinedIfEmpty(value) { ... }        // → toUndefinedIfEmpty

// ❌ Display string dressed as a mapper — "to" cannot rescue a format* function
function toFormattedDate(value) { ... }         // → formatDate
function toDateLabel(value) { ... }             // → formatDate (output is for human eyes)

// ❌ Layer leak — display verb in a data mapper
function formatFiltersForApi(filters) { ... }   // → toQueryParams

// ❌ Lying predicate — boolean name, hidden mutation
function isSessionValid(session) {
  session.lastCheck = Date.now();               // side effect!

  return session.expiresAt > Date.now();
}

// ❌ Synonym mixing — same role, three verbs
fetchUser();
retrieveOrders();                               // pick ONE verb per role
getPosts();

// ❌ Noise verb — commits to nothing
function processData(data) { ... }              // → normalizeReportRows

// ❌ Context duplication inside a module/class
class BeltTable {
  handleBeltTableRowClick() { ... }             // → handleRowClick
}
```

---

## 6. Sources

- kettanaito/naming-cheatsheet — A/HC/LC pattern, actions, prefixes, remove/delete distinction
- Google JavaScript / TypeScript Style Guide — descriptive identifiers, verbs for methods, no type encoding
- Clean Code, ch. 2 (R. Martin) — one word per concept, intention-revealing names, noise words
- ECMAScript / Intl / date-fns — `to*`, `format`, `parse` precedents
- Vue.js conventions — `use*` composables, template handler naming
