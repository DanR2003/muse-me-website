import test from "node:test";
import assert from "node:assert/strict";
import { artworkPosition } from "../src/lib/artwork-position.ts";

test("every gallery wall has an explicit visitor position and reference frame", () => {
  assert.equal(artworkPosition("left").galleryPosition, "on your left");
  assert.equal(artworkPosition("right").galleryPosition, "on your right");
  assert.equal(artworkPosition("center").galleryPosition, "in front of you");
  const viewed = artworkPosition("left", true);
  assert.equal(viewed.currentViewPosition, "in front of you");
  assert.equal(viewed.wall, "left");
  assert.match(viewed.positionReference, /entrance/);
});
