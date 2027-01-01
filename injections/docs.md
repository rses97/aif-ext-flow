## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-docs/SKILL.md` is stronger than these rules.

### Diagrams

Draw a diagram only when it explains more than the text: the parts of a system and their dependencies, a sequence of calls, a flow of
data, the relations of data, states, or three or more parts that work together. Do not draw one for a list, a table of settings or
simple text. Do not draw with letters and lines.

| Use | When |
| --- | --- |
| the skill `creating-mermaid-diagrams`, the default | the diagram is a part of a Markdown page. Write it as a `mermaid` block, so Git shows its changes |
| the skill `drawio-skill` | the user needs an image file, a special style, or the symbols of a product. Keep the source file next to the image |

- Start only the skill that you need, and say why. If it is not installed, write a small `mermaid` block yourself. Propose the
  skill to the user, but do not install it yourself.
- These skills can send the diagram to a service on the internet to draw it. Use the local program. If there is none, ask the user
  before you send something.
- A correct check proves only the syntax. In a `mermaid` text, `#` and `;` can cut a label without an error. Write `#35;` and
  `#59;`, and put a label with special characters into quotation marks. Then look for the complete label in the result.

### Where the text goes

- Write new text on the page that answers its question, and not on the page above it. If a page becomes too large, follow
  `.ai-factory/extensions/aif-ext-flow/guides/size-limits.md`.
- Each page has one link in one index. Do not write a list of the pages into `AGENTS.md`, also when a later step of this skill
  tells you to do it. One line there with the path of the index is sufficient.
- A page explains a rule to people, but the file in `.ai-factory/rules/` decides. If they are different, show this to the user.
- When you change a behaviour or a name, search all pages for the old one. Also search for sentences such as "X still does this
  itself", because they become incorrect when somebody corrects X.
