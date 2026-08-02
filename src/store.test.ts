import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "./elements";
import {
  emptyDocument,
  normalizeDocument,
  templateDocument,
  useEditorStore,
} from "./store";

describe("linked layers", () => {
  beforeEach(() => {
    useEditorStore.getState().setDocument(emptyDocument());
  });

  it("links a selection and expands future selection to the whole link", () => {
    const first = createElement("square", 200, 200);
    const second = createElement("square", 600, 200);
    useEditorStore.getState().addElement(first);
    useEditorStore.getState().addElement(second);
    useEditorStore.getState().select([first.id, second.id]);
    useEditorStore.getState().linkSelected();

    const linked = useEditorStore
      .getState()
      .document.elements.filter((element) => element.groupId);
    expect(linked).toHaveLength(2);
    expect(linked[0].groupId).toBe(linked[1].groupId);

    useEditorStore.getState().select([first.id]);
    expect(useEditorStore.getState().selectedIds.sort()).toEqual(
      [first.id, second.id].sort(),
    );
  });

  it("can link and lock a selection, then unlink and unlock it", () => {
    const first = createElement("rect", 200, 200);
    const second = createElement("ellipse", 600, 200);
    useEditorStore.getState().addElement(first);
    useEditorStore.getState().addElement(second);
    useEditorStore.getState().select([first.id, second.id]);
    useEditorStore.getState().linkSelected(true);

    expect(
      useEditorStore
        .getState()
        .document.elements.every(
          (element) => element.groupLocked && !element.locked,
        ),
    ).toBe(true);

    useEditorStore.getState().setSelectedLocked(false);
    useEditorStore.getState().unlinkSelected();
    expect(
      useEditorStore
        .getState()
        .document.elements.every(
          (element) =>
            !element.locked && !element.groupId && !element.groupLocked,
        ),
    ).toBe(true);
  });

  it("records a drag as one undo step instead of one step per pointer move", () => {
    const square = createElement("square", 200, 200);
    useEditorStore.getState().addElement(square);
    const beforeDrag = useEditorStore.getState().document;
    useEditorStore.getState().beginInteraction();
    useEditorStore
      .getState()
      .updateElementTransient(square.id, { x: 300 });
    useEditorStore
      .getState()
      .updateElementTransient(square.id, { x: 420 });
    useEditorStore.getState().commitInteraction();

    expect(useEditorStore.getState().document.elements[0].x).toBe(420);
    const past = useEditorStore.getState().past;
    expect(past[past.length - 1]).toBe(beforeDrag);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().document.elements[0].x).toBe(
      square.x,
    );
  });

  it("does not delete absolutely locked elements", () => {
    const square = createElement("square", 200, 200);
    square.locked = true;
    useEditorStore.getState().addElement(square);
    useEditorStore.getState().select([square.id]);
    useEditorStore.getState().removeSelected();

    expect(useEditorStore.getState().document.elements).toContainEqual(square);
  });

  it("clears the unsaved state after downloading a project", () => {
    useEditorStore.getState().addElement(createElement("square", 200, 200));
    expect(useEditorStore.getState().dirty).toBe(true);
    useEditorStore.getState().markSaved();
    expect(useEditorStore.getState().dirty).toBe(false);
  });

  it("remaps a duplicated connector to the duplicated endpoints", () => {
    const document = templateDocument("integrations");
    useEditorStore.getState().setDocument(document);
    const selectedIds = document.elements
      .filter((element) => element.type !== "blur")
      .map((element) => element.id);
    useEditorStore.getState().select(selectedIds);
    useEditorStore.getState().duplicateSelected();

    const copies = useEditorStore
      .getState()
      .document.elements.filter((element) =>
        useEditorStore.getState().selectedIds.includes(element.id),
      );
    const connector = copies.find((element) => element.type === "connector");
    const copiedNodeIds = new Set(
      copies
        .filter((element) => element.type === "rect")
        .map((element) => element.id),
    );

    expect(connector?.type).toBe("connector");
    if (connector?.type === "connector") {
      expect(copiedNodeIds.has(connector.source.elementId)).toBe(true);
      expect(copiedNodeIds.has(connector.target.elementId)).toBe(true);
    }
  });

  it("copies and pastes a selection with new identities", () => {
    const square = createElement("square", 200, 200);
    useEditorStore.getState().addElement(square);
    useEditorStore.getState().copySelected();
    useEditorStore.getState().pasteCopied();

    const state = useEditorStore.getState();
    expect(state.document.elements).toHaveLength(2);
    expect(state.document.elements[1].id).not.toBe(square.id);
    expect(state.document.elements[1].x).toBe(square.x + 20);
    expect(state.selectedIds).toEqual([state.document.elements[1].id]);
  });

  it("persists the optional cartesian coordinate presentation", () => {
    useEditorStore
      .getState()
      .updateCanvas({ coordinateMode: "cartesian" });
    expect(useEditorStore.getState().document.canvas.coordinateMode).toBe(
      "cartesian",
    );
  });
});

describe("document normalization", () => {
  it("recovers legacy images with a non-cropping fit mode", () => {
    const document = emptyDocument();
    document.elements = [
      {
        ...createElement("rect", 0, 0),
        id: "legacy-image",
        name: "Legacy image",
        type: "image",
        assetId: "data:image/png;base64,AA==",
      },
    ];

    const recovered = normalizeDocument(document).elements[0];
    expect(recovered.type).toBe("image");
    if (recovered.type === "image" || recovered.type === "svg")
      expect(recovered.fitMode).toBe("fit");
  });
});
