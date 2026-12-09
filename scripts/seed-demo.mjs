// Dữ liệu thử cho máy phát triển: một làng gốm ảo gồm các xưởng, lô sản xuất,
// sản phẩm, khách hàng, yêu cầu báo giá ở mọi trạng thái và tin cộng đồng.
//
//   npm run db:seed            # nạp lần đầu
//   npm run db:seed -- --orders # thêm đơn để thử phân trang
//   npm run db:seed -- --reset # xóa dữ liệu thử cũ rồi nạp lại
//
// Mọi tài khoản thử dùng đuôi @demo.vcraft.test và chung một mật khẩu, ghi vào
// storage/demo-accounts.txt (Git bỏ qua thư mục storage). Đặt
// VCRAFT_SEED_PASSWORD để tự chọn mật khẩu. Chỉ chạy với CSDL trên máy này,
// trừ khi thêm --allow-remote.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { PASSWORD_MIN_LENGTH } from '../src/lib/account.ts'
import { database, withTransaction } from '../src/server/db.ts'
import { hashPassword } from '../src/server/password.ts'
import { seedPaginationOrders } from './seed-pagination-orders.mjs'

const DOMAIN = 'demo.vcraft.test'
const args = new Set(process.argv.slice(2))
const PHOTOS = new URL('../assets/photos/', import.meta.url)

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost')
  .hostname
if (
  !['localhost', '127.0.0.1', '[::1]', '::1'].includes(host) &&
  !args.has('--allow-remote')
) {
  console.error(
    `DATABASE_URL trỏ tới ${host}. Dữ liệu thử chỉ nạp vào CSDL trên máy này; thêm --allow-remote nếu chắc chắn.`,
  )
  process.exit(1)
}

const password =
  process.env.VCRAFT_SEED_PASSWORD ?? randomBytes(15).toString('base64url')
if ([...password].length < PASSWORD_MIN_LENGTH) {
  console.error(
    `VCRAFT_SEED_PASSWORD cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
  )
  process.exit(1)
}

/* ---------- Ngày tháng theo giờ Việt Nam ---------- */
const vietnamDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
})
const day = (offset) => vietnamDate.format(Date.now() + offset * 86_400_000)
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000)

/* ---------- Làng nghề ảo ---------- */
const ARTISANS = [
  {
    key: 'menlam',
    name: 'Cô Nguyễn Thị Lành',
    workshop: {
      name: 'Xưởng Men Lam Cúc Dây',
      history:
        'Gia đình cô Lành giữ nghề vẽ men lam đã ba đời. Bà nội truyền lại lối vẽ cúc dây bằng bút lông tre, và xưởng vẫn tự pha men từ đá vôi, tro trấu và cao lanh theo công thức cũ. Mỗi tuần xưởng ra một mẻ nhỏ, chủ yếu bình hoa và bộ ấm chén vẽ tay.',
      photos: ['places/ban-trung-bay.webp', 'hero/toan-canh-vase.webp'],
      certificates: 'Sản phẩm OCOP 4 sao cấp thành phố (dữ liệu thử)',
      types: ['Bình, lọ trang trí', 'Bộ ấm chén', 'Bát đĩa'],
      experience:
        'Tự vẽ men lam lên một chiếc chén, nhận lại sau khi nung, khoảng 2 giờ',
      at: [20.9766, 105.9118],
      address: 'Xóm 3, thôn Bát Tràng, Gia Lâm, Hà Nội',
      days: [1, 2, 3, 4, 5, 6, 7],
      opens: '07:30',
      closes: '17:30',
    },
    batches: [
      {
        name: 'Mẻ men lam cuối thu',
        journal: [
          [
            'Nhào đất',
            -24,
            'Đất sét trắng ủ 20 ngày, lọc ba lần qua rây',
            ['story/dat.webp'],
          ],
          [
            'Vuốt tạo hình',
            -20,
            'Chuốt dáng bầu trên bàn xoay, phơi trong bóng râm',
            ['story/ban-tay.webp'],
          ],
          [
            'Vẽ men',
            -15,
            'Vẽ cúc dây bằng men lam, mỗi bình mất gần một buổi',
            ['details/net-ve-cuc.webp'],
          ],
          [
            'Nung gốm',
            -10,
            'Lò ga 1.280°C trong 14 giờ, để nguội 2 ngày',
            ['story/lua.webp'],
          ],
          ['Hoàn thiện', -7, 'Kiểm tra từng chiếc, loại 6 bình men chảy', []],
        ],
        products: [
          [
            'Bình men lam vẽ cúc',
            'Bình dáng bầu cao 32 cm, vẽ tay cúc dây quanh thân. Mỗi chiếc một nét vẽ khác nhau.',
            2_450_000,
            'products/binh-men-lam-cuc.webp',
            'Bình, lọ trang trí',
          ],
          [
            'Bình lam cành đào',
            'Bình cổ cao vẽ cành đào nở, hợp cắm hoa Tết hoặc bày phòng khách.',
            1_850_000,
            'products/binh-lam-canh-dao.webp',
            'Bình, lọ trang trí',
          ],
          [
            'Bát men lam vẽ lá',
            'Bát ăn cơm đường kính 11,5 cm, men trắng ngà vẽ lá tre màu lam.',
            185_000,
            'products/bat-men-lam.webp',
            'Bát đĩa',
          ],
        ],
      },
    ],
  },
  {
    key: 'locui',
    name: 'Anh Phạm Văn Sơn',
    workshop: {
      name: 'Lò Củi Giang Cao',
      history:
        'Một trong số ít lò nung củi còn đỏ lửa ở Giang Cao. Mỗi mẻ đốt liền hai ngày hai đêm, tro củi bám lên men tạo vệt hỏa biến không chiếc nào giống chiếc nào.',
      photos: ['places/ke-dat-nung.webp'],
      certificates: '',
      types: ['Bình, lọ trang trí', 'Loại khác'],
      experience: 'Xem nhóm lò và ra lò vào cuối tuần có mẻ đốt, cần hẹn trước',
      at: [20.9739, 105.9171],
      address: 'Thôn Giang Cao, Bát Tràng, Gia Lâm, Hà Nội',
      appointment: true,
    },
    batches: [
      {
        name: 'Mẻ lò củi tháng mười',
        journal: [
          [
            'Nhào đất',
            -48,
            'Đất nâu Trúc Thôn trộn cát mịn',
            ['story/dat.webp'],
          ],
          [
            'Vuốt tạo hình',
            -41,
            'Hũ và bình dáng cao, để khô tự nhiên 10 ngày',
            [],
          ],
          [
            'Nung gốm',
            -30,
            'Đốt củi thông 46 giờ, đỉnh lửa khoảng 1.250°C',
            ['story/lua.webp', 'details/men-ran-co-binh.webp'],
          ],
          ['Hoàn thiện', -27, 'Mài đáy, rửa tro', []],
        ],
        products: [
          [
            'Hũ men rạn lò củi',
            'Hũ dáng tròn men rạn, vệt tro tự nhiên. Dùng đựng trà hoặc trang trí.',
            980_000,
            'products/hu-men-ran.webp',
            'Bình, lọ trang trí',
          ],
          [
            'Nồi đất nung hai quai',
            'Nồi đất không men, có nắp, chịu lửa bếp ga và bếp than.',
            420_000,
            'products/noi-dat-nung.webp',
            'Loại khác',
          ],
        ],
      },
    ],
  },
  {
    key: 'mentro',
    name: 'Bác Lê Văn Hòa',
    workshop: {
      name: 'Gốm Men Tro Kim Lan',
      history:
        'Bác Hòa theo nghề từ năm mười lăm tuổi ở Kim Lan, làng gốm cổ bên kia sông. Xưởng chuyên men tro trấu màu kem đốm sắt, làm bộ ấm chén và hộp quà biếu.',
      photos: ['places/ban-tra.webp', 'hero/toan-canh-teapot.webp'],
      certificates: 'Nghệ nhân làng nghề cấp huyện (dữ liệu thử)',
      types: ['Bộ ấm chén', 'Bộ quà tặng'],
      experience: '',
      at: [20.9692, 105.9064],
      address: 'Thôn Kim Lan, Gia Lâm, Hà Nội',
      days: [2, 3, 4, 5, 6, 7],
      opens: '08:00',
      closes: '17:00',
    },
    batches: [
      {
        name: 'Lô ấm men tro đốm sắt',
        journal: [
          ['Nhào đất', -35, 'Đất cao lanh pha 10% đất đỏ', []],
          [
            'Vuốt tạo hình',
            -31,
            'Ấm và chén chuốt riêng, gắn vòi bằng tay',
            ['details/vanh-nap-am.webp'],
          ],
          [
            'Tráng men',
            -26,
            'Men tro trấu tự lọc, phủ hai lớp',
            ['story/men.webp', 'details/dom-sat-tren-men.webp'],
          ],
          ['Nung gốm', -22, 'Lò ga 1.260°C', []],
          ['Hoàn thiện', -20, 'Đóng hộp gỗ thông, kèm thiếp', []],
        ],
        products: [
          [
            'Ấm trà men tro đốm sắt',
            'Ấm 350 ml, men kem đốm nâu, nắp khít, rót không nhỏ giọt.',
            650_000,
            'products/am-men-tro.webp',
            'Bộ ấm chén',
          ],
          [
            'Chén men tro (bộ 6)',
            'Sáu chén quân 60 ml cùng men với ấm, xếp gọn trong hộp.',
            360_000,
            'products/chen-men-tro.webp',
            'Bộ ấm chén',
          ],
          [
            'Hộp quà ấm chén men tro',
            'Một ấm, sáu chén và khay tre trong hộp gỗ; in được lời chúc lên thiếp.',
            1_350_000,
            'hero/toan-canh-teapot.webp',
            'Bộ quà tặng',
          ],
        ],
      },
    ],
  },
  {
    key: 'hoabien',
    name: 'Chị Trần Thu Hằng',
    workshop: {
      name: 'Xưởng Hoa Biến Xóm 5',
      history:
        'Xưởng của hai chị em nhà họ Trần, chuyên bát đĩa và cốc men hoa biến cho nhà hàng. Nhận đơn từ vài trăm đến vài nghìn chiếc, có mẫu thử trước khi làm hàng loạt.',
      photos: ['places/goc-cua-so.webp'],
      certificates:
        'Kiểm nghiệm an toàn chì và cadimi cho đồ đựng thực phẩm (dữ liệu thử)',
      types: ['Bát đĩa', 'Cốc, ly'],
      experience: 'Nặn một chiếc cốc trên bàn xoay cùng thợ, khoảng 90 phút',
      at: [20.9781, 105.9137],
      address: 'Xóm 5, thôn Bát Tràng, Gia Lâm, Hà Nội',
      days: [1, 2, 3, 4, 5, 6],
      opens: '08:00',
      closes: '18:00',
    },
    batches: [
      {
        name: 'Lô bát hoa biến cho nhà hàng',
        journal: [
          ['Nhào đất', -18, 'Đất trắng Trúc Thôn', []],
          ['Vuốt tạo hình', -15, 'In khuôn 400 bát cùng cỡ', []],
          [
            'Nung gốm',
            -9,
            'Men hoa biến xanh rêu, nung 1.250°C',
            ['details/be-mat-dat-nung.webp'],
          ],
          ['Hoàn thiện', -6, 'Đạt 372/400 chiếc', []],
        ],
        products: [
          [
            'Bát men hoa biến',
            'Bát 13 cm men chảy xanh rêu pha nâu, dùng được máy rửa bát.',
            145_000,
            'products/bat-men-hoa-bien.webp',
            'Bát đĩa',
          ],
          [
            'Đĩa hoa biến 25 cm',
            'Đĩa ăn phẳng vành cong, cùng men với bát.',
            210_000,
            'details/be-mat-dat-nung.webp',
            'Bát đĩa',
          ],
        ],
      },
      {
        name: 'Lô cốc mẫu thử',
        journal: [
          [
            'Vuốt tạo hình',
            -3,
            'Ba dáng cốc mẫu cho khách duyệt',
            ['story/ban-tay.webp'],
          ],
        ],
        products: [
          [
            'Cốc hoa biến có quai',
            'Cốc 300 ml, quai cầm vừa tay, men hoa biến ngẫu nhiên.',
            95_000,
            'places/goc-anh-chieu.webp',
            'Cốc, ly',
          ],
        ],
      },
    ],
  },
  {
    key: 'datnung',
    name: 'Ông Đỗ Văn Tư',
    workshop: {
      name: 'Nhà Gốm Đất Nung Bến Sông',
      history:
        'Nhà gốm sát bến sông Hồng, giữ lối làm đất nung mộc không men: nồi, niêu, chum nhỏ và chậu cây.',
      photos: ['hero/toan-canh-clay-pot.webp'],
      certificates: '',
      types: ['Loại khác', 'Bình, lọ trang trí'],
      experience: 'Nặn đất tự do cho trẻ em, cuối tuần',
      at: [20.9752, 105.9089],
      address: 'Bến Bát Tràng, Gia Lâm, Hà Nội',
      days: [6, 7],
      opens: '08:30',
      closes: '16:30',
    },
    batches: [
      {
        name: 'Mẻ đất nung mộc',
        journal: [
          ['Nhào đất', -60, 'Đất phù sa sông Hồng', []],
          [
            'Nung gốm',
            -52,
            'Nung 900°C, không men',
            ['details/nap-noi-dat.webp'],
          ],
        ],
        products: [
          [
            'Niêu đất kho cá',
            'Niêu đất mộc có nắp, dung tích 1,2 lít.',
            180_000,
            'details/nap-noi-dat.webp',
            'Loại khác',
          ],
        ],
      },
    ],
  },
  {
    key: 'quatang',
    name: 'Chị Vũ Minh Ngọc',
    workshop: {
      name: 'Xưởng Quà Tặng Sen Việt',
      history:
        'Xưởng nhận làm quà tặng doanh nghiệp: in logo, đóng hộp, giao theo lô. Có máy in decal men và đội đóng gói riêng.',
      photos: ['places/goc-anh-chieu.webp'],
      certificates: 'ISO 9001:2015 cho quy trình đóng gói (dữ liệu thử)',
      types: ['Bộ quà tặng', 'Cốc, ly'],
      experience: '',
      at: [20.9771, 105.916],
      address: 'Khu Đấu giá, Bát Tràng, Gia Lâm, Hà Nội',
      days: [1, 2, 3, 4, 5],
      opens: '08:00',
      closes: '17:00',
    },
    batches: [
      {
        name: 'Lô cốc in logo quý IV',
        journal: [
          ['Đổ khuôn', -14, 'Cốc sứ trắng 350 ml', []],
          ['Nung gốm', -10, 'Nung men 1.280°C', []],
          ['In decal', -7, 'In logo một màu, nung lại 800°C', []],
          [
            'Đóng hộp',
            -5,
            'Hộp giấy kraft, 2 cốc mỗi hộp',
            ['places/ban-trung-bay.webp'],
          ],
        ],
        products: [
          [
            'Nậm rượu men da lươn',
            'Nậm 500 ml kèm hai chén, hộp quà sẵn.',
            520_000,
            'products/nam-ruou-men-da.webp',
            'Bộ quà tặng',
          ],
          [
            'Cốc sứ in logo (hộp 2)',
            'Cốc sứ trắng in logo theo yêu cầu, tối thiểu 200 hộp.',
            120_000,
            'places/goc-cua-so.webp',
            'Cốc, ly',
          ],
        ],
      },
    ],
  },
  {
    key: 'menran',
    name: 'Nghệ nhân Hoàng Đức Thịnh',
    workshop: {
      name: 'Gốm Men Rạn Cổ',
      history:
        'Phục chế men rạn và men da lươn theo mẫu đồ cổ, làm theo đơn của nhà sưu tầm và đền chùa.',
      photos: ['details/men-ran-co-binh.webp'],
      certificates: '',
      types: ['Bình, lọ trang trí', 'Loại khác'],
      experience: '',
      at: [20.9727, 105.9128],
      address: 'Thôn Giang Cao, Bát Tràng, Gia Lâm, Hà Nội',
      appointment: true,
    },
    batches: [],
  },
  {
    key: 'banhan',
    name: 'Bà Nguyễn Thị Nhàn',
    // Hồ sơ chưa ghim vị trí và chưa khai giờ đón khách: không lên bản đồ.
    workshop: {
      name: 'Hộ bà Nhàn',
      history:
        'Hộ gia đình nhỏ làm cốc và chén uống trà gia dụng, bán buôn cho chợ gốm.',
      photos: [],
      certificates: '',
      types: ['Cốc, ly'],
      experience: '',
    },
    batches: [
      {
        name: 'Lô chén gia dụng',
        journal: [['Hoàn thiện', -12, 'Đóng thùng 50 chục', []]],
        products: [
          [
            'Chén uống trà gia dụng (chục)',
            'Mười chén men trắng xanh dùng hằng ngày.',
            90_000,
            'products/chen-men-tro.webp',
            'Cốc, ly',
          ],
        ],
      },
    ],
  },
  // Đã duyệt nhưng chưa có hồ sơ xưởng; vẫn nhận yêu cầu khi không xưởng nào khớp.
  { key: 'moi', name: 'Nghệ nhân Trẻ Đinh Khoa' },
]
const PENDING = { key: 'choduyet', name: 'Hộ ông Bùi Văn Lợi' }
const CUSTOMERS = [
  { key: 'khach1', name: 'Chị Mai — Công ty Quà tặng Hồng Sen' },
  { key: 'khach2', name: 'Anh Quân — Trường Tiểu học Hoa Sữa' },
]
const email = (key) => `${key}@${DOMAIN}`

const db = database()

/* ---------- Xóa dữ liệu thử cũ ---------- */
async function existingDemo() {
  const { rows } = await db.query(
    'SELECT COUNT(*)::int AS n FROM accounts WHERE email LIKE $1',
    [`%@${DOMAIN}`],
  )
  return rows[0].n
}

async function resetDemo() {
  const { rows: images } = await db.query(
    'SELECT id FROM uploaded_images WHERE owner_email LIKE $1',
    [`%@${DOMAIN}`],
  )
  await withTransaction(async (client) => {
    const pattern = `%@${DOMAIN}`
    await client.query('DELETE FROM retail_orders WHERE buyer_email LIKE $1', [
      pattern,
    ])
    await client.query('DELETE FROM quotes WHERE buyer_email LIKE $1', [
      pattern,
    ])
    // Lượt xem không gắn khóa ngoại, xóa theo sản phẩm và lô của xưởng thử.
    await client.query(
      `DELETE FROM page_views WHERE target_id IN (
         SELECT p.id FROM artisan_products p JOIN artisan_workshops w ON w.id = p.workshop_id
         WHERE w.account_email LIKE $1
         UNION SELECT b.id FROM production_batches b JOIN artisan_workshops w ON w.id = b.workshop_id
         WHERE w.account_email LIKE $1)`,
      [pattern],
    )
    // Sản phẩm giữ khóa RESTRICT tới lô, nên xóa trước khi xóa xưởng.
    await client.query(
      `DELETE FROM artisan_products p USING artisan_workshops w
       WHERE w.id = p.workshop_id AND w.account_email LIKE $1`,
      [pattern],
    )
    await client.query(
      "DELETE FROM community_notices WHERE body LIKE '%(tin thử)%'",
    )
    await client.query('DELETE FROM accounts WHERE email LIKE $1', [pattern])
  })
  await Promise.all(
    images.map(({ id }) =>
      rm(path.join(root, id), { recursive: true, force: true }),
    ),
  )
}

/* ---------- Ảnh: cùng thư mục, cỡ và chất lượng như chức năng tải ảnh ---------- */
const root = path.resolve(process.env.UPLOAD_DIR?.trim() || 'storage/uploads')
const uploaded = new Map()
async function photo(owner, file) {
  const key = `${owner}:${file}`
  if (!uploaded.has(key)) {
    const base = sharp(await readFile(new URL(file, PHOTOS))).rotate()
    const fit = (size) => ({
      width: size,
      height: size,
      fit: 'inside',
      withoutEnlargement: true,
    })
    const large = await base
      .clone()
      .resize(fit(1600))
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true })
    const thumb = await base
      .clone()
      .resize(fit(480))
      .webp({ quality: 72 })
      .toBuffer()
    const id = randomUUID()
    await mkdir(path.join(root, id), { recursive: true })
    await writeFile(path.join(root, id, 'large.webp'), large.data)
    await writeFile(path.join(root, id, 'thumb.webp'), thumb)
    await db.query(
      'INSERT INTO uploaded_images (id, owner_email, width, height, bytes) VALUES ($1, $2, $3, $4, $5)',
      [
        id,
        owner,
        large.info.width,
        large.info.height,
        large.data.length + thumb.length,
      ],
    )
    uploaded.set(key, `/images/${id}/large.webp`)
  }
  return uploaded.get(key)
}

/** Ảnh phụ (nhiều góc, chi tiết) cho một số sản phẩm mẫu. */
const GALLERY = {
  'Bình men lam vẽ cúc': [
    'details/net-ve-cuc.webp',
    'hero/toan-canh-vase.webp',
  ],
  'Ấm trà men tro đốm sắt': [
    'details/vanh-nap-am.webp',
    'details/dom-sat-tren-men.webp',
    'hero/toan-canh-teapot.webp',
  ],
  'Hũ men rạn lò củi': ['details/men-ran-co-binh.webp'],
  'Nồi đất nung hai quai': [
    'details/nap-noi-dat.webp',
    'hero/toan-canh-clay-pot.webp',
  ],
  'Bát men hoa biến': ['details/be-mat-dat-nung.webp'],
}

const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const batchCode = () =>
  `LO-${Array.from(randomBytes(8), (byte) => CODE_ALPHABET[byte % 32]).join('')}`

async function addPaginationOrders() {
  const buyer = email('khach1')
  const artisan = email('menlam')
  const { retail, wholesale } = await withTransaction((client) =>
    seedPaginationOrders(client, { buyer, artisan, day, daysAgo }),
  )
  console.log(
    `Đã thêm ${retail} đơn mua lẻ và ${wholesale} yêu cầu báo giá thử phân trang. ` +
      `Tài khoản thử: ${buyer}, ${artisan}.`,
  )
}

/* ---------- Nạp ---------- */
async function main() {
  if (await existingDemo()) {
    if (!args.has('--reset')) {
      if (args.has('--orders')) {
        await addPaginationOrders()
      } else {
        console.log(
          `Đã có dữ liệu thử (@${DOMAIN}). Chạy "npm run db:seed -- --reset" để xóa và nạp lại.`,
        )
      }
      return
    }
    await resetDemo()
    console.log('Đã xóa dữ liệu thử cũ.')
  }

  const passwordHash = await hashPassword(password)
  const account = (key, role, name, status = null) =>
    db.query(
      'INSERT INTO accounts (email, password_hash, role, display_name, artisan_status) VALUES ($1, $2, $3, $4, $5)',
      [email(key), passwordHash, role, name, status],
    )

  await account('admin', 'admin', 'Ban quản lý (thử)')
  for (const customer of CUSTOMERS)
    await account(customer.key, 'customer', customer.name)
  for (const artisan of ARTISANS)
    await account(artisan.key, 'artisan', artisan.name, 'approved')
  await account(PENDING.key, 'artisan', PENDING.name, 'pending')

  const workshops = new Map()
  const productIds = new Map()
  let productCount = 0
  let batchCount = 0
  for (const artisan of ARTISANS) {
    const w = artisan.workshop
    if (!w) continue
    const owner = email(artisan.key)
    const id = randomUUID()
    const photos = []
    for (const file of w.photos) photos.push(await photo(owner, file))
    await db.query(
      `INSERT INTO artisan_workshops (id, account_email, name, history, photo_urls, certificates,
         product_types, experience, latitude, longitude, address, visit_days, opens_at, closes_at, appointment_only)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        id,
        owner,
        w.name,
        w.history,
        photos,
        w.certificates,
        w.types,
        w.experience,
        w.at?.[0] ?? null,
        w.at?.[1] ?? null,
        w.address ?? null,
        w.days ?? null,
        w.opens ?? null,
        w.closes ?? null,
        w.appointment ?? false,
      ],
    )
    workshops.set(artisan.key, {
      id,
      owner,
      name: w.name,
      types: w.types,
      label: artisan.name,
    })

    for (const batch of artisan.batches) {
      const batchId = randomUUID()
      const journal = []
      for (const [stage, offset, note, files] of batch.journal) {
        const photoUrls = []
        for (const file of files) photoUrls.push(await photo(owner, file))
        journal.push({ stage, date: day(offset), note, photoUrls })
      }
      await db.query(
        `INSERT INTO production_batches (id, workshop_id, code, name, journal, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [
          batchId,
          id,
          batchCode(),
          batch.name,
          JSON.stringify(journal),
          daysAgo(-batch.journal.at(-1)[1]),
        ],
      )
      batchCount++
      for (let ago = 0; ago < 30; ago += 2) {
        const scans = (batchCount + ago) % 4
        await db.query(
          `INSERT INTO page_views (kind, target_id, day, views, scans) VALUES ('batch', $1, $2, $3, $4)`,
          [batchId, day(-ago), scans + 1, scans],
        )
      }
      for (const [
        index,
        [name, description, price, file, type],
      ] of batch.products.entries()) {
        const productId = randomUUID()
        productIds.set(name, { id: productId, workshop: artisan.key })
        await db.query(
          `INSERT INTO artisan_products (id, workshop_id, name, description, price, photo_url, batch_id,
             product_type, created_at, min_order, lead_time_days, stock_status, stock_quantity,
             gallery_urls)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            productId,
            id,
            name,
            description,
            price,
            await photo(owner, file),
            batchId,
            type,
            daysAgo(-batch.journal.at(-1)[1] - index * 0.1),
            // Đồ trang trí đặt ít, đồ gia dụng và quà tặng đặt theo lô lớn hơn.
            type === 'Bình, lọ trang trí' ? 5 : price > 500_000 ? 20 : 50,
            type === 'Bình, lọ trang trí' ? 30 : 14 + (productCount % 3) * 7,
            productCount % 5 === 3
              ? 'out-of-stock'
              : productCount % 3 === 1
                ? 'made-to-order'
                : 'in-stock',
            productCount % 3 === 0 ? 40 + productCount * 15 : null,
            await Promise.all(
              (GALLERY[name] ?? []).map((extra) => photo(owner, extra)),
            ),
          ],
        )
        // Lượt xem 30 ngày gần nhất, nhiều hơn với sản phẩm mới.
        for (let ago = 0; ago < 30; ago++) {
          const views = Math.max(
            0,
            Math.round(6 - ago / 6 + ((productCount * 7 + ago * 3) % 5) - 2),
          )
          if (views)
            await db.query(
              `INSERT INTO page_views (kind, target_id, day, views) VALUES ('product', $1, $2, $3)`,
              [productId, day(-ago), views],
            )
        }
        productCount++
      }
    }
  }

  /* ---------- Yêu cầu báo giá ở các trạng thái ---------- */
  const contact = {
    khach1: {
      name: 'Nguyễn Thị Mai',
      organization: 'Công ty Quà tặng Hồng Sen',
      email: email('khach1'),
      phone: '0912345678',
    },
    khach2: {
      name: 'Trần Minh Quân',
      organization: 'Trường Tiểu học Hoa Sữa',
      email: email('khach2'),
      phone: '0987654321',
    },
  }
  // Cùng quy tắc với máy chủ: xưởng nhận loại này, hoặc chủ sản phẩm đang hỏi.
  const recipients = (type, productName) => {
    const owner = productName ? productIds.get(productName)?.workshop : null
    return [...workshops.entries()]
      .filter(([key, w]) => w.types.includes(type) || key === owner)
      .map(([key]) => key)
  }

  const QUOTES = [
    {
      buyer: 'khach1',
      state: 'delivered',
      ago: 100,
      type: 'Bộ quà tặng',
      quantity: 300,
      deadline: -60,
      budget: '50 – 200 triệu đồng',
      target: 480_000,
      product: 'Nậm rượu men da lươn',
      customization: 'Quà Tết cho đối tác, in tên công ty lên thiếp',
      winner: 'quatang',
      offers: { quatang: [470_000, -65], mentro: [520_000, -62] },
      progress: [
        ['Chuẩn bị nguyên liệu', 15, 'Đã đặt 300 nậm và in thiếp mẫu', 5],
        ['Tráng men', 55, 'Men da lươn, mẻ đầu đạt 96%', 18],
        ['Đóng gói', 90, 'Đóng hộp quà, kèm thiếp in tên công ty', 33],
        ['Sẵn sàng giao', 100, 'Giao bằng xe tải nhỏ, khách ký nhận', 38],
      ],
    },
    {
      buyer: 'khach2',
      state: 'in-production',
      ago: 45,
      type: 'Bát đĩa',
      quantity: 600,
      deadline: 20,
      budget: '50 – 200 triệu đồng',
      target: 140_000,
      customization: 'Bát cho bếp ăn bán trú, men an toàn thực phẩm',
      winner: 'hoabien',
      offers: { hoabien: [138_000, 15], menlam: [175_000, 25] },
      progress: [
        ['Chuẩn bị nguyên liệu', 10, 'Đất trắng Trúc Thôn đã về xưởng', 3],
        ['Tạo hình', 40, 'In khuôn xong 600 bát, đang phơi', 20],
      ],
    },
    {
      buyer: 'khach1',
      state: 'accepted',
      ago: 20,
      type: 'Bộ ấm chén',
      quantity: 120,
      deadline: 35,
      budget: '50 – 200 triệu đồng',
      target: 950_000,
      product: 'Ấm trà men tro đốm sắt',
      customization: 'Bộ ấm chén men tro, đóng hộp gỗ khắc logo',
      winner: 'mentro',
      offers: { mentro: [990_000, 30] },
      declined: ['menlam'],
    },
    {
      buyer: 'khach2',
      state: 'bidding',
      ago: 6,
      type: 'Bình, lọ trang trí',
      quantity: 40,
      deadline: 45,
      budget: 'Dưới 50 triệu đồng',
      target: 600_000,
      customization: 'Bình cắm hoa cho hội trường, cao khoảng 40 cm',
      offers: { locui: [750_000, 30], datnung: [560_000, 28] },
      declined: ['menran'],
    },
    {
      buyer: 'khach1',
      state: 'sent',
      ago: 4,
      type: 'Cốc, ly',
      quantity: 2000,
      deadline: 50,
      budget: '200 – 500 triệu đồng',
      target: 55_000,
      customization: 'Cốc in logo hai màu cho hội nghị khách hàng',
    },
    {
      buyer: 'khach2',
      state: 'sent',
      ago: 1,
      type: 'Loại khác',
      quantity: 80,
      deadline: 40,
      budget: 'Chưa xác định',
      target: 150_000,
      product: 'Niêu đất kho cá',
      customization: 'Niêu đất cho tiết học trải nghiệm ẩm thực',
    },
  ]

  let quoteCount = 0
  for (const quote of QUOTES) {
    const id = randomUUID()
    const product = quote.product ? productIds.get(quote.product) : null
    const request = {
      productType: quote.type,
      quantity: quote.quantity,
      deadline: day(quote.deadline),
      budget: quote.budget,
      customization: quote.customization,
      ...contact[quote.buyer],
      targetUnitPrice: quote.target,
      ...(product ? { productId: product.id } : {}),
    }
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO quotes (id, created_at, request, buyer_email, flow_state) VALUES ($1, $2, $3, $4, 'sent')`,
        [id, daysAgo(quote.ago), request, email(quote.buyer)],
      )
      let accepted = null
      for (const key of recipients(quote.type, quote.product)) {
        const w = workshops.get(key)
        const invitation = randomUUID()
        const offer = quote.offers?.[key]
        const declined = quote.declined?.includes(key)
        await client.query(
          `INSERT INTO quote_invitations (quote_id, id, artisan_email, artisan_name, response, unit_price,
             completion_date, version, responded_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            id,
            invitation,
            w.owner,
            w.label,
            offer ? 'offered' : declined ? 'declined' : 'pending',
            offer?.[0] ?? null,
            offer ? day(offer[1]) : null,
            offer || declined ? 1 : 0,
            // Mỗi xưởng phản hồi sau một khoảng khác nhau, từ vài giờ đến hơn hai ngày.
            offer || declined
              ? new Date(
                  daysAgo(quote.ago).getTime() +
                    (3 + ((key.length * 7) % 50)) * 3_600_000,
                )
              : null,
          ],
        )
        if (key === quote.winner) accepted = invitation
      }
      if (quote.state !== 'sent') {
        await client.query(
          'UPDATE quotes SET flow_state = $2, accepted_invitation_id = $3 WHERE id = $1',
          [id, quote.state, accepted],
        )
      }
      for (const [stage, percent, note, afterDays] of quote.progress ?? []) {
        await client.query(
          `INSERT INTO quote_progress (id, quote_id, stage, note, percent, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            randomUUID(),
            id,
            stage,
            note,
            percent,
            daysAgo(quote.ago - afterDays),
          ],
        )
      }
    })
    quoteCount++
  }
  /* ---------- Đơn mua lẻ ở giá niêm yết ---------- */
  const productRows = new Map(
    (
      await db.query(
        `SELECT p.id, p.name, p.price, p.photo_url, p.workshop_id FROM artisan_products p
         JOIN artisan_workshops w ON w.id = p.workshop_id WHERE w.account_email LIKE $1`,
        [`%@${DOMAIN}`],
      )
    ).rows.map((row) => [row.name, row]),
  )
  const RETAIL = [
    ['khach1', 'Bình lam cành đào', 1, 'placed', 0, null, []],
    ['khach2', 'Ấm trà men tro đốm sắt', 2, 'confirmed', 2, 5, []],
    [
      'khach1',
      'Bát men hoa biến',
      12,
      'in-production',
      6,
      2,
      [['Kiểm tra chất lượng', 60, 'Đã chọn 12 bát đều men nhất', 3]],
    ],
    [
      'khach2',
      'Nậm rượu men da lươn',
      1,
      'delivered',
      20,
      -14,
      [['Đóng gói', 90, 'Bọc xốp hai lớp, hộp quà', 2]],
    ],
  ]
  for (const [buyer, name, quantity, status, ago, due, steps] of RETAIL) {
    const product = productRows.get(name)
    const orderId = randomUUID()
    await db.query(
      `INSERT INTO retail_orders (id, buyer_email, workshop_id, product_id, product_name, photo_url,
         unit_price, quantity, contact, status, completion_date, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)`,
      [
        orderId,
        email(buyer),
        product.workshop_id,
        product.id,
        name,
        product.photo_url,
        product.price,
        quantity,
        {
          name: contact[buyer].name,
          phone: contact[buyer].phone,
          address:
            buyer === 'khach1'
              ? '25 Tràng Tiền, Hoàn Kiếm, Hà Nội'
              : '144 Xuân Thủy, Cầu Giấy, Hà Nội',
          note: '',
        },
        status,
        due === null ? null : day(due),
        daysAgo(ago),
      ],
    )
    for (const [stage, percent, note, after] of steps) {
      await db.query(
        `INSERT INTO quote_progress (id, retail_order_id, stage, note, percent, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), orderId, stage, note, percent, daysAgo(ago - after)],
      )
    }
  }

  // Một bản nháp chưa gửi.
  await db.query(
    `INSERT INTO quotes (id, request, buyer_email, flow_state) VALUES ($1, $2, $3, 'draft')`,
    [
      randomUUID(),
      {
        productType: 'Bộ quà tặng',
        quantity: 150,
        deadline: '',
        budget: '',
        customization: 'Quà tri ân thầy cô, đang chờ chốt số lượng',
        ...contact.khach2,
        targetUnitPrice: null,
      },
      email('khach2'),
    ],
  )

  /* ---------- Tin cộng đồng ---------- */
  const notices = [
    [
      'materials',
      'Giá đất cao lanh tăng 8% từ tháng sau',
      'Các đầu mối ở Trúc Thôn báo tăng giá đất cao lanh lọc sẵn. Hợp tác xã đang gom đơn để mua chung giá cũ đến hết tháng. (tin thử)',
      3,
    ],
    [
      'outage',
      'Cắt điện thôn Giang Cao sáng thứ Bảy',
      'Điện lực Gia Lâm bảo dưỡng trạm biến áp từ 7:00 đến 11:30. Các lò điện nên lùi mẻ nung. (tin thử)',
      1,
    ],
    [
      'policy',
      'Hỗ trợ chi phí tham gia hội chợ OCOP',
      'Huyện hỗ trợ một phần chi phí gian hàng cho hộ có sản phẩm OCOP. Bản nháp, chưa công bố. (tin thử)',
      null,
    ],
    [
      'policy',
      'Đặt hàng chung hộp quà ấm chén dịp Tết',
      'Một doanh nghiệp cần 2.000 bộ ấm chén làm quà Tết. Các hộ nhận làm bộ ấm chén đăng ký năng lực với Ban quản lý trước ngày 15. (tin thử)',
      2,
      'artisans',
      ['Bộ ấm chén'],
    ],
  ]
  for (const [category, title, body, ago, audience, types] of notices) {
    await db.query(
      `INSERT INTO community_notices (id, category, title, body, published_at, audience, audience_types)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        randomUUID(),
        category,
        title,
        body,
        ago === null ? null : daysAgo(ago),
        audience ?? 'public',
        types ?? [],
      ],
    )
  }

  /* ---------- Thông tin đăng nhập ---------- */
  const lines = [
    `Tài khoản thử vCraft (chỉ dùng trên máy phát triển). Mật khẩu chung: ${password}`,
    '',
    `admin     ${email('admin')}`,
    ...CUSTOMERS.map((c) => `khách     ${email(c.key)}  ${c.name}`),
    ...ARTISANS.map(
      (a) =>
        `nghệ nhân ${email(a.key)}  ${a.workshop?.name ?? '(chưa có hồ sơ xưởng)'}`,
    ),
    `chờ duyệt ${email(PENDING.key)}  ${PENDING.name}`,
    '',
  ]
  await mkdir('storage', { recursive: true })
  await writeFile('storage/demo-accounts.txt', lines.join('\n'))
  console.log(
    `Đã nạp ${workshops.size} xưởng, ${batchCount} lô, ${productCount} sản phẩm, ${quoteCount} yêu cầu báo giá và 1 bản nháp, ` +
      `${uploaded.size} ảnh. Tài khoản và mật khẩu: storage/demo-accounts.txt`,
  )
  if (args.has('--orders')) await addPaginationOrders()
}

try {
  await main()
} finally {
  await db.close()
}
