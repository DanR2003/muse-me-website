export const galleryPositions = {
  left: "on your left",
  center: "in front of you",
  right: "on your right",
} as const;
export function artworkPosition(wall: "left" | "center" | "right", viewing = false) {
  return {
    wall,
    galleryPosition: galleryPositions[wall],
    positionReference: "from the gallery entrance, facing the front wall",
    ...(viewing ? { currentViewPosition: "in front of you" } : {}),
  };
}
