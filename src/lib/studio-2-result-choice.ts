/**
 * Chooses an existing local result. It never calls a provider.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type ResultVersion = {
  id: string;
  current: string;
  previous: string | null;
  future: string | null;
  ordered: false;
};

function fileFor(root: string, conceptId: string): string {
  return path.join(root, conceptId, "version.json");
}

export async function readResultVersion(root: string, conceptId: string): Promise<ResultVersion | null> {
  try {
    return JSON.parse(await readFile(fileFor(root, conceptId), "utf8")) as ResultVersion;
  } catch {
    return null;
  }
}

export async function chooseExistingResult(root: string, conceptId: string, nextId: string): Promise<ResultVersion> {
  const current = await readResultVersion(root, conceptId);
  const version: ResultVersion = {
    id: conceptId,
    current: nextId,
    previous: current?.current ?? null,
    future: null,
    ordered: false,
  };
  await mkdir(path.dirname(fileFor(root, conceptId)), { recursive: true });
  await writeFile(fileFor(root, conceptId), JSON.stringify(version));
  return version;
}

export async function undoResultChoice(root: string, conceptId: string): Promise<ResultVersion | null> {
  const current = await readResultVersion(root, conceptId);
  if (!current?.previous) return current;
  const version: ResultVersion = {
    id: conceptId,
    current: current.previous,
    previous: null,
    future: current.current,
    ordered: false,
  };
  await writeFile(fileFor(root, conceptId), JSON.stringify(version));
  return version;
}

export async function redoResultChoice(root: string, conceptId: string): Promise<ResultVersion | null> {
  const current = await readResultVersion(root, conceptId);
  if (!current?.future) return current;
  const version: ResultVersion = {
    id: conceptId,
    current: current.future,
    previous: current.current,
    future: null,
    ordered: false,
  };
  await writeFile(fileFor(root, conceptId), JSON.stringify(version));
  return version;
}
