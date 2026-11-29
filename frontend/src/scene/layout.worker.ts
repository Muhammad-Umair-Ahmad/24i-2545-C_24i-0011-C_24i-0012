import { graphLayout } from "./layout";
self.onmessage = (event) => {
  const { locations, roads, scenario } = event.data;
  self.postMessage(graphLayout(locations, roads, scenario));
};
