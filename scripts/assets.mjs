import sharp from 'sharp'
import { writeFileSync } from 'node:fs'

const inventory = {}
const master = (id) => sharp('art/' + id + '.png')
const exportAsset = async (id, source, quality = 91) => {
  const file = 'assets/' + id + '.webp'
  const output = 'public/' + file
  const { width, height } = await source
    .webp({ quality, alphaQuality: 98 })
    .toFile(output)
  const { hasAlpha } = await sharp(output).metadata()
  inventory[id] = { file, width, height, hasAlpha }
}
// Isolate the supplied brand mark from panel one, retaining its dark keyline.
const outline =
  '0,62 10,47 15,51 18,38 26,17 35,19 42,5 56,0 59,13 72,18 83,34 82,51 91,47 100,56 105,29 194,24 207,32 208,59 226,64 220,109 215,110 216,136 178,142 159,150 112,150 109,116 95,116 86,130 70,116 31,117 16,130 6,119 12,111 4,101 9,93 6,73'
await exportAsset(
  'logo',
  master('logo').composite([
    {
      input: Buffer.from(
        `<svg width="230" height="150"><polygon fill="white" points="${outline}"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ]),
  98,
)
await exportAsset('street', master('street'), 87)
await exportAsset('serving', master('chef-serving'), 95)
const featured = [
  'burger',
  null,
  'grill',
  null,
  'choripan',
  'pepito',
  'skewers',
  null,
]
const sides = [
  'cheese',
  'tenders',
  'chickenfries',
  'steak',
  'chicken',
  'chorizo',
  'potatoes',
  null,
]
async function unpack(sheet, names, rows) {
  const { width } = await master(sheet).metadata()
  for (const [i, id] of names.entries()) {
    if (!id) continue
    const row = Math.floor(i / 2)
    const top = rows[row]
    const crop = master(sheet).extract({
      left: ((i % 2) * width) / 2,
      top,
      width: width / 2,
      height: (id === 'choripan' ? 768 : rows[row + 1]) - top,
    })
    // These two silhouettes interlock between rows 761 and 768.
    if (id === 'choripan' || id === 'skewers') {
      crop.composite([
        {
          input: {
            create: { width: 384, height: 7, channels: 4, background: 'black' },
          },
          left: id === 'choripan' ? 384 : 0,
          top: id === 'choripan' ? 761 - top : 0,
          blend: 'dest-out',
        },
      ])
    }
    const cell = await crop.png().toBuffer()
    await exportAsset(id, sharp(cell).trim({ threshold: 14 }), 93)
  }
}
await unpack('featured', featured, [0, 269, 511, 761, 1024])
await unpack('sides', sides, [0, 262, 508, 764, 1024])
// Regular and Especial are stacked with a clear center gutter.
for (const [i, id] of ['regular', 'fries'].entries()) {
  const cutout = await master('salchipapas')
    .extract({ left: 0, top: i * 627, width: 1254, height: 627 })
    .png()
    .toBuffer()
  await exportAsset(
    id,
    sharp(cutout).trim({ threshold: 12 }).resize({ width: 900 }),
    91,
  )
}
// The hot dogs are staggered. Split along the transparent gap between rows.
for (const [i, id] of ['duo', 'hotdog'].entries()) {
  const cutout = await master('perros')
    .extract({
      left: 0,
      top: i === 0 ? 0 : 638,
      width: 1254,
      height: i === 0 ? 675 : 616,
    })
    .composite([
      {
        input: {
          create: {
            width: i === 0 ? 554 : 700,
            height: 37,
            channels: 4,
            background: 'black',
          },
        },
        top: i === 0 ? 638 : 0,
        left: i === 0 ? 700 : 0,
        blend: 'dest-out',
      },
    ])
    .png()
    .toBuffer()
  await exportAsset(
    id,
    sharp(cutout).trim({ threshold: 12 }).resize({ width: 900 }),
    91,
  )
}
// The two rows of the platter sheet have slightly different gutters.
for (const [i, id] of ['skewers', 'grill', 'double', 'family'].entries()) {
  const split = i < 2 ? 768 : 750
  const plate = await master('parrillas')
    .extract({
      left: i % 2 ? split : 0,
      top: i < 2 ? 0 : 512,
      width: i % 2 ? 1536 - split : split,
      height: 512,
    })
    .png()
    .toBuffer()
  await exportAsset('platter-' + id, sharp(plate).trim({ threshold: 12 }), 94)
}
for (const item of ['truck', 'kitchen', 'wrap', 'rear'])
  await exportAsset(item, master(item), item === 'truck' ? 95 : 87)
const rect = (left, top, width, height) => ({ left, top, width, height })
const frame = rect(617, 150, 755, 347)
const opening = rect(660, 201, 673, 267)
const wheels = [
  [286, 748],
  [1297, 748],
]
await exportAsset('frame', master('truck').extract(frame), 97)
await exportAsset('shutter', master('truck').extract(opening), 95)
for (const [i, [x, y]] of wheels.entries()) {
  await exportAsset(
    'wheel' + i,
    master('truck').extract(rect(x - 118, y - 118, 236, 236)),
    96,
  )
}
const drinkIds = [
  'uva', 'frescolita', 'malta', 'sprite',
  'coca-cola', 'nestea-limon', 'nestea-durazno',
]
for (const [index, id] of drinkIds.entries()) {
  const cell = await master('drinks')
    .extract({
      left: (index % 4) * 384,
      top: Math.floor(index / 4) * 512,
      width: 384,
      height: 512,
    })
    .png()
    .toBuffer()
  await exportAsset(id, sharp(cell).trim({ threshold: 14 }).resize({ height: 320 }), 89)
}
const normal = ({ left, top, width, height }) => [
  left / 1774,
  top / 887,
  width / 1774,
  height / 887,
]
const anchors = {
  frame: normal(frame),
  opening: normal(opening),
  wheels: wheels.map(([x, y]) => [x / 1774, y / 887]),
  ground: 876 / 887,
  tireRadius: 128 / 1774,
  shutterTravel: 1,
  chefBaseline: 1.05,
  plateCenter: [428 / 1254, 878 / 1254],
  counter: normal(rect(634, 468, 731, 26)),
  rearMenu: [0.145, 0.205, 0.71, 0.66],
}
writeFileSync(
  'src/assets.json',
  JSON.stringify({ anchors, inventory }, null, 2) + '\n',
)
