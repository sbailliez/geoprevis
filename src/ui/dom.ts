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
  range: { min: number; max: number; step: number; digits?: number },
  onInput: (value: number) => void,
): NumberField {
  const digits = range.digits ?? 0;
  const slider = h("input", {
    type: "range",
    min: `${range.min}`,
    max: `${range.max}`,
    step: `${range.step}`,
    ariaLabel: `${label}, slider`,
  });
  const field = h("input", { type: "number", step: "any", ariaLabel: label });
  slider.addEventListener("input", () => onInput(slider.valueAsNumber));
  field.addEventListener("change", () => {
    if (Number.isFinite(field.valueAsNumber)) onInput(field.valueAsNumber);
  });
  return {
    element: h("div", { className: "field" }, h("span", { textContent: label }), slider, field),
    show(value, disabled = false) {
      slider.disabled = disabled;
      field.disabled = disabled;
      if (document.activeElement !== slider) slider.value = `${value}`;
      if (document.activeElement !== field) field.value = value.toFixed(digits);
    },
  };
}

export function button(text: string, title: string, onclick: () => void): HTMLButtonElement {
  return h("button", { type: "button", textContent: text, title, onclick });
}
