import { describe, expect, it } from "vitest";
import { loadMainWithFakeFigma } from "./helpers/fakeFigma";
import type { PluginToUiMessage } from "@shared/types/messages";
import type { Project } from "@shared/types/project";

/**
 * A DSLog project belongs to the document. `pluginData` below stands for one .fig file and `clientStorage` for one
 * person's machine; each `open` is a fresh plugin session for that pairing.
 */

type Store = Map<string, string>;

async function open(file: Store, machine: Store) {
  const session = await loadMainWithFakeFigma();
  for (const [k, v] of file) session.pluginData.set(k, v);
  for (const [k, v] of machine) session.clientStorageData.set(k, v);

  const close = () => {
    file.clear();
    for (const [k, v] of session.pluginData) file.set(k, v);
    machine.clear();
    for (const [k, v] of session.clientStorageData) machine.set(k, v);
  };
  return { ...session, close };
}

type Session = Awaited<ReturnType<typeof open>>;

function stateOf(messages: PluginToUiMessage[]): Project {
  const state = messages.find((m) => m.type === "state");
  if (state?.type !== "state") throw new Error("no state message");
  return state.project;
}

async function createBaseline(session: Session, name: string) {
  const messages = await session.send({
    type: "create-baseline",
    name,
    version: "1.0.0",
    tracking: {
      components: { scope: "document", includedIds: ["comp-0", "comp-1"], pageIds: [] },
      tokens: { enabled: true, includedCollectionIds: [] },
    },
  });
  expect(messages.some((m) => m.type === "error")).toBe(false);
}

const names = (project: Project) => project.baselines.map((b) => b.name).sort();

describe("a project belongs to the file it was created in", () => {
  it("is visible to a teammate who opens the same file", async () => {
    const file: Store = new Map();
    const author = await open(file, new Map());
    await createBaseline(author, "Author baseline");
    author.close();

    const teammate = await open(file, new Map());
    const project = stateOf(await teammate.send({ type: "ui-ready" }));
    expect(names(project)).toEqual(["Author baseline"]);
    expect(project.baselines[0]?.snapshot.components).toHaveLength(2);
  });

  it("keeps the author's snapshot when a teammate creates a baseline", async () => {
    const file: Store = new Map();
    const authorMachine: Store = new Map();
    const author = await open(file, authorMachine);
    await createBaseline(author, "Author baseline");
    author.close();

    const teammate = await open(file, new Map());
    await createBaseline(teammate, "Teammate baseline");
    teammate.close();

    const again = await open(file, authorMachine);
    const project = stateOf(await again.send({ type: "ui-ready" }));
    const mine = project.baselines.find((b) => b.name === "Author baseline");
    expect(mine?.snapshot.components).toHaveLength(2);
  });

  it("does not show one file's baselines in another file", async () => {
    const machine: Store = new Map();
    const fileA = await open(new Map(), machine);
    await createBaseline(fileA, "File A");
    fileA.close();

    const fileB = await open(new Map(), machine);
    expect(names(stateOf(await fileB.send({ type: "ui-ready" })))).toEqual([]);
  });

  it("keeps file A intact after working in file B", async () => {
    const machine: Store = new Map();
    const dataA: Store = new Map();
    const dataB: Store = new Map();

    const a = await open(dataA, machine);
    await createBaseline(a, "File A");
    a.close();
    const b = await open(dataB, machine);
    await createBaseline(b, "File B");
    b.close();

    const againA = await open(dataA, machine);
    const project = stateOf(await againA.send({ type: "ui-ready" }));
    expect(names(project)).toEqual(["File A"]);
    expect(project.baselines[0]?.snapshot.components).toHaveLength(2);
  });
});

/** Puts the records where earlier versions kept them: in clientStorage, not in the file. */
function toOldLayout(file: Store, machine: Store) {
  for (const [key, value] of [...file]) {
    if (!key.startsWith("dslog:meta:")) continue;
    machine.set(key, value);
    file.delete(key);
  }
}

describe("upgrading from records kept in clientStorage", () => {
  async function oldProject() {
    const file: Store = new Map();
    const machine: Store = new Map();
    const session = await open(file, machine);
    await createBaseline(session, "Old baseline");
    session.close();
    toOldLayout(file, machine);
    return { file, machine };
  }

  it("moves the records into the file just by opening it, so teammates then see them", async () => {
    const { file, machine } = await oldProject();
    const author = await open(file, machine);
    expect(names(stateOf(await author.send({ type: "ui-ready" })))).toEqual(["Old baseline"]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    author.close();

    const teammate = await open(file, new Map());
    expect(names(stateOf(await teammate.send({ type: "ui-ready" })))).toEqual(["Old baseline"]);
  });

  it("keeps data a teammate can't see yet, and both baselines show once the author returns", async () => {
    const { file, machine } = await oldProject();
    const teammate = await open(file, new Map());
    await createBaseline(teammate, "Teammate baseline");
    teammate.close();

    const author = await open(file, machine);
    const project = stateOf(await author.send({ type: "ui-ready" }));
    expect(names(project)).toEqual(["Old baseline", "Teammate baseline"]);
    expect(project.baselines.every((b) => b.snapshot.components.length === 2)).toBe(true);
  });

  it("does not move records into an unrelated file", async () => {
    const { machine } = await oldProject();
    const other = await open(new Map(), machine);
    expect(names(stateOf(await other.send({ type: "ui-ready" })))).toEqual([]);
  });
});
