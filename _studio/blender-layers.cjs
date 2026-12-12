// Manual silhouette traced on the original 2752 x 1536 photograph.
// No generative edits: foreground RGB is taken directly from the source.
const sharp = require('sharp');
const path = require('node:path');
const dir = path.resolve(__dirname, '../assets/images');
async function main() {
  const source = path.join(dir, 'blender-depth-original.jpg');
  const {width, height} = await sharp(source).metadata();
  const outline = 'M 470 1536 C 490 1430 530 1360 610 1310 C 740 1240 970 1225 1100 1130 C 1165 1080 1152 1010 1140 948 C 1112 911 1100 855 1090 760 C 1054 781 1025 729 1018 675 C 1006 615 991 544 1014 522 C 1031 505 1050 520 1060 527 C 1036 403 1051 276 1104 202 C 1160 116 1250 70 1352 66 C 1488 61 1574 109 1621 185 C 1672 271 1692 399 1695 512 C 1753 494 1778 551 1754 639 C 1735 697 1701 732 1668 749 C 1662 848 1625 963 1591 1028 C 1598 1100 1669 1157 1781 1196 C 1940 1237 2089 1285 2155 1369 C 2201 1423 2238 1485 2258 1536 Z';
  const svg = Buffer.from(`<svg width="${width}" height="${height}" viewBox="0 0 2752 1536" xmlns="http://www.w3.org/2000/svg"><path d="${outline}" fill="white"/></svg>`);
  const mask = await sharp(svg).blur(2).png().toBuffer();
  await sharp(source).ensureAlpha().composite([{input:mask,blend:'dest-in'}]).webp({lossless:true}).toFile(path.join(dir,'blender-depth-character.webp'));
  // Reuse the empty left background, enlarged and softened; no character remains.
  await sharp(source).extract({left:40,top:20,width:740,height:1100}).resize(1600,900,{fit:'fill'}).blur(18).webp({quality:94}).toFile(path.join(dir,'blender-depth-background.webp'));
  console.log(JSON.stringify({width,height,technique:'manual alpha silhouette, original pixels; background sampled from empty source area'}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
