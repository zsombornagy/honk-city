import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './ui/style.css';
import { chosenMap, giveUpMap, keepMap } from './rules/maps';
import { canDraw, didNotArrive, failed, loaded, progress } from './ui/loading';
import { choosePlace } from './world/plan/place/chosen';

/**
 * Only what is needed to know which map is played. The rest of the game plans its world while its files are loaded, so it
 * is loaded after that.
 */
async function main() {
  await progress(0.05, 'Unpacking the traffic lights…');
  // The signs in the city are painted with this font, so it has to be there first. Ł has a file of its own.
  await Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 20px Fredoka`, 'AŁ'))).catch(() => {});
  const map = await chosenMap();
  choosePlace(map);
  try {
    await (await import('./start')).start();
  } catch (error) {
    // Without internet or without 3D no map is to blame.
    if (!map || didNotArrive(error) || !canDraw()) throw error;
    // Whatever is wrong with it: nobody should be stuck on a map that does not start.
    await giveUpMap(error);
    location.reload();
    return;
  }
  if (map) await keepMap(map.id);
  await progress(1, 'Honk honk!');
  loaded();
}
main().catch(failed);
