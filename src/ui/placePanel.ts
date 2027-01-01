import { MAX_PLACE_TEXT, PLACE_CREDIT, type Place, parseCoordinates } from "../core/places.ts";
import { findPlaces, goToPlace } from "../places.ts";
import type { Scene } from "../scene/scene.ts";
import type { AppState } from "../state.ts";
import { button, h } from "./dom.ts";
import type { Page } from "./sidebar.ts";

/** A field that finds a place and moves the camera to it. `host` is the server that gets the text, if there is one. */
export function placePanel(
  state: AppState,
  surfaceHeights: Scene["surfaceHeights"],
  host: string | null,
): Page {
  const field = h("input", {
    type: "search",
    maxLength: MAX_PLACE_TEXT,
    placeholder: host ? "Place, address or 40.7061, -73.9969" : "Go to 40.7061, -73.9969",
    title: host ? `Press Enter to send this text to ${host}` : "The address search is off",
    ariaLabel: "Find a place",
  });
  const message = h("p", { className: "note" });
  message.setAttribute("role", "status");
  const list = h("ul", { className: "list" });
  const credit = h(
    "p",
    { className: "note" },
    h("a", {
      href: "https://www.openstreetmap.org/copyright",
      target: "_blank",
      rel: "noopener",
      textContent: PLACE_CREDIT,
    }),
  );
  let busy = false;

  const show = (text: string, places: Place[] = []): void => {
    message.textContent = text;
    message.hidden = !text;
    list.replaceChildren(
      ...places.map((place) => {
        const item = button("", "Move the camera to this place", () => void run(() => go(place)));
        item.append(
          h("span", { textContent: place.name, title: place.name }),
          h("small", { textContent: place.kind }),
        );
        return h("li", {}, item);
      }),
    );
    list.hidden = !places.length;
    credit.hidden = !places.length;
  };
  const go = async (place: Pick<Place, "lat" | "lon">): Promise<void> => {
    message.hidden = false;
    message.textContent = "The city at this place loads…";
    await goToPlace(state, surfaceHeights, place);
    message.textContent = "";
    message.hidden = true;
  };
  const run = async (work: () => Promise<void>): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      await work();
    } catch (error) {
      show((error as Error).message);
    } finally {
      busy = false;
    }
  };
  const find = async (): Promise<void> => {
    const text = field.value.trim();
    if (!text) return show("");
    const point = parseCoordinates(text);
    show("");
    if (point) return go(point);
    if (!host)
      throw new Error("The address search is off in the configuration. Type a latitude and a longitude.");
    show(`${host} searches…`);
    const places = await findPlaces(text, state.view);
    if (!places.length) return show("No place has this name or address");
    show("", places);
    // The Enter key then selects the first place.
    if (document.activeElement === field && field.value.trim() === text)
      list.querySelector("button")?.focus();
  };
  const form = h("form", { className: "places", role: "search" }, field, message, list, credit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void run(find);
  });
  // The button that empties the field also removes the results.
  field.addEventListener("input", () => {
    if (!field.value && !busy) show("");
  });
  show("");
  return { element: h("section", {}, form), update() {} };
}
