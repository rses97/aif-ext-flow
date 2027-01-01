# Refactoring Techniques Catalog

Source: https://refactoring.guru/refactoring/techniques

Refactoring techniques fix code smells without changing observable behavior. Apply them incrementally, with tests running after each step (see the "Refactoring discipline" section of `SKILL.md`).

## Composing Methods

Long methods are the root of most evils. These techniques break methods into well-named pieces.

| Technique                             | Problem                                              | Solution                                                     |
| ------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| **Extract Method**                    | A fragment can be grouped                            | Move it to a new method; replace with a call                 |
| **Inline Method**                     | A method body is more obvious than the method itself | Replace calls with the method's content; delete the method   |
| **Extract Variable**                  | An expression is hard to understand                  | Put it in a self-explanatory variable                        |
| **Inline Temp**                       | A temp variable assigned from a simple expression    | Replace uses of the variable with the expression itself      |
| **Replace Temp with Query**           | A temp stores a result for later reuse               | Move expression to a method; call the method wherever needed |
| **Split Temporary Variable**          | A temp variable is reused for different things       | Use separate variables for each purpose                      |
| **Remove Assignments to Parameters**  | A parameter is reassigned inside a method            | Use a local variable instead                                 |
| **Replace Method with Method Object** | Intertwined local variables prevent Extract Method   | Move the whole method to a new class; locals become fields   |
| **Substitute Algorithm**              | You want to replace an algorithm with a better one   | Replace the whole method body with the new algorithm         |

**Key principle:** If you need a comment to explain a block of code, that block should be a named method.

## Moving Features Between Objects

Functionality ended up in the wrong place. These techniques safely relocate it.

| Technique                     | Problem                                             | Solution                                                              |
| ----------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| **Move Method**               | Method is used more by another class than its own   | Create the method in the other class; redirect or remove the original |
| **Move Field**                | A field is used more by another class               | Create the field there; redirect all users                            |
| **Extract Class**             | One class does the work of two                      | Create a new class for part of the functionality                      |
| **Inline Class**              | A class does almost nothing                         | Move all features to another class; delete it                         |
| **Hide Delegate**             | Client calls B through A (`a.getB().doSomething()`) | Add a delegation method to A so B is hidden                           |
| **Remove Middle Man**         | A class delegates everything                        | Delete the middle-man; let clients call directly                      |
| **Introduce Foreign Method**  | Utility class lacks a needed method you can't add   | Add the method to your client class, pass the utility object as arg   |
| **Introduce Local Extension** | Utility class needs several methods you can't add   | Create a subclass or wrapper of the utility class                     |

## Organizing Data

Replace primitives with proper abstractions and clean up data relationships.

| Technique                                              | Problem                                                                                                            | Solution                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| **Self Encapsulate Field**                             | Direct access to private fields inside a class                                                                     | Create getter/setter; use them internally                |
| **Replace Data Value with Object**                     | A primitive has its own behavior and data                                                                          | Create a class for it                                    |
| **Change Value to Reference**                          | Many identical instances of a class                                                                                | Make them share a single reference object                |
| **Change Reference to Value**                          | A reference object is tiny and infrequently changed                                                                | Convert to value object                                  |
| **Replace Array with Object**                          | An array contains heterogeneous data types                                                                         | Replace with an object; one field per element            |
| **Duplicate Observed Data**                            | Domain data lives in a GUI class                                                                                   | Move data to a separate domain object; sync between them |
| **Change Unidirectional to Bidirectional Association** | Two classes need each other but only one knows                                                                     | Add the missing association                              |
| **Change Bidirectional to Unidirectional Association** | A bidirectional association, but one side never uses it                                                            | Remove the unused direction                              |
| **Replace Magic Number with Symbolic Constant**        | A literal number has a specific meaning                                                                            | Replace with a named constant                            |
| **Encapsulate Field**                                  | A field is public                                                                                                  | Make it private; add getter/setter                       |
| **Encapsulate Collection**                             | A collection field has simple getter/setter                                                                        | Return read-only view; add add/remove methods            |
| **Replace Type Code with Class**                       | A numeric type code that doesn't affect behavior                                                                   | Replace with a class                                     |
| **Replace Type Code with Subclasses**                  | A type code that directly affects behavior                                                                         | Create subclasses for each type; extract behaviors       |
| **Replace Type Code with State/Strategy**              | Type code affects behavior but subclassing is impossible (type can change at runtime, or class already subclassed) | Replace with a State or Strategy object                  |
| **Replace Subclass with Fields**                       | Subclasses differ only in constant-returning methods                                                               | Add constants to the parent; delete the subclasses       |

## Simplifying Conditional Expressions

Conditionals grow complex over time. These techniques make them readable and maintainable.

| Technique                                         | Problem                                              | Solution                                                       |
| ------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| **Decompose Conditional**                         | A complex `if/else` or `switch`                      | Extract the condition and each branch into named methods       |
| **Consolidate Conditional Expression**            | Multiple conditions lead to the same result          | Merge them into one expression; extract to a method            |
| **Consolidate Duplicate Conditional Fragments**   | Identical code in all branches of a conditional      | Move the code outside the conditional                          |
| **Remove Control Flag**                           | A boolean variable acts as a control flag            | Replace with `break`, `continue`, or `return`                  |
| **Replace Nested Conditional with Guard Clauses** | Nested conditions make the normal flow hard to see   | Isolate edge cases as early-return guard clauses at the top    |
| **Replace Conditional with Polymorphism**         | A conditional switches behavior based on object type | Create subclasses; move each branch into an overridden method  |
| **Introduce Null Object**                         | Many `null` checks in your code                      | Return a Null Object that exhibits default/do-nothing behavior |
| **Introduce Assertion**                           | Code relies on certain conditions being true         | Replace assumptions with explicit assertion checks             |

## Simplifying Method Calls

Clean up method interfaces to make interactions between classes simpler.

| Technique                                   | Problem                                                         | Solution                                              |
| ------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| **Rename Method**                           | Method name doesn't explain what it does                        | Give it a better name                                 |
| **Add Parameter**                           | Method needs more data to act                                   | Add a new parameter                                   |
| **Remove Parameter**                        | A parameter is unused                                           | Delete it                                             |
| **Separate Query from Modifier**            | A method returns a value _and_ changes state                    | Split into two: one queries, one modifies             |
| **Parameterize Method**                     | Multiple methods do the same thing with different values        | Merge into one method with a parameter                |
| **Replace Parameter with Explicit Methods** | A method splits behavior based on a parameter value             | Create separate explicit methods for each branch      |
| **Preserve Whole Object**                   | You extract several values from an object to pass as parameters | Pass the whole object instead                         |
| **Replace Parameter with Method Call**      | You pass a parameter whose value you could compute              | Compute it inside the method; remove the parameter    |
| **Introduce Parameter Object**              | Repeating group of parameters                                   | Replace the group with a parameter object (new class) |
| **Remove Setting Method**                   | A field should be set only at creation                          | Remove the setter; set in constructor only            |
| **Hide Method**                             | A method isn't used outside its class hierarchy                 | Make it private or protected                          |
| **Replace Constructor with Factory Method** | Constructor does more than set fields                           | Create a factory method; clients call it instead      |
| **Replace Error Code with Exception**       | Method returns a special error code                             | Throw an exception instead                            |
| **Replace Exception with Test**             | You throw an exception where a test would suffice               | Replace with a conditional test                       |

## Dealing with Generalization

Fix problems in inheritance hierarchies — things at the wrong level, or inheritance used where delegation fits better.

| Technique                               | Problem                                                              | Solution                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Pull Up Field**                       | Two subclasses have the same field                                   | Move the field to the superclass                                                              |
| **Pull Up Method**                      | Subclasses have methods that perform similar work                    | Make the methods identical; move to superclass                                                |
| **Pull Up Constructor Body**            | Subclass constructors have mostly identical code                     | Create a superclass constructor; call it from subclasses                                      |
| **Push Down Method**                    | Superclass behavior only used by one/few subclasses                  | Move to those specific subclasses                                                             |
| **Push Down Field**                     | A superclass field is only used by a few subclasses                  | Move to those subclasses                                                                      |
| **Extract Subclass**                    | A class has features used only in some cases                         | Create a subclass for those cases                                                             |
| **Extract Superclass**                  | Two classes have common fields and methods                           | Create a shared superclass; pull common elements up                                           |
| **Extract Interface**                   | Multiple clients use the same subset of a class                      | Extract that subset into an interface                                                         |
| **Collapse Hierarchy**                  | A subclass is practically the same as its superclass                 | Merge them                                                                                    |
| **Form Template Method**                | Subclasses implement algorithms with similar steps in the same order | Move the structure and identical steps to the superclass; leave differing steps in subclasses |
| **Replace Inheritance with Delegation** | A subclass uses only part of the superclass interface                | Create a field for a superclass instance; delegate; remove inheritance                        |
| **Replace Delegation with Inheritance** | A class delegates all methods to another class                       | Make the class extend the delegate                                                            |

---

## Worked Examples

Full before/after code for two groups: the techniques most likely to be recommended in practice, and a further set whose correct application isn't obvious from the name alone. The remaining ~49 techniques are mechanical enough that the Problem → Solution tables above are sufficient on their own — apply them directly to the user's code.

### Highest-frequency techniques

### Extract Method

```typescript
// BEFORE
function processOrder(order: Order) {
  if (!order.items.length) throw new Error('Empty')
  if (!order.customer) throw new Error('No customer')

  let total = 0
  for (const item of order.items) {
    total += item.price * item.quantity
  }
  total *= 1.1 // Tax

  db.orders.create({ ...order, total })
}

// AFTER
function processOrder(order: Order) {
  validateOrder(order)
  const total = calculateTotal(order.items)
  saveOrder(order, total)
}
function validateOrder(order: Order) {
  /* checks moved here */
}
function calculateTotal(items: Item[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 1.1
}
function saveOrder(order: Order, total: number) {
  db.orders.create({ ...order, total })
}
```

Fixes: Long Method, Comments (as smell), Duplicate Code.

### Replace Nested Conditional with Guard Clauses

```typescript
// BEFORE
function getPayment(employee: Employee) {
  let result
  if (employee.isSeparated) {
    result = separatedAmount()
  } else {
    if (employee.isRetired) {
      result = retiredAmount()
    } else {
      result = normalAmount()
    }
  }
  return result
}

// AFTER
function getPayment(employee: Employee) {
  if (employee.isSeparated) return separatedAmount()
  if (employee.isRetired) return retiredAmount()
  return normalAmount()
}
```

Rule: if one branch is a special case, guard-clause it; if all branches are equally important, keep `if/else`.

### Replace Conditional with Polymorphism

```typescript
// BEFORE
function getPrice(item: Item) {
  switch (item.type) {
    case 'book':
      return item.basePrice * 0.9
    case 'electronics':
      return item.basePrice * 1.1
    case 'food':
      return item.basePrice
  }
}

// AFTER
interface PricingStrategy {
  calculate(basePrice: number): number
}
const strategies: Record<string, PricingStrategy> = {
  book: { calculate: (basePrice) => basePrice * 0.9 },
  electronics: { calculate: (basePrice) => basePrice * 1.1 },
  food: { calculate: (basePrice) => basePrice },
}
function getPrice(item: Item) {
  return strategies[item.type].calculate(item.basePrice)
}
```

Apply when the same switch is duplicated across methods or keeps growing new cases. Skip for a one-off conditional that's unlikely to grow.

### Introduce Parameter Object

```typescript
// BEFORE
function searchProducts(
  query: string,
  minPrice: number,
  maxPrice: number,
  category: string,
  inStock: boolean,
  sortBy: string,
  page: number,
) {
  /* ... */
}

// AFTER
interface SearchParams {
  query: string
  priceRange?: { min: number; max: number }
  category?: string
  inStock?: boolean
  sortBy?: string
  page?: number
}
function searchProducts(params: SearchParams) {
  /* ... */
}
```

Move behavior that operates on these fields into the parameter object itself to avoid turning it into a Data Class.

### Move Method

```typescript
// BEFORE — Account envies AccountType's data
class Account {
  overdraftCharge(daysOverdrawn: number): number {
    if (this.type.isPremium()) {
      const baseCharge = 10
      return daysOverdrawn <= 7 ? baseCharge : baseCharge + (daysOverdrawn - 7) * 0.85
    }
    return daysOverdrawn * 1.75
  }
}

// AFTER
class AccountType {
  overdraftCharge(daysOverdrawn: number): number {
    if (this.isPremium()) {
      const baseCharge = 10
      return daysOverdrawn <= 7 ? baseCharge : baseCharge + (daysOverdrawn - 7) * 0.85
    }
    return daysOverdrawn * 1.75
  }
}
class Account {
  overdraftCharge(daysOverdrawn: number): number {
    return this.type.overdraftCharge(daysOverdrawn)
  }
}
```

The classic fix for Feature Envy: move the method to the class whose data it actually uses.

### Extract Class

```typescript
// BEFORE — Person does "person info" AND "telephone formatting"
class Person {
  readonly name: string
  readonly officeAreaCode: string
  readonly officeNumber: string
  telephoneNumber(): string {
    return `(${this.officeAreaCode}) ${this.officeNumber}`
  }
}

// AFTER
class TelephoneNumber {
  constructor(
    readonly areaCode: string,
    readonly number: string,
  ) {}
  toString(): string {
    return `(${this.areaCode}) ${this.number}`
  }
}
class Person {
  readonly name: string
  readonly officeTelephone: TelephoneNumber
  telephoneNumber(): string {
    return this.officeTelephone.toString()
  }
}
```

Sign it's needed: you can only describe the class using "and" (manages people AND formats phone numbers).

### Replace Type Code with Subclasses

```typescript
// BEFORE — type code drives behavior via switch
class Employee {
  constructor(readonly type: 'engineer' | 'manager' | 'salesman') {}
  calculatePay(): number {
    switch (this.type) {
      case 'engineer':
        return this.baseSalary
      case 'manager':
        return this.baseSalary + this.bonus
      case 'salesman':
        return this.baseSalary + this.commission
    }
  }
}

// AFTER
abstract class Employee {
  abstract calculatePay(): number
}
class Engineer extends Employee {
  calculatePay() {
    return this.baseSalary
  }
}
class Manager extends Employee {
  calculatePay() {
    return this.baseSalary + this.bonus
  }
}
class Salesman extends Employee {
  calculatePay() {
    return this.baseSalary + this.commission
  }
}
```

If the type needs to change at runtime, or the class is already subclassed for another reason, use **Replace Type Code with State/Strategy** instead — same idea, but the type becomes a held/swappable object rather than the class itself.

### Replace Data Value with Object

```typescript
// BEFORE — customerName is just a string, no room for behavior
class Order {
  constructor(readonly customerName: string) {}
}

// AFTER
class Customer {
  constructor(readonly name: string) {}
  isPreferred(): boolean {
    return this.totalOrders() > 10
  }
}
class Order {
  constructor(readonly customer: Customer) {}
}
```

The primary fix for Primitive Obsession — reach for this the moment a "simple" value grows validation or behavior of its own.

### Pull Up Method

```typescript
// BEFORE — sibling classes duplicate the same method
class Salesman extends Employee {
  getContactLine(): string {
    return `${this.name} <${this.email}>`
  }
}
class Engineer extends Employee {
  getContactLine(): string {
    return `${this.name} <${this.email}>`
  }
}

// AFTER
class Employee {
  getContactLine(): string {
    return `${this.name} <${this.email}>`
  }
}
class Salesman extends Employee {}
class Engineer extends Employee {}
```

Steps: confirm the sibling methods are identical (or make them identical first); if bodies differ slightly, Extract Method to isolate the differing part, then consider Form Template Method instead of a flat Pull Up.

### Replace Inheritance with Delegation

```typescript
// BEFORE — Stack "is-a" Array, but inherits sort/splice/etc. that make no sense for a stack
class Stack<T> extends Array<T> {
  push(item: T): number {
    return super.push(item)
  }
  pop(): T | undefined {
    return super.pop()
  }
}

// AFTER
class Stack<T> {
  private readonly items: T[] = []
  push(item: T): void {
    this.items.push(item)
  }
  pop(): T | undefined {
    return this.items.pop()
  }
  peek(): T | undefined {
    return this.items[this.items.length - 1]
  }
}
```

Signals to switch: the subclass uses only a few of the parent's methods, overrides several to throw/no-op, the "is-a" test fails under scrutiny, or you want a deliberately restricted interface.

### Less obvious techniques

### Replace Method with Method Object

```typescript
// BEFORE — interdependent locals block a clean Extract Method
class Order {
  price(): number {
    let basePrice = this.quantity * this.itemPrice
    let discountFactor = 0.98
    if (basePrice > 1000) discountFactor -= 0.03
    if (this.quantity > 100) discountFactor -= 0.02
    return basePrice * discountFactor
  }
}

// AFTER — the method becomes its own object; locals become fields
class PriceCalculator {
  private basePrice = 0
  private discountFactor = 0
  constructor(
    private readonly quantity: number,
    private readonly itemPrice: number,
  ) {}

  compute(): number {
    this.basePrice = this.quantity * this.itemPrice
    this.discountFactor = 0.98
    this.applyBulkDiscounts()
    return this.basePrice * this.discountFactor
  }
  private applyBulkDiscounts(): void {
    if (this.basePrice > 1000) this.discountFactor -= 0.03
    if (this.quantity > 100) this.discountFactor -= 0.02
  }
}
class Order {
  price(): number {
    return new PriceCalculator(this.quantity, this.itemPrice).compute()
  }
}
```

Reach for this only when locals are so tangled that Extract Method can't isolate a piece cleanly — it's a heavier tool than Extract Method, not a replacement for it.

### Introduce Foreign Method

```typescript
// BEFORE — repeated ad-hoc date math wherever it's needed
const followUpDate = new Date(
  order.date.getFullYear(),
  order.date.getMonth(),
  order.date.getDate() + 7,
)

// AFTER — the missing method lives on the client, not the library class
class DateUtils {
  static addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  }
}
const followUpDate = DateUtils.addDays(order.date, 7)
```

Name the foreign method as if it belonged to the library class, so it reads like a natural extension rather than one-off math. If you need several such methods on the same library class, promote this to Introduce Local Extension (a wrapper or subclass) instead.

### Self Encapsulate Field

```typescript
// BEFORE — direct field access everywhere inside the class
class Circle {
  private radius: number = 0
  area(): number {
    return Math.PI * this.radius * this.radius
  }
  grow(amount: number): void {
    this.radius += amount
  }
}

// AFTER — internal code goes through the accessor too
class Circle {
  private radiusValue: number = 0
  private get radius(): number {
    return this.radiusValue
  }
  private set radius(value: number) {
    this.radiusValue = Math.max(0, value)
  }

  area(): number {
    return Math.PI * this.radius * this.radius
  }
  grow(amount: number): void {
    this.radius += amount
  }
}
```

Only worth it if a subclass will need to override access to the field, or you anticipate adding validation/derivation later. For a field that will stay a plain value forever, direct access is fine and this adds needless indirection.

### Introduce Null Object

```typescript
// BEFORE — every caller must remember to check for null
interface Customer {
  getPlan(): string
}
function renderPlan(customer: Customer | null): string {
  if (customer === null) return 'Basic Plan'
  return customer.getPlan()
}

// AFTER — a Null Object satisfies the interface; callers stop checking
class NullCustomer implements Customer {
  getPlan(): string {
    return 'Basic Plan'
  }
}
function renderPlan(customer: Customer): string {
  return customer.getPlan()
}
// wherever a customer would have been null, pass `new NullCustomer()` instead
```

Only safe when "do nothing" or "return the default" is genuinely the right behavior everywhere the null was being checked. If some callers need to react differently to absence, a Null Object hides that distinction instead of fixing it.

### Replace Error Code with Exception

```typescript
// BEFORE — caller must remember to check the sentinel value
function withdraw(balance: number, amount: number): number {
  if (amount > balance) return -1 // error code
  return balance - amount
}
const newBalance = withdraw(100, 150)
if (newBalance === -1) {
  /* handle error */
}

// AFTER — failure can't be silently ignored
class InsufficientFundsError extends Error {}
function withdraw(balance: number, amount: number): number {
  if (amount > balance) throw new InsufficientFundsError()
  return balance - amount
}
try {
  const newBalance = withdraw(100, 150)
} catch (error) {
  if (error instanceof InsufficientFundsError) {
    /* handle error */
  }
}
```

Prefer this whenever the error code could plausibly collide with a legitimate return value, or a caller might realistically forget to check it — which is most of the time.

### Form Template Method

```typescript
// BEFORE — CsvReport and HtmlReport duplicate the same 3-step structure
class CsvReport {
  generate(data: unknown[]): string {
    const validRows = data.filter(Boolean)
    const formattedRows = validRows.map((row) => Object.values(row as object).join(','))
    return formattedRows.join('\n')
  }
}
class HtmlReport {
  generate(data: unknown[]): string {
    const validRows = data.filter(Boolean)
    const formattedRows = validRows.map(
      (row) => `<tr>${Object.values(row as object).join('</td><td>')}</tr>`,
    )
    return `<table>${formattedRows.join('')}</table>`
  }
}

// AFTER — the shared structure lives once, in the superclass
abstract class Report {
  generate(data: unknown[]): string {
    const validRows = data.filter(Boolean)
    return this.wrap(validRows.map((row) => this.formatRow(row)))
  }
  protected abstract formatRow(row: unknown): string
  protected abstract wrap(formattedRows: string[]): string
}
class CsvReport extends Report {
  protected formatRow(row: unknown): string {
    return Object.values(row as object).join(',')
  }
  protected wrap(formattedRows: string[]): string {
    return formattedRows.join('\n')
  }
}
class HtmlReport extends Report {
  protected formatRow(row: unknown): string {
    return `<tr>${Object.values(row as object).join('</td><td>')}</tr>`
  }
  protected wrap(formattedRows: string[]): string {
    return `<table>${formattedRows.join('')}</table>`
  }
}
```

This is how Duplicate Code across sibling classes gets resolved once the duplication isn't identical (plain Pull Up Method) but follows the same shape step-for-step. See `design-patterns-catalog.md`'s Template Method entry for the pattern this produces.

### Replace Delegation with Inheritance

```typescript
// BEFORE — Employee forwards every call to an internal Person, with zero specialization
class Person {
  private fullName = ''
  name(): string {
    return this.fullName
  }
}
class Employee {
  private readonly person = new Person()
  name(): string {
    return this.person.name()
  } // pure forwarding, no added behavior
}

// AFTER — inheritance removes the forwarding boilerplate
class Person {
  private fullName = ''
  name(): string {
    return this.fullName
  }
}
class Employee extends Person {}
```

This is the rarer direction — most real code has the opposite problem (needless inheritance). Only collapse delegation into inheritance when the delegate's full interface genuinely belongs on the subclass, and you don't need the relationship swappable at runtime; if that flexibility might be needed later, keep the delegation.

---

## Quick Reference: Smell → Technique Mapping

| Smell                  | Primary Techniques                                                       |
| ---------------------- | ------------------------------------------------------------------------ |
| Long Method            | Extract Method, Decompose Conditional, Replace Temp with Query           |
| Large Class            | Extract Class, Extract Subclass, Extract Interface                       |
| Primitive Obsession    | Replace Data Value with Object, Replace Type Code with Class             |
| Long Parameter List    | Introduce Parameter Object, Preserve Whole Object                        |
| Data Clumps            | Extract Class, Introduce Parameter Object                                |
| Switch Statements      | Replace Conditional with Polymorphism, Replace Type Code with Subclasses |
| Temporary Field        | Extract Class, Introduce Null Object                                     |
| Refused Bequest        | Push Down Method/Field, Replace Inheritance with Delegation              |
| Duplicate Code         | Extract Method, Extract Superclass, Form Template Method                 |
| Feature Envy           | Move Method, Extract Method                                              |
| Inappropriate Intimacy | Move Method/Field, Replace Inheritance with Delegation                   |
| Message Chains         | Hide Delegate, Extract Method + Move Method                              |
| Middle Man             | Remove Middle Man, Inline Method                                         |
| Divergent Change       | Extract Class                                                            |
| Shotgun Surgery        | Move Method/Field, Inline Class                                          |
| Comments (smell)       | Extract Method, Rename Method, Introduce Assertion                       |
