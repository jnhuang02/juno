import { createContext, useContext } from "react";

/* Whether the home-deck scene this component sits in is the one on screen.
   Hidden scenes stay mounted (and, being fixed, stay "in the viewport" as far
   as IntersectionObserver is concerned), so anything that animates or reveals
   itself reads this to pause or wait. Outside the deck it is always true. */
export const SceneActiveContext = createContext(true);
export const useSceneActive = () => useContext(SceneActiveContext);
