# GoF Design Patterns in JavaScript

The 23 Gang of Four patterns split into three groups: **Creational**, **Structural**, and **Behavioural**. Not all 23 apply equally in JavaScript — the ones below are the most practically relevant for modern JS code.

---

## Creational Patterns

### Factory

Encapsulates object creation behind a function. Use when the exact type to create depends on runtime data.

```js
// ✅ Factory function
function createNotification(type, message) {
  const notificationTypes = {
    email: (msg) => new EmailNotification(msg),
    sms: (msg) => new SmsNotification(msg),
    push: (msg) => new PushNotification(msg),
  }

  const factory = notificationTypes[type]

  if (!factory) {
    throw new Error(`Unknown notification type: ${type}`)
  }

  return factory(message)
}
```

---

### Builder

Constructs a complex object step by step. Use when an object has many optional fields and constructor arguments become unmanageable.

```js
class QueryBuilder {
  constructor(tableName) {
    this.table = tableName
    this.conditions = []
    this.selectedColumns = ['*']
    this.rowLimit = null
  }

  select(...columns) {
    this.selectedColumns = columns
    return this
  }

  where(condition) {
    this.conditions.push(condition)
    return this
  }

  limit(rowCount) {
    this.rowLimit = rowCount
    return this
  }

  build() {
    const whereClause = this.conditions.length > 0 ? `WHERE ${this.conditions.join(' AND ')}` : ''

    const limitClause = this.rowLimit ? `LIMIT ${this.rowLimit}` : ''

    return `SELECT ${this.selectedColumns.join(', ')} FROM ${this.table} ${whereClause} ${limitClause}`.trim()
  }
}

// Usage
const query = new QueryBuilder('orders')
  .select('id', 'total', 'status')
  .where('status = "completed"')
  .limit(10)
  .build()
```

---

### Singleton

Ensures only one instance of a module exists. In JavaScript, ES modules are singletons by default — prefer that over a class-based Singleton.

```js
// ✅ ES module singleton — the module is only ever evaluated once
let connectionInstance = null

export function getDbConnection() {
  if (!connectionInstance) {
    connectionInstance = createDbConnection()
  }

  return connectionInstance
}
```

---

## Structural Patterns

### Adapter

Wraps an incompatible interface so it fits an expected one. Use when integrating a third-party library whose API differs from your codebase's conventions.

```js
// Third-party logger with an incompatible API
class ThirdPartyLogger {
  writeLog(severity, msg) {
    console.log(`[${severity}] ${msg}`)
  }
}

// ✅ Adapter — wraps it to match the interface the rest of the app expects
class LoggerAdapter {
  constructor(thirdPartyLogger) {
    this.logger = thirdPartyLogger
  }

  info(message) {
    this.logger.writeLog('INFO', message)
  }

  error(message) {
    this.logger.writeLog('ERROR', message)
  }
}
```

---

### Decorator

Adds behaviour to an object without modifying it. In modern JS, higher-order functions are the idiomatic form.

```js
// ✅ Higher-order function decorator — adds logging around any async fn
function withLogging(asyncFunction, functionName) {
  return async function (...args) {
    console.log(`[${functionName}] called`)

    const result = await asyncFunction(...args)

    console.log(`[${functionName}] completed`)

    return result
  }
}

const fetchUserWithLogging = withLogging(fetchUser, 'fetchUser')
```

---

### Proxy

Controls access to an object. Built into the language as `Proxy`. Use for validation, caching, access control, or lazy initialisation.

```js
// ✅ Validation proxy
function createValidatedUser(userData) {
  return new Proxy(userData, {
    set(target, property, value) {
      if (property === 'age' && typeof value !== 'number') {
        throw new TypeError('age must be a number')
      }

      target[property] = value
      return true
    },
  })
}
```

---

### Facade

Provides a simplified interface over a complex subsystem.

```js
// ✅ Facade hides complexity of auth flow behind a single function
async function loginUser(emailAddress, password) {
  const user = await authService.findByEmail(emailAddress)

  await authService.verifyPassword(password, user.passwordHash)

  const token = await tokenService.generate(user.id)
  await sessionService.create(user.id, token)

  return token
}
```

---

## Behavioural Patterns

### Observer

An object (subject) notifies a list of dependents (observers) when its state changes. The DOM's `addEventListener` is Observer. Use when you need loose coupling between a state change and its reactions.

```js
class EventEmitter {
  constructor() {
    this.listeners = new Map()
  }

  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, [])
    }

    this.listeners.get(eventName).push(callback)
  }

  emit(eventName, payload) {
    if (!this.listeners.has(eventName)) {
      return
    }

    for (const callback of this.listeners.get(eventName)) {
      callback(payload)
    }
  }
}
```

---

### Strategy

Defines a family of algorithms and makes them interchangeable at runtime. The OCP example above is also Strategy.

```js
// ✅ Sorting strategies swappable at runtime
const sortStrategies = {
  byName: (items) => [...items].sort((itemA, itemB) => itemA.name.localeCompare(itemB.name)),
  byDate: (items) => [...items].sort((itemA, itemB) => itemA.createdAt - itemB.createdAt),
  byPrice: (items) => [...items].sort((itemA, itemB) => itemA.price - itemB.price),
}

function sortProducts(products, strategyName) {
  const strategy = sortStrategies[strategyName]

  if (!strategy) {
    throw new Error(`Unknown sort strategy: ${strategyName}`)
  }

  return strategy(products)
}
```

---

### Command

Encapsulates a request as an object, enabling undo/redo, queuing, and logging.

```js
class TextEditor {
  constructor() {
    this.content = ''
    this.history = []
  }

  execute(command) {
    command.execute(this)
    this.history.push(command)
  }

  undo() {
    const lastCommand = this.history.pop()

    if (lastCommand) {
      lastCommand.undo(this)
    }
  }
}

class InsertTextCommand {
  constructor(textToInsert) {
    this.textToInsert = textToInsert
  }

  execute(editor) {
    editor.content += this.textToInsert
  }

  undo(editor) {
    editor.content = editor.content.slice(0, -this.textToInsert.length)
  }
}
```

---

### Chain of Responsibility

Passes a request along a chain of handlers until one handles it. Express/Koa middleware is Chain of Responsibility.

```js
// ✅ Middleware-style chain
function createMiddlewarePipeline(...middlewareFunctions) {
  return async function (request) {
    let index = 0

    async function next() {
      if (index < middlewareFunctions.length) {
        const currentMiddleware = middlewareFunctions[index++]
        await currentMiddleware(request, next)
      }
    }

    await next()
  }
}

const pipeline = createMiddlewarePipeline(
  authMiddleware,
  rateLimitMiddleware,
  requestLoggerMiddleware,
)
```

---

## Most commonly used in JS — quick reference

| Pattern                 | Group       | Use when                                          |
| ----------------------- | ----------- | ------------------------------------------------- |
| Factory                 | Creational  | Object type depends on runtime data               |
| Builder                 | Creational  | Many optional fields / fluent API                 |
| Singleton               | Creational  | One shared instance (prefer ES module)            |
| Adapter                 | Structural  | Wrap incompatible third-party interface           |
| Decorator               | Structural  | Add behaviour without modifying the original      |
| Proxy                   | Structural  | Validation, caching, access control               |
| Facade                  | Structural  | Simplify a complex subsystem                      |
| Observer                | Behavioural | Loose coupling between state change and reactions |
| Strategy                | Behavioural | Swap algorithms at runtime                        |
| Command                 | Behavioural | Undo/redo, queueable actions                      |
| Chain of Responsibility | Behavioural | Middleware pipelines                              |
