# Design Patterns Catalog

Source: https://refactoring.guru/design-patterns/catalog

22 Gang-of-Four patterns as catalogued by refactoring.guru — Creational (5), Structural (7), Behavioral (10). Each entry: intent, the problem it solves, the solution shape, when to reach for it, when to skip it, a short runnable snippet, trade-offs, relations to other patterns, and red flags that suggest the pattern is missing.

---

## Creational Patterns

Object creation mechanisms that increase flexibility and reuse.

### Factory Method

**Also known as:** Virtual Constructor
**Intent:** Provides an interface for creating objects in a superclass, but allows subclasses to change the type of objects that will be created.
**Problem:** Code is tightly coupled to concrete classes. Adding new variants means modifying existing code and spreading `new ClassName()` calls everywhere.
**Solution:** Replace direct object construction with a factory method. Subclasses override this method to create the specific type they need. All products share a common interface.

**Use when:** you don't know ahead of time what class you need to instantiate; you want subclasses to decide which objects to create; you want to provide a hook for subclasses in a library/framework.
**Skip when:** creation is simple and the type never varies, or the hierarchy is already complex enough without another layer.

```typescript
abstract class Notifier {
  abstract createChannel(): Channel
  send(message: string): void {
    this.createChannel().deliver(message)
  }
}
class EmailNotifier extends Notifier {
  createChannel() {
    return new EmailChannel()
  }
}
class SmsNotifier extends Notifier {
  createChannel() {
    return new SmsChannel()
  }
}
```

**Pros:** Avoids tight coupling between creator and concrete products. Supports Single Responsibility (creation in one place). Supports Open/Closed (new product types without breaking existing code).
**Cons:** Can lead to many subclasses; the hierarchy can become complex.
**Relations:** Abstract Factory is often built on Factory Methods. Template Method frequently calls a Factory Method as one of its steps.
**Red Flags:** `new ConcreteClass()` scattered through business logic; adding a new type requires editing an existing `if/switch` (Open/Closed violation); tests can't substitute the object being created.

---

### Abstract Factory

**Intent:** Produces families of related objects without specifying their concrete classes.
**Problem:** You need to create families of related products (e.g., UI widgets: Button + Checkbox + Dialog) that must be consistent with each other. Hardcoding specific product families makes it hard to swap them.
**Solution:** Declare an abstract factory interface with creation methods for each product type. Implement one concrete factory per product variant/family. Client code works only with abstract interfaces.

**Use when:** code needs to work with multiple families of related products; you want to swap entire product families (light theme ↔ dark theme, Windows UI ↔ macOS UI).
**Skip when:** you only have one product family — a plain Factory Method suffices; or adding new product _types_ (not families) would require touching every factory implementation.

```typescript
interface UIFactory {
  createButton(): Button
  createCheckbox(): Checkbox
}
class MacUIFactory implements UIFactory {
  createButton() {
    return new MacButton()
  }
  createCheckbox() {
    return new MacCheckbox()
  }
}
```

**Pros:** Products from one factory are guaranteed compatible. Avoids tight coupling between client and concrete products. Single Responsibility, Open/Closed.
**Cons:** Interface may become bloated as new product types are added.
**Relations:** Often implemented with Factory Methods internally. Can use Singleton for the factory instances. Compared to Builder: Abstract Factory builds families of objects, Builder builds one complex object step by step.
**Red Flags:** objects from different families mixed together in one `if (platform)` branch; family-selection logic repeated at every call site; no shared interface tying a family together.

---

### Builder

**Intent:** Constructs complex objects step by step. Separates construction from representation, producing different representations using the same construction process.
**Problem:** A constructor with many parameters is unwieldy — many are optional, and you end up with "telescoping constructors" or fat objects that accept null/dummy values.
**Solution:** Extract construction steps into a builder object. A Director can orchestrate the steps. Clients call builder methods to set what they need and retrieve the finished object.

**Use when:** constructing complex objects with many optional parameters; the same construction process should produce different representations; building composite trees or other complex structures step by step.
**Skip when:** the object is simple enough for a plain constructor.

```typescript
class QueryBuilder {
  private conditions: string[] = []
  from(table: string): this {
    this.table = table
    return this
  }
  where(condition: string): this {
    this.conditions.push(condition)
    return this
  }
  build(): Query {
    return new Query(this.table, this.conditions)
  }
}
```

**Pros:** Construct objects step-by-step, defer steps, run steps recursively. Reuse the same construction code for different representations. Single Responsibility.
**Cons:** Increases overall code complexity (extra classes).
**Relations:** Often paired with Composite to build tree structures. Can be implemented as a Singleton. Compared to Abstract Factory: both build objects, but Builder focuses on step-by-step construction of a single complex object.
**Red Flags:** a constructor with 5+ params, many nullable; the object escapes into use partially initialized (no terminal `build()`/validation step); callers pass `null`/placeholder values for parameters they don't need.

---

### Prototype

**Also known as:** Clone
**Intent:** Copies existing objects without making code dependent on their classes.
**Problem:** You need to duplicate an object but can't access its private fields from outside. You also don't want to couple the copying code to a specific class.
**Solution:** Delegate cloning to the object itself. All clonable objects implement a `clone()` method that copies both public and private fields.

**Use when:** code shouldn't depend on the concrete classes of objects being copied; you want to reduce the number of subclasses that differ only in initialization; objects need to be configured in various ways — clone a pre-configured prototype instead of rebuilding from scratch.
**Skip when:** objects contain non-cloneable resources (open sockets, file handles), or a shallow copy would silently share nested mutable state that the caller expects to be independent.

```typescript
class UserProfile {
  constructor(
    private name: string,
    private settings: Record<string, unknown>,
  ) {}
  clone(): UserProfile {
    return new UserProfile(this.name, { ...this.settings })
  }
}
```

**Pros:** Clone complex objects without coupling to their classes. Avoid repeated initialization code. Produce complex objects more conveniently.
**Cons:** Cloning complex objects with circular references can be tricky.
**Relations:** Frequently combined with Abstract Factory (factories can return cloned prototypes instead of building new instances).
**Red Flags:** manual field-by-field copy code scattered at call sites; a shallow `{ ...obj }` spread used on an object with nested mutable fields; clone logic silently misses fields that were added later.

---

### Singleton

**Intent:** Ensures a class has only one instance and provides a global access point to it.
**Problem:** Two separate concerns bundled together: (1) ensure a single instance exists (e.g., a shared database connection), (2) provide global access to that instance.
**Solution:** Make the constructor private; provide a static `getInstance()` method that creates the instance on first call and returns the cached instance on subsequent calls.

**Use when:** a single shared resource must have only one controlling object (database, config, logger, cache) and stricter control over a global is genuinely needed.
**Skip when:** you can use dependency injection instead — which is almost always. Prefer passing the shared object as a constructor parameter.

```typescript
class Logger {
  private static instance: Logger | null = null
  private constructor() {}
  static getInstance(): Logger {
    return (Logger.instance ??= new Logger())
  }
}
```

**Pros:** Guaranteed single instance. Global access point. Lazy initialization.
**Cons:** Violates Single Responsibility. Masks bad design. Difficult to unit test (tight coupling, can't reset between tests). Requires special care in multithreaded environments.
**Relations:** Abstract Factory, Builder, and Prototype can all be implemented as Singletons.
**Red Flags:** `Singleton.getInstance()` called directly inside business logic instead of injected; tests can't reset the instance between runs; multiple singletons coordinating with each other (a sign you actually need a service layer).

---

## Structural Patterns

Explain how to assemble objects and classes into larger, flexible structures.

### Adapter

**Also known as:** Wrapper
**Intent:** Allows objects with incompatible interfaces to collaborate.
**Problem:** You have a class that does what you need, but its interface is incompatible with the rest of your code (e.g., a third-party analytics library expecting JSON but your code uses XML).
**Solution:** Create an adapter that wraps one object and translates calls into a format the other object understands. The adapter implements the target interface and delegates calls (with translation) to the wrapped object.

**Use when:** you want to use an existing class but its interface doesn't match what you need; integrating legacy code or a third-party library you can't change.
**Skip when:** you control both interfaces — refactor directly instead; or the mismatch is so large the "adapter" would become its own subsystem.

```typescript
class PaymentGatewayAdapter implements PaymentProcessor {
  constructor(private readonly gateway: LegacyGateway) {}
  charge(amount: Money): PaymentResult {
    return { success: this.gateway.makePayment(amount.cents, amount.currency) }
  }
}
```

**Pros:** Single Responsibility (data conversion separated from business logic). Open/Closed (add adapters without breaking existing client code).
**Cons:** Overall code complexity increases (one more class per adaptation).
**Relations:** Adapter resolves incompatibility between _existing_ classes after the fact; Bridge is designed upfront to let two hierarchies vary independently.
**Red Flags:** conversion/translation logic duplicated at every call site instead of centralized; the adapter accumulates state or business logic (it should be a thin translation only); chains of adapter-wrapping-adapter.

---

### Bridge

**Intent:** Splits a large class (or closely related classes) into two separate hierarchies — abstraction and implementation — that can be developed independently.
**Problem:** You're extending a class in two independent dimensions (e.g., Shape × Renderer), causing an explosion of subclasses (`WindowsCircle`, `LinuxCircle`, etc.).
**Solution:** Extract one of the dimensions into a separate hierarchy. The original class holds a reference to an object from the new hierarchy instead of having all state in one place.

**Use when:** you want to divide a monolithic class with multiple orthogonal variants; you need runtime switching of one of the dimensions.
**Skip when:** only one implementation of the second dimension exists — there's nothing to decouple yet.

```typescript
class Circle extends Shape {
  constructor(
    renderer: Renderer,
    private radius: number,
  ) {
    super(renderer)
  }
  draw(): void {
    this.renderer.renderCircle(this.radius)
  }
}
```

**Pros:** Platform-independent classes and apps. Client code works with high-level abstractions. Open/Closed, Single Responsibility.
**Cons:** Harder to use with highly cohesive classes that don't cleanly split into two dimensions.
**Relations:** Compared to Adapter — Bridge is planned upfront, Adapter is retrofitted. Compared to Strategy/State — structurally similar (delegation to a held object) but Bridge's intent is decoupling two hierarchies, not swapping algorithms/states.
**Red Flags:** class names like `WindowsCircle`/`LinuxCircle` (subclass explosion along two axes); changing the rendering backend touches every shape subclass; abstraction and implementation details mixed in the same hierarchy.

---

### Composite

**Also known as:** Object Tree
**Intent:** Composes objects into tree structures to represent part-whole hierarchies, treating individual objects and compositions uniformly.
**Problem:** You have a tree of objects (file system, UI widget hierarchy, org chart). Client code needs special-case logic to handle leaves vs. containers.
**Solution:** Define a common interface for both leaf and container nodes. Containers implement the interface by delegating work to their children and aggregating results.

**Use when:** implementing tree-like object structures; client code should treat simple and complex elements uniformly.
**Skip when:** the hierarchy isn't truly recursive, or forcing a common interface would bloat leaves with no-op methods (`add()`/`remove()` that make no sense on a leaf).

```typescript
interface FileSystemItem {
  name(): string
  size(): number
}
class File implements FileSystemItem {
  size() {
    return this._size
  }
}
class Directory implements FileSystemItem {
  size() {
    return this.children.reduce((totalSize, child) => totalSize + child.size(), 0)
  }
}
```

**Pros:** Work with complex tree structures conveniently via polymorphism. Open/Closed — new node types don't break traversal code.
**Cons:** Hard to provide a common interface for classes whose functionality differs too much.
**Relations:** Both Composite and Decorator use recursive composition. Composite aggregates children into a whole (tree); Decorator adds behavior by wrapping a single object (chain). Builder is often used to assemble Composite trees.
**Red Flags:** `instanceof` checks distinguishing leaf vs. composite at call sites; children exposed as a raw mutable array instead of through the component interface; leaves forced to implement `add()`/`remove()` as no-ops or throws.

---

### Decorator

**Also known as:** Wrapper
**Intent:** Attaches new behaviors to objects by placing them inside special wrapper objects.
**Problem:** Extending behavior through subclassing causes a combinatorial explosion when many independent features can be combined (e.g., a notification system sending email + SMS + Slack in any combination).
**Solution:** Wrap objects in decorators that implement the same interface. Decorators forward requests to the wrapped object and can execute additional behavior before or after.

**Use when:** you need to assign extra behaviors to objects at runtime without breaking code that uses those objects; extension by subclassing is impractical due to the number of combinations; behaviors can be layered/stacked (logging + caching + compression).
**Skip when:** the decorated interface is large (tedious to re-implement in every wrapper), or decoration order matters in a way that isn't obvious from the call site.

```typescript
class CompressionDecorator implements DataSource {
  constructor(private readonly wrapped: DataSource) {}
  write(data: string): void {
    this.wrapped.write(compress(data))
  }
  read(): string {
    return decompress(this.wrapped.read())
  }
}
```

**Pros:** Extend object behavior without a new subclass. Add/remove behavior at runtime. Combine multiple behaviors by wrapping with several decorators. Single Responsibility.
**Cons:** Hard to remove a specific wrapper from the middle of a wrapper stack. Decorator order matters. Initial setup code can look ugly (nested wrapping).
**Relations:** Compared to Proxy — Decorator adds functionality; Proxy controls access and usually manages the subject's lifecycle. Compared to Composite — both wrap recursively, but Composite aggregates children while Decorator layers behavior.
**Red Flags:** subclasses like `CompressedEncryptedFileDataSource` (subclass explosion for feature combinations); a decorator mutating the wrapped object's internal state instead of delegating; decorators applied inconsistently across call sites (some paths skip a decorator).

---

### Facade

**Intent:** Provides a simplified interface to a library, framework, or complex set of classes.
**Problem:** Your code must work with many objects of a complex subsystem. You have to initialize them, track dependencies, execute in the right order. Business logic becomes tightly coupled to subsystem internals.
**Solution:** A facade class provides a simple interface to the complex subsystem. It doesn't expose everything — just what clients need.

**Use when:** you need a simple, clean interface to a complex subsystem; you want to structure a subsystem into layers; you want to minimize coupling between your code and a third-party library.
**Skip when:** the simplification would hide behavior callers genuinely need, forcing them to reach around the facade anyway.

```typescript
class VideoConverter {
  convert(inputPath: string): Buffer {
    const frames = this.decoder.decode(inputPath)
    const audio = this.mixer.mix(frames)
    return this.encoder.encode(frames, audio)
  }
}
```

**Pros:** Isolates code from subsystem complexity.
**Cons:** A facade can become a "god object" coupled to everything in the subsystem.
**Relations:** Compared to Mediator — Facade simplifies one-way access from client to subsystem; Mediator enables multi-directional communication _between_ objects inside a subsystem.
**Red Flags:** callers importing 5+ internal subsystem classes just to perform one common workflow; the facade itself accumulating business logic instead of pure delegation; the facade becoming the _only_ entry point, removing flexibility for callers who need lower-level access.

---

### Flyweight

**Intent:** Fits more objects into available RAM by sharing common state among many fine-grained objects.
**Problem:** Creating a large number of similar objects consumes too much memory. Most of the state is common across instances (intrinsic state), only a little varies per instance (extrinsic state).
**Solution:** Extract the shared (intrinsic) state into flyweight objects and share them. Pass the varying (extrinsic) state externally when the flyweight's methods are called.

**Use when:** a program needs to support a huge number of similar objects that barely fit into RAM, and profiling confirms memory is the actual bottleneck.
**Skip when:** the object count isn't large enough to matter, or objects carry significant unique (non-shareable) state — you'd be trading complexity for no real savings.

```typescript
class CharacterStyleFactory {
  private cache = new Map<string, CharacterStyle>()
  get(font: string, size: number, bold: boolean): CharacterStyle {
    const key = `${font}:${size}:${bold}`
    if (!this.cache.has(key)) this.cache.set(key, new CharacterStyle(font, size, bold))
    return this.cache.get(key)!
  }
}
```

**Pros:** Significant RAM savings when many similar objects exist.
**Cons:** Trades RAM for CPU cycles (extrinsic state must be recalculated/passed in). Complicates code.
**Relations:** Often combined with Composite (sharing leaf nodes across many tree instances) and Factory Method (the factory owns the shared cache).
**Red Flags:** Flyweight applied without a memory profile justifying it (premature complexity); extrinsic state accidentally stored inside the flyweight itself (breaks sharing, causes cross-talk bugs); the factory handing out mutable shared objects that one caller can corrupt for everyone else.

---

### Proxy

**Intent:** Provides a placeholder or surrogate for another object, controlling access to it.
**Problem:** You need to do something before or after accessing a heavy or sensitive object (lazy init, logging, access control, caching), but you can't modify the original class.
**Solution:** Create a proxy class that implements the same interface as the original service. The proxy forwards requests to the service object, performing pre/post work.

**Common proxy types:** Virtual (lazy init of heavy objects) · Protection (access control) · Remote (local stand-in for a remote object) · Caching (cache expensive results) · Logging (request history).

**Use when:** lazy initialization of a heavyweight service object; access control to a sensitive object; caching request results; logging service requests — and there's no framework middleware/interceptor already doing this.
**Skip when:** the framework already provides middleware/interceptors for the concern, or the added indirection's latency matters on a hot path.

```typescript
class LazyImage implements ImageLoader {
  private real: RealImage | null = null
  display(): void {
    this.real ??= new RealImage(this.path)
    this.real.display()
  }
}
```

**Pros:** Controls the service object without clients knowing. Manages the service object's lifecycle. Works even when the service object isn't ready/available yet.
**Cons:** Response may be delayed. Adds code complexity.
**Relations:** Compared to Decorator — Proxy controls access (and often the subject's lifecycle); Decorator adds functionality and assumes the subject already exists.
**Red Flags:** logging/auth/caching logic copy-pasted across many service methods instead of centralized in one proxy; the proxy not implementing the same interface as its subject (callers must know which one they have); the proxy accumulating business logic beyond its cross-cutting concern.

---

## Behavioral Patterns

Concerned with algorithms and the assignment of responsibilities between objects.

### Chain of Responsibility

**Also known as:** CoR, Chain of Command
**Intent:** Passes requests along a chain of handlers. Each handler decides to process the request or pass it to the next.
**Problem:** You have a series of sequential checks or processing steps (auth, validation, caching, rate limiting). Chaining them in code becomes a spaghetti mess and steps can't be reused independently.
**Solution:** Extract each check/step into a separate handler with a reference to the next handler. Pass the request down the chain. Any handler can stop propagation.

**Use when:** multiple handlers for a request are determined at runtime; handlers must execute in a specific order; the set of handlers (and their order) should change dynamically — middleware pipelines, event handling, approval workflows.
**Skip when:** exactly one handler always processes the request, or unhandled requests must never be allowed to silently fall through the end of the chain without an explicit check.

```typescript
abstract class ApprovalHandler {
  private next: ApprovalHandler | null = null
  setNext(handler: ApprovalHandler) {
    this.next = handler
    return handler
  }
  handle(amount: number): string {
    return this.next?.handle(amount) ?? 'No approver'
  }
}
class TeamLeadApproval extends ApprovalHandler {
  handle(amount: number) {
    return amount <= 1000 ? 'Team Lead approved' : super.handle(amount)
  }
}
```

**Pros:** Control the order of request handling. Decouples sender from receivers. Open/Closed — add handlers without touching existing ones.
**Cons:** Some requests may go unhandled if the chain is misconfigured.
**Relations:** Often combined with Composite (a handler chain can itself be a tree). Compared to Decorator — both use recursive wrapping/forwarding, but CoR lets any link stop propagation, while Decorator always forwards.
**Red Flags:** a hardcoded handler cascade duplicated in the caller instead of an actual chain; order-dependent handlers with no enforced order; no fallback handler — unmatched requests are silently ignored.

---

### Command

**Also known as:** Action, Transaction
**Intent:** Turns requests into standalone objects containing all request information. Enables parameterization, queuing, logging, and undo operations.
**Problem:** You need to parameterize UI elements with actions, support undo/redo, queue or schedule operations, or implement reversible transactions.
**Solution:** Create a Command interface with an `execute()` method. Each specific command encapsulates its receiver and the call parameters. Invokers call `execute()` without knowing the implementation.

**Use when:** you need undoable operations; you want to parameterize objects with operations; scheduling, queuing, or logging operations; implementing transactional behavior.
**Skip when:** calls are simple one-shot invocations with no history, queuing, or undo requirement — wrapping adds a class layer with no payoff.

```typescript
interface Command {
  execute(): void
  undo(): void
}
class InsertTextCommand implements Command {
  private prev = ''
  constructor(
    private readonly editor: { getText(): string; setText(value: string): void },
    private readonly text: string,
  ) {}
  execute() {
    this.prev = this.editor.getText()
    this.editor.setText(this.prev + this.text)
  }
  undo() {
    this.editor.setText(this.prev)
  }
}
```

**Pros:** Single Responsibility (invocation logic separated from execution). Open/Closed. Implements undo/redo. Assembles complex commands from simple ones (Composite Commands / Macros).
**Cons:** Adds a new class layer between senders and receivers, increasing overall complexity.
**Relations:** Compared to Strategy — Command encapsulates a _request_ (what to do, to whom, when); Strategy encapsulates an _algorithm_ (how to do something). Command Composite = Macro Command.
**Red Flags:** undo implemented by re-running the inverse operation manually instead of storing command objects; history storing raw strings/diffs instead of command objects; operations that can't be composed, delayed, or retried because they aren't objects.

---

### Iterator

**Intent:** Lets you traverse elements of a collection without exposing its underlying representation.
**Problem:** You have a complex data structure (tree, graph, stack) and need to traverse it. Adding traversal logic to the collection pollutes it, and clients can't traverse the same collection in different ways simultaneously.
**Solution:** Extract traversal into a separate iterator object. The iterator tracks position and exposes a `next()` method. Different iterators can implement different traversal algorithms on the same collection.

**Use when:** the underlying collection type should be transparent to traversal code; multiple traversal algorithms are needed on the same collection (e.g., depth-first vs. breadth-first); a uniform interface is needed across different collection types.
**Skip when:** a plain array/list with native iteration suffices, or random access (not sequential) is what's actually needed.

```typescript
class TreeNode<T> {
  constructor(
    readonly value: T,
    readonly children: TreeNode<T>[] = [],
  ) {}
}
function* depthFirst<T>(node: TreeNode<T>): Generator<T> {
  yield node.value
  for (const child of node.children) yield* depthFirst(child)
}
```

**Pros:** Single Responsibility (traversal extracted from the collection). Open/Closed (new iterators without changing collections). Supports parallel iteration of the same collection.
**Cons:** Overkill for simple collections. Can be less efficient than direct traversal for some specialized collections.
**Relations:** Compared to Visitor — Iterator accesses elements sequentially; Visitor performs an operation on each element (they compose well: iterate, then visit).
**Red Flags:** callers accessing `collection.items[i]` directly instead of through an iteration interface; multiple call sites each re-implementing their own traversal logic; a collection exposing its internal array solely so callers can loop over it.

---

### Mediator

**Also known as:** Intermediary, Controller
**Intent:** Reduces chaotic dependencies between objects by restricting direct communications and routing them through a mediator.
**Problem:** Components are directly coupled to each other, making reuse hard. Changing one component may break others. Classic example: a UI form where fields enable/disable/validate each other.
**Solution:** Components communicate only via a mediator interface. The mediator handles routing, correlation, and sequencing of interactions.

**Use when:** multiple objects are tightly coupled in hard-to-change ways; reusing a component elsewhere is difficult because of its web of dependencies; you're creating a large number of subclasses just to reuse basic behavior — chat rooms, interconnected UI forms.
**Skip when:** only a few objects interact simply, or the mediator itself risks absorbing business logic and becoming a god object.

```typescript
interface Mediator {
  send(message: string, sender: Colleague): void
}
class ChatRoom implements Mediator {
  private users: Colleague[] = []
  register(user: Colleague) {
    this.users.push(user)
  }
  send(message: string, sender: Colleague) {
    this.users.filter((user) => user !== sender).forEach((user) => user.receive(message))
  }
}
```

**Pros:** Single Responsibility (communication logic extracted). Open/Closed. Reduces coupling between components.
**Cons:** The mediator can become a God Object over time, absorbing more and more logic.
**Relations:** Compared to Facade — Facade is one-directional (client → subsystem); Mediator is multi-directional (peers ↔ peers). Compared to Observer — a Mediator can be implemented using Observer for the notification plumbing.
**Red Flags:** a component holding direct references to many unrelated peers; adding a new component requires modifying several existing ones; the mediator itself owning business rules instead of just coordinating messages.

---

### Memento

**Also known as:** Snapshot
**Intent:** Saves and restores an object's previous state without revealing the implementation details.
**Problem:** You want to implement undo/restore, but exposing an object's internals to capture state would break encapsulation.
**Solution:** The originator creates snapshots of its own state (mementos). Only the originator can read/write snapshot contents. A caretaker stores mementos without understanding their contents.

**Use when:** undo/redo functionality; snapshotting or state rollback is needed and the state is meaningfully private.
**Skip when:** the state is large (memory-intensive snapshots at scale), or the state is already fully public — there's no encapsulation benefit to preserve.

```typescript
class EditorMemento {
  constructor(private readonly state: string) {}
  getState() {
    return this.state
  }
}
class DocumentEditor {
  private content = ''
  write(text: string) {
    this.content += text
  }
  save(): EditorMemento {
    return new EditorMemento(this.content)
  }
  restore(memento: EditorMemento) {
    this.content = memento.getState()
  }
}
```

**Pros:** Produces snapshots without violating encapsulation. Simplifies originator code (a caretaker maintains the undo history, not the originator).
**Cons:** Can be RAM-intensive if clients create mementos frequently. Caretakers must correctly track the originator's lifecycle.
**Relations:** Often combined with Command (a command's `undo()` can restore a memento) and Iterator (memento can capture iteration state).
**Red Flags:** callers directly copying internal fields to implement undo instead of asking the originator for a snapshot; a memento class that exposes setters (breaks the "only originator can read/write" rule); history storing live references instead of immutable snapshots.

---

### Observer

**Also known as:** Event-Subscriber, Listener
**Intent:** Defines a subscription mechanism to notify multiple objects about events happening to an observed object.
**Problem:** Some objects need to know when another object changes, but you don't want to tightly couple them. Polling is wasteful; broadcasting to everyone unconditionally is noisy.
**Solution:** A publisher maintains a list of subscribers and notifies them by calling their update interface method when interesting events occur. Subscribers can subscribe/unsubscribe dynamically.

**Use when:** changes to one object require changing others, and you don't know how many objects need to change; objects should notify others without assuming who those others are — event systems, reactive pipelines, MVC model-view sync.
**Skip when:** notification order must be strictly guaranteed and cascading updates would be hard to trace, or the dependency set is small and static enough for a direct call.

```typescript
interface Observer {
  update(event: string, payload: unknown): void
}
class EventEmitter {
  private listeners = new Map<string, Observer[]>()
  on(event: string, observer: Observer) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), observer])
  }
  off(event: string, observer: Observer) {
    this.listeners.set(
      event,
      (this.listeners.get(event) ?? []).filter((existing) => existing !== observer),
    )
  }
  emit(event: string, payload: unknown) {
    ;(this.listeners.get(event) ?? []).forEach((observer) => observer.update(event, payload))
  }
}
```

**Pros:** Open/Closed — new subscriber classes without changing the publisher. Establishes runtime relationships between objects that don't otherwise know each other.
**Cons:** Subscribers are notified in unspecified/random order. Memory leaks if subscribers forget to unsubscribe (zombie listeners).
**Relations:** Mediator can be built on top of Observer. Compared to Chain of Responsibility — CoR passes a request until one handler consumes it; Observer broadcasts to all subscribers unconditionally.
**Red Flags:** the producer holding direct references to every consumer and calling them one by one; adding a consumer requiring a change to the producer; deeply cascading updates (A triggers B triggers C) with no clear ordering.

---

### State

**Intent:** Lets an object alter its behavior when its internal state changes — it appears to change its class.
**Problem:** A class with state-dependent behavior uses massive `if/switch` blocks that grow unmanageable as states are added.
**Solution:** Extract each state into its own class with a shared interface. The context holds a reference to the current state object and delegates all state-specific behavior to it. Transition = swap the state object.

**Use when:** an object behaves differently depending on its state, with many states and frequent transitions; the same state-dependent conditional is duplicated across multiple methods or classes.
**Skip when:** there are only 2 states with simple logic, or transitions are unrestricted with no real per-state behavior difference — a boolean flag is enough.

```typescript
interface TrafficLightState {
  next(): TrafficLightState
  signal(): string
}
class GreenState implements TrafficLightState {
  next() {
    return new YellowState()
  }
  signal() {
    return 'GO'
  }
}
class YellowState implements TrafficLightState {
  next() {
    return new RedState()
  }
  signal() {
    return 'SLOW'
  }
}
class RedState implements TrafficLightState {
  next() {
    return new GreenState()
  }
  signal() {
    return 'STOP'
  }
}

class TrafficLight {
  private state: TrafficLightState = new RedState()
  advance() {
    this.state = this.state.next()
  }
  signal() {
    return this.state.signal()
  }
}
```

**Pros:** Single Responsibility (state-specific code lives in its own class). Open/Closed (add states without touching the context). Eliminates bulky state-machine conditionals.
**Cons:** Overkill for a few states or infrequent state changes.
**Relations:** Structurally similar to Strategy and Bridge (both delegate to a held object), but State is like Strategy where the states are aware of each other and initiate their own transitions.
**Red Flags:** `switch (this.status)` repeated in 3+ methods; illegal state transitions are possible because nothing enforces the state machine; a new state requires editing every switch statement in the class.

---

### Strategy

**Intent:** Defines a family of algorithms, encapsulates each one, and makes them interchangeable.
**Problem:** A class has multiple behavioral variants and uses conditionals to select the right one. Adding new variants requires modifying the class.
**Solution:** Extract each algorithm into its own class (strategy). The context holds a reference to a strategy and delegates the algorithm work to it. Strategies are interchangeable at runtime.

**Use when:** you want to use different variants of an algorithm within an object and switch between them at runtime; you have similar classes differing only in how they execute one behavior; you want to isolate business logic from algorithm implementation detail.
**Skip when:** only one algorithm exists, or a single boolean flag / inline conditional would be just as clear — don't build a strategy hierarchy for two cases that will never grow to three.

```typescript
interface PricingStrategy {
  calculate(basePrice: number, quantity: number): number
}
class StandardPricing implements PricingStrategy {
  calculate(basePrice: number, quantity: number) {
    return basePrice * quantity
  }
}
class BulkPricing implements PricingStrategy {
  calculate(basePrice: number, quantity: number) {
    return basePrice * quantity * (quantity > 100 ? 0.85 : 1)
  }
}
class OrderPricer {
  constructor(private readonly strategy: PricingStrategy) {}
  price(basePrice: number, quantity: number) {
    return this.strategy.calculate(basePrice, quantity)
  }
}
```

**Pros:** Swap algorithms at runtime. Isolates implementation from algorithm-using code. Replaces inheritance with composition. Open/Closed.
**Cons:** Clients must be aware of the different strategies to choose one. Many modern languages support functional/lambda approaches that achieve the same result without the extra classes.
**Relations:** Compared to State — Strategy's algorithms don't know about each other and are chosen by the client; State's states are aware of each other and manage their own transitions. Compared to Template Method — Strategy uses composition (inject the algorithm object); Template Method uses inheritance (subclass overrides steps). Compared to Command — Command encapsulates a request, Strategy encapsulates an algorithm.
**Red Flags:** the caller owns algorithm selection via `if/else` instead of the context; adding an algorithm requires editing existing code (Open/Closed violation); the same algorithm-selection logic duplicated across multiple callers.

---

### Template Method

**Intent:** Defines the skeleton of an algorithm in a superclass, deferring some steps to subclasses without changing the overall algorithm structure.
**Problem:** Multiple classes implement the same algorithm with only minor differences. The common parts are duplicated everywhere.
**Solution:** Define the algorithm's steps as methods in a base class. "Skeleton" steps are `abstract` (subclasses must implement). Optional steps have default implementations (subclasses can override).

**Use when:** you want clients to extend only particular steps of an algorithm, not the whole algorithm; you have multiple classes with nearly identical algorithms and a few different steps; frameworks want to let users extend hook methods.
**Skip when:** the skeleton itself varies between cases (use Strategy instead), or subclassing is too rigid for the variation you need (prefer composition).

```typescript
abstract class DataExporter {
  export(data: unknown[]): string {
    return this.wrap(this.format(this.validate(data)))
  }
  protected validate(data: unknown[]) {
    return data.filter(Boolean)
  }
  protected abstract format(data: unknown[]): string
  protected wrap(content: string) {
    return content
  }
}
class CsvExporter extends DataExporter {
  protected format(data: unknown[]) {
    return data.map((row) => Object.values(row as object).join(',')).join('\n')
  }
}
```

**Pros:** Lets clients override only certain parts of an algorithm. Pulls duplicate code up into a superclass.
**Cons:** Template methods can become hard to maintain as they grow more steps. Liskov Substitution violations are possible if a subclass overrides a step in a way that breaks the algorithm's contract.
**Relations:** Factory Method is a specialization of Template Method (the "step" being overridden is object creation). Template Method uses inheritance; Strategy achieves a similar goal via composition.
**Red Flags:** the same multi-step algorithm copy-pasted across classes with only 1-2 lines differing; a subclass overriding the _entire_ method instead of just the varying step; extension points (which steps are overridable) left undocumented.

---

### Visitor

**Intent:** Separates algorithms from the objects on which they operate, letting you add new operations to existing object structures without modifying them.
**Problem:** You need to add a new operation to a class hierarchy, but modifying all those classes is risky or impossible (e.g., a library you don't own).
**Solution:** Place the new behavior in a separate visitor class. Pass a visitor object to each element, which calls the appropriate visitor method for its type (double dispatch).

**Use when:** an object structure contains many classes with differing interfaces and you want to perform operations across all of them; many distinct, unrelated operations are needed on an object structure without polluting element classes; operations change often but the object structure rarely does (AST traversal, compilers, renderers).
**Skip when:** the element hierarchy changes frequently — every new element type forces every visitor to be updated, which can outweigh the benefit.

```typescript
interface ShapeVisitor {
  visitCircle(circle: Circle): number
  visitRect(rect: Rect): number
}
interface Shape {
  accept(visitor: ShapeVisitor): number
}
class Circle implements Shape {
  constructor(readonly radius: number) {}
  accept(visitor: ShapeVisitor) {
    return visitor.visitCircle(this)
  }
}
class Rect implements Shape {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  accept(visitor: ShapeVisitor) {
    return visitor.visitRect(this)
  }
}
class AreaCalc implements ShapeVisitor {
  visitCircle(circle: Circle) {
    return Math.PI * circle.radius ** 2
  }
  visitRect(rect: Rect) {
    return rect.width * rect.height
  }
}
```

**Pros:** Open/Closed — add new behaviors without changing element classes. Single Responsibility — multiple behaviors live in separate visitor classes. Can accumulate state across a traversal.
**Cons:** Requires updating all visitors whenever a new class is added to the hierarchy. Can break encapsulation if visitors need access to element internals.
**Relations:** Compared to Iterator — Iterator accesses elements sequentially; Visitor performs an operation on each element (often used together: iterate, then visit).
**Red Flags:** a new `instanceof`/type-check branch added per operation instead of a visitor method; the same operation's logic scattered across the codebase rather than centralized in one visitor; element classes accumulating unrelated methods because "there was nowhere else to put it."

---

_Interpreter is a classic Gang-of-Four pattern but does not appear in refactoring.guru's own catalog, so it is intentionally omitted from the 22 above._
