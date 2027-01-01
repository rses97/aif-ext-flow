# SOLID Principles in JavaScript

Five principles for writing maintainable, extensible, testable code. They apply to functions and modules too — not only classes.

---

## S — Single Responsibility Principle (SRP)

A module, class, or function should have **one reason to change** — one job, one concern.

```js
// ❌ Avoid — one function does validation, persistence, and notification
async function registerUser(userData) {
  if (!userData.email.includes('@')) {
    throw new Error('Invalid email')
  }

  const userId = await db.users.insert(userData)
  await mailer.send(userData.email, 'Welcome!')

  return userId
}

// ✅ Good — each function owns one responsibility
function validateUserData(userData) {
  if (!userData.email.includes('@')) {
    throw new Error('Invalid email')
  }
}

async function saveUser(userData) {
  return db.users.insert(userData)
}

async function sendWelcomeEmail(emailAddress) {
  return mailer.send(emailAddress, 'Welcome!')
}

async function registerUser(userData) {
  validateUserData(userData)

  const userId = await saveUser(userData)
  await sendWelcomeEmail(userData.email)

  return userId
}
```

---

## O — Open/Closed Principle (OCP)

Code should be **open for extension, closed for modification**. Add new behaviour without touching existing logic.

```js
// ❌ Avoid — adding a new discount type requires modifying the function
function calculateDiscount(order, discountType) {
  if (discountType === 'seasonal') {
    return order.total * 0.1
  }

  if (discountType === 'loyalty') {
    return order.total * 0.15
  }

  return 0
}

// ✅ Good — pass a strategy; new types extend without modifying this code
const discountStrategies = {
  seasonal: (order) => order.total * 0.1,
  loyalty: (order) => order.total * 0.15,
  flash: (order) => order.total * 0.2,
}

function calculateDiscount(order, discountType) {
  const strategy = discountStrategies[discountType]

  if (!strategy) {
    return 0
  }

  return strategy(order)
}
```

---

## L — Liskov Substitution Principle (LSP)

**Subtypes must be usable in place of their base type** without breaking the program. If a subclass changes expected behaviour, it violates LSP.

```js
// ❌ Violates LSP — ReadOnlyFile breaks the contract of File
class File {
  write(content) {
    this.content = content;
  }
}

class ReadOnlyFile extends File {
  write() {
    throw new Error('Cannot write to a read-only file');
    // Callers expecting File.write() to work will break
  }
}

// ✅ Good — separate the contracts from the start
class ReadableFile {
  read() { ... }
}

class WritableFile extends ReadableFile {
  write(content) { ... }
}
```

---

## I — Interface Segregation Principle (ISP)

**Don't force a module to depend on methods it doesn't use.** Split large interfaces into focused ones. In JavaScript, this means small, composable objects and mixins over fat "base classes".

```js
// ❌ Avoid — all handlers must implement methods they don't need
class EventHandler {
  onClick() {}
  onHover() {}
  onKeyDown() {}
  onScroll() {}
}

// ✅ Good — compose only what you need
const clickable = {
  onClick() { ... },
};

const scrollable = {
  onScroll() { ... },
};

const buttonHandler = { ...clickable };
const pageHandler = { ...clickable, ...scrollable };
```

---

## D — Dependency Inversion Principle (DIP)

**High-level modules should not depend on low-level modules — both should depend on abstractions.** In JavaScript, inject dependencies instead of hardcoding them.

```js
// ❌ Avoid — OrderService is hardwired to a specific emailer
class OrderService {
  async completeOrder(order) {
    const emailer = new SendGridEmailer() // concrete dependency
    await emailer.send(order.userEmail, 'Your order is confirmed')
  }
}

// ✅ Good — inject the dependency; any emailer with .send() works
class OrderService {
  constructor(emailer) {
    this.emailer = emailer
  }

  async completeOrder(order) {
    await this.emailer.send(order.userEmail, 'Your order is confirmed')
  }
}

// Usage
const service = new OrderService(new SendGridEmailer())

// In tests
const service = new OrderService(mockEmailer)
```

---

## Quick reference

| Letter | Principle             | One-liner                                               |
| ------ | --------------------- | ------------------------------------------------------- |
| **S**  | Single Responsibility | One function/module = one reason to change              |
| **O**  | Open/Closed           | Extend via new code, not by editing old code            |
| **L**  | Liskov Substitution   | Subtypes must honour the contract of their base         |
| **I**  | Interface Segregation | Small, focused interfaces over one fat one              |
| **D**  | Dependency Inversion  | Depend on abstractions; inject concrete implementations |
