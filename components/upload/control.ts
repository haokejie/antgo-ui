import {
  type PreparedContent,
  parseUploadControl,
  parseUploadProcess,
  parseUploadRender,
  type UploadContent,
  type UploadRender,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import type { createUploadProcessing } from "./processing";
import type { createUploadRef } from "./ref-client";

export type UploadContentControl = {
  accept(data: UploadRender): boolean;
  prepare(data: UploadRender): PreparedChange;
  contentTarget(owner: string): HTMLElement | undefined;
  contentDescriptions(): readonly PreparedContent[];
  getOrigin(uid: string): HTMLElement | undefined;
  owner(uid: string, role: UploadContent["role"]): string;
};
type Control = {
  abort(uid: string | undefined): void;
  preview(uid: string): void;
  download(uid: string): void;
  remove(uid: string): void;
  contents: UploadContentControl;
  processing: ReturnType<typeof createUploadProcessing>;
  refs: ReturnType<typeof createUploadRef>;
};
const owners = new WeakMap<HTMLElement, Control>();

export function registerUpload(root: HTMLElement, control: Control): () => void {
  if (!root.id || root.dataset.antgoComponent !== "upload" || owners.has(root))
    throw Error("upload: invalid or duplicate control owner");
  owners.set(root, control);
  return () => {
    if (owners.get(root) === control) owners.delete(root);
  };
}

// Aborting XHR is irreversible. The caller publishes it only after its existing
// event transaction commits, so a rejected command batch cannot cancel a file.
export function prepareUploadControl(
  root: HTMLElement,
  raw: unknown,
  publish: (action: () => void) => void,
): PreparedChange {
  const data = parseUploadControl(raw),
    action = data.action;
  if (root.dataset.antgoComponent !== "upload") throw Error("upload: invalid Ref target");
  if (action !== "abort" && action !== "preview" && action !== "download" && action !== "remove")
    throw Error("upload: state callback requires a transaction projection");
  if (Object.keys(data).some((key) => key !== "action" && key !== "uid"))
    throw Error("upload: invalid item action fields");
  if (action !== "abort" && data.uid === undefined)
    throw Error("upload: item action requires a uid");
  return {
    commit() {
      const actual = root.isConnected ? root : document.getElementById(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("upload: missing committed owner");
      const control = owners.get(actual);
      if (!control) throw Error("upload: Ref is not mounted");
      publish(() => {
        if (action === "abort") control.abort(data.uid);
        else control[action](data.uid as string);
      });
    },
    rollback() {},
  };
}

export function uploadProjection(root: HTMLElement) {
  const control = owners.get(root);
  if (root.dataset.antgoComponent !== "upload" || !control)
    throw Error("upload: Ref is not mounted");
  return control.refs.project();
}

export function contentTarget(root: HTMLElement, owner: string): HTMLElement | undefined {
  return owners.get(root)?.contents.contentTarget(owner);
}
export function contentDescriptions(root: HTMLElement): readonly PreparedContent[] {
  return owners.get(root)?.contents.contentDescriptions() ?? [];
}
export function contentOrigin(root: HTMLElement, uid: string): HTMLElement | undefined {
  return owners.get(root)?.contents.getOrigin(uid);
}
export function contentOwner(root: HTMLElement, uid: string, role: UploadContent["role"]): string {
  const control = owners.get(root);
  if (!control) throw Error("upload: content owner is not mounted");
  return control.contents.owner(uid, role);
}
export function acceptsRender(root: HTMLElement, data: UploadRender): boolean {
  const control = owners.get(root);
  if (root.dataset.antgoComponent !== "upload" || !control)
    throw Error("upload: Renderer owner is not mounted");
  return control.contents.accept(data);
}

export function prepareUploadRender(root: HTMLElement, raw: unknown): PreparedChange {
  const data = parseUploadRender(raw);
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : document.getElementById(root.id);
      if (!(actual instanceof HTMLElement) || actual.dataset.antgoComponent !== "upload")
        throw Error("upload: Renderer owner is missing");
      const control = owners.get(actual);
      if (!control) throw Error("upload: Renderer owner is not mounted");
      change = control.contents.prepare(data);
      change.commit();
    },
    rollback() {
      change?.rollback();
      change = undefined;
    },
  };
}

export function prepareUploadProcess(
  root: HTMLElement,
  raw: unknown,
  publish: (action: () => void) => void,
): PreparedChange {
  const data = parseUploadProcess(raw);
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : document.getElementById(root.id);
      if (!(actual instanceof HTMLElement) || actual.dataset.antgoComponent !== "upload")
        throw Error("upload: Processor owner is missing");
      const control = owners.get(actual);
      if (!control) throw Error("upload: Processor owner is not mounted");
      change = control.processing.prepare(data, publish);
      change.commit();
    },
    rollback() {
      change?.rollback();
      change = undefined;
    },
  };
}
