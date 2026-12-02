import { instancePose, poseApply } from './grid.js';
import { buildRecipe } from './recipes.js';
import { fitModules } from './amenityfit.js';
import { variantMounts } from './mounts.js';

// Families whose recipes mark smoke or steam
export const EMITTER_FAMILIES = ['smokestack', 'chimney', 'generator', 'cooling', 'vent'];
// Amenities with a steam vent on their crown, render only
const STEAM_AMENITIES = ['bathhouse', 'foodstall'];

// Smoke and steam points in world mm, render only
export function particleEmitters(modules) {
  const smoke = [];
  const steam = [];
  const shown = modules.some((instance) => STEAM_AMENITIES.includes(instance.family)) ? fitModules(modules) : modules;
  for (const instance of shown) {
    const amenity = STEAM_AMENITIES.includes(instance.family);
    if (!amenity && !EMITTER_FAMILIES.includes(instance.family)) continue;
    // Amenity steam comes from its forms; it never counts as industry
    const { anchors } = amenity ? buildRecipe(instance, undefined, { forms: true, ports: variantMounts(instance) }) : buildRecipe(instance);
    const pose = instancePose(instance);
    for (const point of anchors.smoke) smoke.push(poseApply(pose, ...point));
    for (const point of anchors.steam) steam.push(poseApply(pose, ...point));
  }
  return { smoke, steam };
}
