// Shrinks the original images to what the game needs: node tools/convert-images.cjs <folder with originals> <path to sharp>
const path = require("path");
const [raw, sharpPath = "sharp"] = process.argv.slice(2), sharp = require(sharpPath);
const out = path.join(__dirname, "..", "assets");
const jobs = [
  ["walnut.jpg", 2048, 1024, 84], ["table.jpg", 1536, 1536, 80], ["garden.jpg", 2048, 1024, 84], ["gobo.jpg", 512, 512, 80],
  ["branch.png", 768, 768, 82], ["bouquet.png", 672, 896, 84], ["litter.png", 512, 512, 84],
];
(async () => {
  for (const [file, w, h, quality] of jobs) {
    try { const i = await sharp(path.join(raw, file)).resize(w, h, { fit: "fill" }).webp({ quality }).toFile(path.join(out, file.replace(/\.\w+$/, ".webp"))); console.log(file, Math.round(i.size / 1024), "KB"); }
    catch (e) { console.log(file, e.message); }
  }
})();
