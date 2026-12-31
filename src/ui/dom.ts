type Child = Node | string;

/** Makes an element. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], "style">> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export const section = (title: string, ...children: Child[]): HTMLElement =>
  h("section", {}, h("h2", { textContent: title }), ...children);

export interface NumberField {
  element: HTMLElement;
  /** Shows a value. It does not change a field that you type in. */
  show(value: number, disabled?: boolean): void;
}

/** A slider and a number field for the same value. The field accepts a value outside the slider range. */
export function numberField(
  label: string,
  range: { min: number; max: number; step: number; digits?: number; unit: string; name?: string },
  onInput: (value: number) => void,
): NumberField {
  const { digits = 0, unit, name = label } = range;
  const slider = h("input", {
    type: "range",
    min: `${range.min}`,
    max: `${range.max}`,
    step: `${range.step}`,
    ariaLabel: `${name}, slider`,
  });
  const field = h("input", { type: "number", step: "any", ariaLabel: name });
  slider.addEventListener("input", () => onInput(slider.valueAsNumber));
  field.addEventListener("change", () => {
    if (Number.isFinite(field.valueAsNumber)) onInput(field.valueAsNumber);
  });
  return {
    element: h(
      "div",
      { className: "field" },
      h("span", { textContent: label, title: name }),
      slider,
      withUnit(field, unit),
    ),
    show(value, disabled = false) {
      slider.disabled = disabled;
      field.disabled = disabled;
      if (document.activeElement !== slider) slider.value = `${value}`;
      if (document.activeElement !== field) field.value = value.toFixed(digits);
    },
  };
}

const withUnit = (field: HTMLInputElement, unit: string): HTMLElement =>
  h("label", { className: "unit" }, field, h("span", { textContent: unit, ariaHidden: "true" }));

/** Buttons for the usual values, and a field for all other values. */
export function choiceField(
  label: string,
  values: readonly number[],
  unit: string,
  onInput: (value: number) => void,
): { element: HTMLElement; show(value: number | undefined): void } {
  const items = values.map((value) => ({
    value,
    item: button(`${value}`, `${label}: ${value} ${unit}`, () => onInput(value)),
  }));
  const field = h("input", { type: "number", step: "any", min: "0", ariaLabel: `${label}, ${unit}` });
  field.addEventListener("change", () => {
    if (field.valueAsNumber > 0) onInput(field.valueAsNumber);
  });
  return {
    element: h(
      "div",
      { className: "field" },
      h("span", { textContent: label }),
      h("div", { className: "segments" }, ...items.map((i) => i.item)),
      withUnit(field, unit),
    ),
    show(value) {
      for (const { value: own, item } of items) {
        item.ariaPressed = `${value !== undefined && Math.abs(own - value) < 0.01}`;
        item.disabled = value === undefined;
      }
      field.disabled = value === undefined;
      if (document.activeElement !== field)
        field.value = value === undefined ? "" : `${Number(value.toFixed(1))}`;
    },
  };
}

export function button(text: string, title: string, onclick: () => void): HTMLButtonElement {
  return h("button", { type: "button", textContent: text, title, onclick });
}
