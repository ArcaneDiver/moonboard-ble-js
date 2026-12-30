# Working on moonboard-ble (TypeScript)

Commands are in `CONTRIBUTING.md`, under _Development_.

## The specification comes first

`spec/SPEC.md` defines the behaviour, and comments in the code cite its sections. `spec/` is a
submodule pinned to a release. If the specification is wrong or silent, change it in the
`moonboard-protocol` repository first, then move the submodule.

## Protecting the controller

A client that misbehaves leaves the controller unreachable until someone unplugs it, so these
properties of `src/board.ts` matter more than speed or brevity:

- **Frames are atomic.** One frame is written at a time, in full. `#queue` does this.
- **Every radio call has a time limit**, including disconnecting. Use `withTimeout`.
- **A failed write ends the connection.** The controller may be holding half a frame.
- **`DEFAULT_PACING` is a measurement**, from section 7 of the specification. Change it only
  together with it.

`examples/index.html` connects to a real wall and changes what it shows. Ask the person before
using it with one.

## The package

- Run `pnpm build && pnpm test:package` after touching `exports`, public types,
  `tsdown.config.ts` or dependencies. It compiles a program against the packed library, and has
  caught missing types that `publint` and `attw` accepted.
- `src/index.ts` runs anywhere. Everything that needs a browser belongs in `src/web.ts`.
- TypeScript stays on 6.0 until TypeDoc supports 7.

## Tests

- Fake timers advance in whole milliseconds, as browser timers do. Round waits up, or a loop that
  waits for a fraction never ends.
- After adding a safeguard, remove it and watch its test go red.

## The other library

`moonboard-ble-python` has the same names, errors and defaults, adapted to Python. When you change
the public API here, say what the matching change there would be.
