# GRASP Principles in JavaScript

General Responsibility Assignment Software Patterns — 9 principles by Craig Larman for deciding **which object should own which responsibility**. Less known than SOLID but equally foundational for clean object design.

---

## 1. Information Expert

**Assign a responsibility to the class that has the information needed to fulfil it.**

The class that already holds the relevant data is the natural owner of the logic that operates on that data.

```js
// ❌ Avoid — OrderService calculates something Order already knows
class OrderService {
  calculateTotal(order) {
    return order.items.reduce((total, item) => total + item.price * item.quantity, 0)
  }
}

// ✅ Good — Order is the information expert; it owns its own total
class Order {
  constructor(items) {
    this.items = items
  }

  calculateTotal() {
    return this.items.reduce((runningTotal, item) => runningTotal + item.price * item.quantity, 0)
  }
}
```

---

## 2. Creator

**Assign object creation to the class most closely related to the created object** — the one that aggregates, contains, or closely uses it.

```js
// ✅ Order creates its own OrderItems — it aggregates them
class Order {
  constructor(rawItems) {
    this.items = rawItems.map(
      (rawItem) => new OrderItem(rawItem.productId, rawItem.quantity, rawItem.price),
    )
  }
}
```

---

## 3. Controller

**Delegate system events to a controller** — a dedicated handler that coordinates between the UI and the domain logic. Keeps business rules out of event handlers.

```js
// ❌ Avoid — business logic mixed into the UI handler
submitButton.addEventListener('click', async () => {
  const userData = getFormData()

  if (!userData.email.includes('@')) {
    showError('Invalid email')
    return
  }

  await db.users.insert(userData)
  showSuccess('Registered!')
})

// ✅ Good — controller separates concerns
class RegistrationController {
  constructor(userService, userView) {
    this.userService = userService
    this.userView = userView
  }

  async handleSubmit(formData) {
    try {
      await this.userService.register(formData)
      this.userView.showSuccess('Registered!')
    } catch (error) {
      this.userView.showError(error.message)
    }
  }
}
```

---

## 4. Low Coupling

**Minimise dependencies between modules.** A module with low coupling can change or be replaced without rippling changes through the codebase.

```js
// ❌ Avoid — ReportGenerator directly depends on a specific emailer
class ReportGenerator {
  generate(reportData) {
    const emailer = new SendGridEmailer() // tight coupling
    emailer.send('admin@company.com', reportData)
  }
}

// ✅ Good — inject the dependency; the module is unaware of the implementation
class ReportGenerator {
  constructor(notifier) {
    this.notifier = notifier
  }

  generate(reportData) {
    this.notifier.send('admin@company.com', reportData)
  }
}
```

---

## 5. High Cohesion

**Keep related responsibilities together; move unrelated ones out.** A cohesive module is focused and easy to understand.

```js
// ❌ Low cohesion — one class handles payments, emails, and logging
class OrderProcessor {
  processPayment(order) { ... }
  sendConfirmationEmail(order) { ... }
  logOrderToFile(order) { ... }
}

// ✅ High cohesion — each class has a single, focused concern
class PaymentProcessor {
  process(order) { ... }
}

class OrderNotifier {
  sendConfirmation(order) { ... }
}

class OrderLogger {
  log(order) { ... }
}
```

---

## 6. Polymorphism

**Use polymorphism to handle behaviour that varies by type** — instead of `if/switch` chains that check the type.

```js
// ❌ Avoid — type-checking in a switch
function exportData(data, format) {
  if (format === 'csv') {
    return toCsv(data)
  }

  if (format === 'json') {
    return JSON.stringify(data)
  }

  if (format === 'xml') {
    return toXml(data)
  }
}

// ✅ Good — each exporter owns its own behaviour
const exporters = {
  csv: { export: (data) => toCsv(data) },
  json: { export: (data) => JSON.stringify(data) },
  xml: { export: (data) => toXml(data) },
}

function exportData(data, format) {
  const exporter = exporters[format]

  if (!exporter) {
    throw new Error(`Unsupported export format: ${format}`)
  }

  return exporter.export(data)
}
```

---

## 7. Pure Fabrication

**Introduce a new class that doesn't map to a domain concept when needed to achieve low coupling or high cohesion.** Service classes, repositories, and formatters are Pure Fabrications.

```js
// There's no "DateFormatter" concept in the business domain,
// but it's a useful fabrication to keep formatting logic in one place.
class DateFormatter {
  static toDisplayFormat(date) {
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  static toIsoString(date) {
    return date.toISOString().split('T')[0]
  }
}
```

---

## 8. Indirection

**Introduce an intermediary to decouple two components** that would otherwise depend on each other directly.

```js
// ✅ A service layer acts as indirection between the route handler and the database
// Route handler → UserService → UserRepository → DB
// Changing the DB only affects the repository, not the route handler.

class UserService {
  constructor(userRepository) {
    this.userRepository = userRepository
  }

  async getUserById(userId) {
    const user = await this.userRepository.findById(userId)

    if (!user) {
      throw new Error(`User not found: ${userId}`)
    }

    return user
  }
}
```

---

## 9. Protected Variations

**Identify points of likely change and wrap them behind a stable interface.** This is the underlying reason for many patterns — Adapter, Strategy, Facade, and Proxy all protect callers from variation.

```js
// ✅ Storage abstraction protects the rest of the app from a specific provider
class StorageService {
  constructor(storageDriver) {
    this.driver = storageDriver // could be S3, GCS, local disk
  }

  async upload(fileName, fileContent) {
    return this.driver.upload(fileName, fileContent)
  }

  async download(fileName) {
    return this.driver.download(fileName)
  }
}

// Switching from S3 to GCS only requires changing the driver,
// not every place in the app that uploads files.
```

---

## Quick reference

| #   | Principle                | Core question                                                     |
| --- | ------------------------ | ----------------------------------------------------------------- |
| 1   | **Information Expert**   | Who has the data to fulfil this responsibility?                   |
| 2   | **Creator**              | Who should create this object?                                    |
| 3   | **Controller**           | Who should handle this system event?                              |
| 4   | **Low Coupling**         | How to reduce dependencies between modules?                       |
| 5   | **High Cohesion**        | Are the responsibilities in this module closely related?          |
| 6   | **Polymorphism**         | Does this `if/switch` belong in a type or a strategy?             |
| 7   | **Pure Fabrication**     | Should I invent a helper class for this?                          |
| 8   | **Indirection**          | Can I add an intermediary to decouple these two?                  |
| 9   | **Protected Variations** | What will change, and have I hidden it behind a stable interface? |
